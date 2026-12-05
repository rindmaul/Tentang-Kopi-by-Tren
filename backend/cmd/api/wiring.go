package main

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/dokunotify"
	"github.com/tentang-kopi/backend/internal/order"
	"github.com/tentang-kopi/backend/internal/payments"
)

// orderService adalah alias agar main.go tidak mengimpor package order
// hanya untuk nama tipe.
type orderService = order.Service

// notifier adalah alias untuk handler notifikasi, atau nil saat DOKU mati.
type notifier = *dokunotify.Handler

// orderStore membuat penyimpanan pesanan in-memory.
func orderStore() order.Store { return order.NewMemoryStore() }

// httpClient mengembalikan klien HTTP dengan timeout per request supaya
// goroutine tidak menggantung saat gateway tidak merespons.
func httpClient() *http.Client {
	return &http.Client{Timeout: 20 * time.Second}
}

// buildGateway memilih DOKU atau gateway yang dinonaktifkan.
// Gateway yang dinonaktifkan selalu gagal dengan pesan jelas, bukan diam-diam.
func buildGateway(cfg config.Config) payments.Gateway {
	if !cfg.PaymentEnabled() {
		slog.Warn("pembayaran nonaktif (mode mock), order akan ditolak")
		return payments.Disabled{}
	}
	gateway := doku.NewGateway(newDokuClient(cfg), time.Duration(cfg.OrderExpiryHour)*time.Hour)
	gateway.ReturnURL = cfg.PaymentReturnURL
	if cfg.PublicBaseURL != "" {
		gateway.NotificationURL = cfg.PublicBaseURL + "/v1/payments/doku/notification"
	}
	return gateway
}

// newDokuClient membuat klien DOKU dari konfigurasi.
func newDokuClient(cfg config.Config) *doku.Client {
	return doku.New(
		httpClient(),
		cfg.Doku.BaseURL,
		cfg.Doku.ClientID,
		cfg.Doku.SecretKey,
		cfg.Doku.SignatureSep,
	)
}

// buildNotifier menyiapkan handler notifikasi DOKU.
//
// Saat DOKU nonaktif, notifikasi tidak dipasang sama sekali supaya tidak ada
// endpoint publik yang menerima pembayaran palsu.
func buildNotifier(cfg config.Config, store dokunotify.OrderStore) notifier {
	if !cfg.PaymentEnabled() {
		return nil
	}
	return &dokunotify.Handler{
		Verify:  newDokuClient(cfg),
		Orders:  store,
		Clock:   func() string { return time.Now().UTC().Format(time.RFC3339) },
		OnError: func(err error) { slog.Warn("notifikasi ditolak", "error", err) },
	}
}
