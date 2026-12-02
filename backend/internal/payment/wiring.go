package payment

import (
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/qris"
)

// NotificationPath adalah path callback yang terdaftar di DOKU. Nilai ini juga
// dipakai verifikasi tanda tangan, jadi tidak boleh berbeda dengan route.
const NotificationPath = "/v1/payments/doku/notification"

// NewFromConfig merakit service pembayaran dari konfigurasi.
//
// Mengembalikan (nil, nil) bila pembayaran berjalan dalam mode mock: tidak ada
// adapter DOKU, sehingga route notifikasi juga tidak dipasang.
func NewFromConfig(cfg config.Config, pool *pgxpool.Pool) (*Service, error) {
	if cfg.Payment.Mode == config.PaymentModeMock {
		// Mode mock hanya untuk lokal/test. Di produksi tidak ada gateway:
		// lebih baik pembayaran mati daripada menerima QR palsu.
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
		}, nil
	}
	if !cfg.PaymentEnabled() {
		return nil, nil
	}
	key, err := config.ParseRSAPrivateKey(cfg.Doku.PrivateKey)
	if err != nil {
		return nil, fmt.Errorf("kunci privat DOKU: %w", err)
	}
	client, err := qris.New(qris.Config{
		ClientID:         cfg.Doku.ClientID,
		SecretKey:        cfg.Doku.SecretKey,
		MerchantID:       cfg.Doku.MerchantID,
		TerminalID:       cfg.Doku.TerminalID,
		BaseURL:          cfg.Doku.BaseURL,
		NotificationPath: NotificationPath,
		PostalCode:       cfg.Doku.PostalCode,
		PrivateKey:       key,
		HTTPClient:       &http.Client{Timeout: cfg.Doku.Timeout},
	})
	if err != nil {
		return nil, err
	}
	verifier, err := qris.NewVerifier(cfg.Doku.ClientID, cfg.Doku.SecretKey, NotificationPath)
	if err != nil {
		return nil, err
	}
	return &Service{
		Pool:           pool,
		Gateway:        client,
		Verifier:       verifier,
		ClientID:       cfg.Doku.ClientID,
		Clock:          time.Now,
		GraceMinutes:   cfg.Reservations.GraceMinutes,
		PaymentMinutes: cfg.Reservations.PaymentMinutes,
	}, nil
}
