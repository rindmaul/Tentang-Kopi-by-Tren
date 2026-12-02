package qris

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
)

// Error verifikasi notifikasi.
var (
	ErrSignature   = errors.New("tanda tangan notifikasi tidak valid")
	ErrWrongClient = errors.New("client id notifikasi tidak cocok")
	ErrTimestamp   = errors.New("timestamp notifikasi tidak valid")
	ErrMalformed   = errors.New("body notifikasi tidak valid")
)

// Verifier memeriksa notifikasi QRIS non-SNAP dari DOKU.
//
// Tanda tangan dihitung dari body mentah yang diterima, bukan dari JSON yang
// sudah di-parse ulang: perubahan spasi atau urutan field akan menggugurkan
// verifikasi, dan itu memang yang diinginkan.
type Verifier struct {
	ClientID         string
	SecretKey        string
	NotificationPath string
	Clock            func() time.Time
	MaxSkew          time.Duration
}

// NewVerifier membuat verifier dengan nilai default yang aman.
func NewVerifier(clientID, secret, path string) (*Verifier, error) {
	if clientID == "" || secret == "" {
		return nil, errors.New("qris: ClientID dan SecretKey wajib untuk verifikasi")
	}
	if path == "" {
		return nil, errors.New("qris: path notifikasi wajib")
	}
	return &Verifier{
		ClientID:         clientID,
		SecretKey:        secret,
		NotificationPath: path,
		Clock:            time.Now,
		MaxSkew:          5 * time.Minute,
	}, nil
}

// NotificationEvent adalah isi notifikasi yang sudah lolos verifikasi.
type NotificationEvent struct {
	InvoiceNumber string
	Amount        int64
	Status        string
	PaidAt        *time.Time
	ApprovalCode  string
	ChannelID     string
	ServiceID     string
	RequestID     string
	Raw           []byte
}

// Verify memvalidasi header dan body notifikasi.
func (v *Verifier) Verify(header http.Header, body []byte) (NotificationEvent, error) {
	clientID := header.Get("Client-Id")
	requestID := header.Get("Request-Id")
	timestamp := header.Get("Request-Timestamp")
	signature := header.Get("Signature")

	if clientID == "" || requestID == "" || timestamp == "" || signature == "" {
		return NotificationEvent{}, ErrSignature
	}
	if clientID != v.ClientID {
		return NotificationEvent{}, ErrWrongClient
	}
	if !v.timestampOK(timestamp) {
		return NotificationEvent{}, ErrTimestamp
	}
	if !v.signatureOK(requestID, timestamp, signature, body) {
		return NotificationEvent{}, ErrSignature
	}

	var payload struct {
		Service struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		} `json:"service"`
		Channel struct {
			ID string `json:"id"`
		} `json:"channel"`
		Order struct {
			InvoiceNumber string      `json:"invoice_number"`
			Amount        json.Number `json:"amount"`
		} `json:"order"`
		Transaction struct {
			Status string `json:"status"`
			Date   string `json:"date"`
		} `json:"transaction"`
		EmoneyPayment struct {
			ApprovalCode string `json:"approval_code"`
		} `json:"emoney_payment"`
	}

	dec := json.NewDecoder(strings.NewReader(string(body)))
	dec.UseNumber()
	if err := dec.Decode(&payload); err != nil {
		return NotificationEvent{}, ErrMalformed
	}
	if !strings.EqualFold(payload.Service.ID, "QRIS") {
		return NotificationEvent{}, ErrMalformed
	}
	if payload.Order.InvoiceNumber == "" || payload.Transaction.Status == "" {
		return NotificationEvent{}, ErrMalformed
	}
	amount, err := ParseAmount(payload.Order.Amount.String())
	if err != nil {
		return NotificationEvent{}, ErrMalformed
	}

	var paidAt *time.Time
	if payload.Transaction.Date != "" {
		if t, perr := time.Parse(time.RFC3339, payload.Transaction.Date); perr == nil {
			paidAt = &t
		}
	}

	return NotificationEvent{
		InvoiceNumber: payload.Order.InvoiceNumber,
		Amount:        amount,
		Status:        strings.ToUpper(payload.Transaction.Status),
		PaidAt:        paidAt,
		ApprovalCode:  payload.EmoneyPayment.ApprovalCode,
		ChannelID:     payload.Channel.ID,
		ServiceID:     payload.Service.ID,
		RequestID:     requestID,
		Raw:           append([]byte(nil), body...),
	}, nil
}

func (v *Verifier) timestampOK(value string) bool {
	ts, err := time.Parse(time.RFC3339, value)
	if err != nil {
		return false
	}
	// Notifikasi yang datang terlambat tetap sah (retry DOKU), tetapi
	// timestamp yang jauh di masa depan tidak.
	return !ts.After(v.Clock().Add(v.MaxSkew))
}

func (v *Verifier) signatureOK(requestID, timestamp, signature string, body []byte) bool {
	expected := SignNotification(v.SecretKey, v.ClientID, requestID, timestamp, v.NotificationPath, body)
	provided := strings.TrimPrefix(signature, "HMACSHA256=")
	want := strings.TrimPrefix(expected, "HMACSHA256=")
	return hmac.Equal([]byte(provided), []byte(want))
}

// SignNotification menghasilkan header Signature yang dipakai DOKU.
//
// Diekspor supaya mock dan test bisa menandatangani body yang sama, bukan
// menyalin implementasi.
func SignNotification(secret, clientID, requestID, timestamp, path string, body []byte) string {
	digest := sha256.Sum256(body)
	stringToSign := strings.Join([]string{
		"Client-Id:" + clientID,
		"Request-Id:" + requestID,
		"Request-Timestamp:" + timestamp,
		"Request-Target:" + path,
		"Digest:" + base64.StdEncoding.EncodeToString(digest[:]),
	}, "\n")
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(stringToSign))
	return "HMACSHA256=" + base64.StdEncoding.EncodeToString(mac.Sum(nil))
}
