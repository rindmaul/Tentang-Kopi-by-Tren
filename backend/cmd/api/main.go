// Package main menjalankan API backend.
//
// Standar saja: net/http, tanpa framework. PostgreSQL adalah satu-satunya
// penyimpanan data katalog dan reservasi; tidak ada fallback in-memory.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/session"
	"github.com/tentang-kopi/backend/internal/storage/postgres"
	"github.com/tentang-kopi/backend/internal/tableorder"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, nil)))
	if err := run(); err != nil {
		slog.Error("server berhenti", "error", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	startCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	pool, err := postgres.NewPool(startCtx, cfg.Database)
	if err != nil {
		return fmt.Errorf("database: %w", err)
	}
	defer pool.Close()

	repo := catalog.NewPostgres(pool)
	gateway := buildGateway(cfg)
	store := orderStore()
	svc := &orderService{
		Catalog:  repo,
		Payments: gateway,
		Store:    store,
		Expiry:   time.Duration(cfg.OrderExpiryHour) * time.Hour,
	}

	resSvc, err := reservation.New(reservation.NewPostgresStore(pool), time.Now)
	if err != nil {
		return err
	}
	resSvc.PaymentMinutes = cfg.Reservations.PaymentMinutes
	resSvc.GraceMinutes = cfg.Reservations.GraceMinutes

	paySvc, err := payment.NewFromConfig(cfg, pool)
	if err != nil {
		return err
	}

	orders, err := tableorder.New(pool, time.Now)
	if err != nil {
		return err
	}
	orders.Enabled = cfg.Ordering.Enabled
	// QRIS pesanan meja memakai DOKU Checkout yang sama dengan reservasi.
	// QRIS statis kafe tidak dipakai untuk pesanan baru; hanya baris lama yang
	// masih dibaca lewat fallback legacy.
	orders.QRISEnabled = paySvc != nil
	orders.PaymentMinutes = cfg.Ordering.PaymentMinutes
	orders.CashierTTL = time.Duration(cfg.Ordering.CashierTTLMinute) * time.Minute

	adminSvc := admin.New(pool)

	handler := &httpapi.Handler{
		Catalog:        repo,
		Orders:         svc,
		Reservations:   resSvc,
		Sessions:       session.NewStore(pool),
		Payments:       paySvc,
		Admin:          adminSvc,
		TableOrders:    orders,
		SecureCookies:  cfg.IsProduction(),
		AllowedOrigins: cfg.AllowedOrigins,
		Log:            slog.Default(),
	}
	return serve(cfg, handler, buildNotifier(cfg, store))
}

// serve menjalankan server sampai menerima sinyal berhenti.
func serve(cfg config.Config, h *httpapi.Handler, notify notifier) error {
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           httpapi.NewRouter(h, cfg, notify),
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       readTimeout,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       idleTimeout,
		MaxHeaderBytes:    maxHeaderBytes,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	slog.Info("server jalan", "port", cfg.Port, "paymentMode", cfg.Payment.Mode)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

// Batas waktu server. ReadHeaderTimeout mencegah koneksi lambat dengan header
// yang belum selesai menahan slot. ReadTimeout menutup celah setelah header
// selesai: tanpa itu client bisa mengirim body selambat mungkin dan menahan
// koneksi tanpa batas.
const (
	readHeaderTimeout = 10 * time.Second
	readTimeout       = 15 * time.Second
	writeTimeout      = 30 * time.Second
	idleTimeout       = 60 * time.Second
	shutdownTimeout   = 10 * time.Second
	maxHeaderBytes    = 32 << 10
)
