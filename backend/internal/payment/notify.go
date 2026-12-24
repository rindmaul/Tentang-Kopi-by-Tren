package payment

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/tentang-kopi/backend/internal/doku"
)

// VerifiedNotification adalah notifikasi yang sudah lolos verifikasi.
type VerifiedNotification struct {
	RequestID string
	Payload   doku.StatusResponse
}

// NotificationVerifier memeriksa notifikasi DOKU Checkout non-SNAP.
//
// Verifikasi dilakukan atas byte body mentah sebelum payload di-parse. Client
// ID, timestamp, signature, dan bentuk minimal payload diperiksa di sini.
type NotificationVerifier struct {
	Client           *doku.Client
	NotificationPath string
	Clock            func() time.Time
	MaxSkew          time.Duration
}

// NewNotificationVerifier membuat verifier dengan default yang aman.
func NewNotificationVerifier(client *doku.Client, path string) (*NotificationVerifier, error) {
	if client == nil {
		return nil, errors.New("payment: klien DOKU wajib untuk verifikasi notifikasi")
	}
	if path == "" {
		return nil, errors.New("payment: path notifikasi wajib")
	}
	return &NotificationVerifier{
		Client:           client,
		NotificationPath: path,
		Clock:            time.Now,
		MaxSkew:          5 * time.Minute,
	}, nil
}

func (v *NotificationVerifier) now() time.Time {
	if v.Clock != nil {
		return v.Clock()
	}
	return time.Now()
}

// Verify memeriksa header dan signature lalu mem-parse payload minimal.
func (v *NotificationVerifier) Verify(header http.Header, body []byte) (VerifiedNotification, error) {
	if v == nil || v.Client == nil {
		return VerifiedNotification{}, errors.New("verifier notifikasi tidak aktif")
	}
	clientID := header.Get("Client-Id")
	requestID := header.Get("Request-Id")
	timestamp := header.Get("Request-Timestamp")
	signature := header.Get("Signature")
	if clientID == "" || requestID == "" || timestamp == "" || signature == "" {
		return VerifiedNotification{}, errors.New("header notifikasi tidak lengkap")
	}
	if clientID != v.Client.ClientID {
		return VerifiedNotification{}, errors.New("client id notifikasi tidak cocok")
	}
	ts, err := time.Parse(time.RFC3339, timestamp)
	if err != nil {
		return VerifiedNotification{}, errors.New("timestamp notifikasi tidak valid")
	}
	maxSkew := v.MaxSkew
	if maxSkew <= 0 {
		maxSkew = 5 * time.Minute
	}
	// Retry DOKU boleh membawa timestamp lama; yang ditolak hanya timestamp
	// yang jauh di masa depan.
	if ts.After(v.now().Add(maxSkew)) {
		return VerifiedNotification{}, errors.New("timestamp notifikasi di masa depan")
	}
	if err := v.Client.VerifyNotification(requestID, timestamp, v.NotificationPath, body, signature); err != nil {
		return VerifiedNotification{}, fmt.Errorf("signature notifikasi tidak cocok: %w", err)
	}

	var payload doku.StatusResponse
	if err := json.Unmarshal(body, &payload); err != nil {
		return VerifiedNotification{}, fmt.Errorf("payload notifikasi tidak valid: %w", err)
	}
	if payload.Order.InvoiceNumber == "" || payload.Transaction.Status == "" {
		return VerifiedNotification{}, errors.New("payload notifikasi tanpa invoice atau status")
	}
	return VerifiedNotification{RequestID: requestID, Payload: payload}, nil
}
