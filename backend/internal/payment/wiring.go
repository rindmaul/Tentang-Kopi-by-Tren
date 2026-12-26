package payment

import (
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/doku"
)

// NotificationPath adalah path callback yang terdaftar di DOKU. Nilai ini juga
// dipakai verifikasi tanda tangan, jadi tidak boleh berbeda dengan route.
const NotificationPath = "/v1/payments/doku/notification"

// NewFromConfig merakit service pembayaran dari konfigurasi.
//
// Mengembalikan (nil, nil) bila pembayaran berjalan dalam mode mock di
// production: lebih baik pembayaran mati daripada menerima QR palsu. Di luar
// production, mock tetap dipakai untuk development/test.
func NewFromConfig(cfg config.Config, pool *pgxpool.Pool) (*Service, error) {
	if cfg.Payment.Mode == config.PaymentModeMock {
		if cfg.IsProduction() {
			return nil, nil
		}
		return &Service{
			Pool:           pool,
			Gateway:        NewMockGateway(),
			ClientID:       "mock",
			Clock:          time.Now,
			GraceMinutes:   cfg.Reservations.GraceMinutes,
			PaymentMinutes: cfg.Reservations.PaymentMinutes,
			ReturnURL:      cfg.PaymentReturnURL,
			PublicBaseURL:  cfg.PublicBaseURL,
			NotificationURL: func() string {
				if cfg.PublicBaseURL == "" {
					return ""
				}
				return cfg.PublicBaseURL + NotificationPath
			}(),
			Mock: true,
		}, nil
	}
	if !cfg.PaymentEnabled() {
		return nil, nil
	}

	timeout := cfg.Doku.Timeout
	if timeout <= 0 {
		timeout = 20 * time.Second
	}
	client := doku.New(
		&http.Client{Timeout: timeout},
		cfg.Doku.BaseURL,
		cfg.Doku.ClientID,
		cfg.Doku.SecretKey,
		cfg.Doku.SignatureSep,
	)
	verifier, err := NewNotificationVerifier(client, NotificationPath)
	if err != nil {
		return nil, fmt.Errorf("verifikator notifikasi DOKU: %w", err)
	}
	notificationURL := ""
	if cfg.PublicBaseURL != "" {
		notificationURL = cfg.PublicBaseURL + NotificationPath
	}
	return &Service{
		Pool:            pool,
		Gateway:         client,
		Verifier:        verifier,
		ClientID:        cfg.Doku.ClientID,
		Clock:           time.Now,
		GraceMinutes:    cfg.Reservations.GraceMinutes,
		PaymentMinutes:  cfg.Reservations.PaymentMinutes,
		ReturnURL:       cfg.PaymentReturnURL,
		PublicBaseURL:   cfg.PublicBaseURL,
		NotificationURL: notificationURL,
	}, nil
}
