// Package main menjalankan API backend.
//
// Standar saja: net/http, tanpa framework dan tanpa dependensi eksternal.
// Kalau nanti butuh router lain atau ORM, catat alasannya di handoff.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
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
	repo, err := catalog.NewMemory()
	if err != nil {
		return err
	}
	gateway := buildGateway(cfg)
	store := orderStore()
	svc := &orderService{Catalog: repo, Payments: gateway, Store: store}
	handler := &httpapi.Handler{Catalog: repo, Orders: svc, Log: slog.Default()}
	return serve(cfg, handler, buildNotifier(cfg, store))
}

// serve menjalankan server sampai menerima sinyal berhenti.
func serve(cfg config.Config, h *httpapi.Handler, notify notifier) error {
	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           httpapi.NewRouter(h, cfg, notify),
		ReadHeaderTimeout: readHeaderTimeout,
		IdleTimeout:       idleTimeout,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		_ = srv.Shutdown(shutdown)
	}()
	slog.Info("server jalan", "port", cfg.Port, "doku", cfg.Doku.Enabled)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

// Batas waktu server. ReadHeaderTimeout mencegah koneksi lambat dengan header
// yang belum selesai menahan slot.
const (
	readHeaderTimeout = 10 * time.Second
	idleTimeout       = 60 * time.Second
	shutdownTimeout   = 10 * time.Second
)
