// Command worker menjalankan job durabel: pembuatan QR, pemrosesan
// notifikasi, rekonsiliasi, dan penyapuan reservasi kedaluwarsa.
//
// Instance ini tidak melayani HTTP. Handler hanya didaftarkan bila adapter
// pembayaran aktif; tanpa itu worker tetap heartbeat.
package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/email"
	"github.com/tentang-kopi/backend/internal/jobs"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/storage/postgres"
	"github.com/tentang-kopi/backend/internal/tableorder"
	"github.com/tentang-kopi/backend/internal/worker"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, nil)))
	if err := run(); err != nil {
		slog.Error("worker berhenti", "error", err)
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

	pool, err := postgres.NewPool(startCtx, config.Database{
		URL:              cfg.Database.URL,
		APIPoolMax:       cfg.Database.WorkerPoolMax,
		WorkerPoolMax:    cfg.Database.WorkerPoolMax,
		StatementTimeout: cfg.Database.StatementTimeout,
	})
	if err != nil {
		return err
	}
	defer pool.Close()

	paySvc, err := payment.NewFromConfig(cfg, pool)
	if err != nil {
		return err
	}

	sender, err := buildEmailSender(cfg)
	if err != nil {
		return err
	}
	dispatcher := &email.Dispatcher{
		Pool:    pool,
		Sender:  sender,
		From:    cfg.Email.From,
		StaffTo: splitEmails(cfg.Email.StaffTo),
		Clock:   time.Now,
	}
	if sender == nil {
		slog.Warn("EMAIL_PROVIDER=disabled: notifikasi akan ditandai disabled")
	}

	queue := jobs.NewQueue(pool)
	name := os.Getenv("WORKER_NAME")
	if name == "" {
		name = "worker"
	}

	w := worker.New(queue, worker.Config{
		Name: name,
		Concurrency: map[string]int{
			"payment_generate":  2,
			"webhook_process":   2,
			"payment_reconcile": 2,
			"email_send":        2,
		},
	})

	w.Handle("email_send", func(ctx context.Context, job jobs.Job) error {
		if job.EntityID == nil {
			return nil
		}
		return dispatcher.Send(ctx, *job.EntityID)
	})

	if paySvc == nil {
		slog.Warn("pembayaran mode mock: handler pembayaran tidak didaftarkan")
	} else {
		w.Handle("payment_generate", entityHandler(paySvc.Generate, "payment_generate"))
		w.Handle("webhook_process", entityHandler(paySvc.ProcessWebhook, "webhook_process"))
		w.Handle("payment_reconcile", entityHandler(paySvc.Reconcile, "payment_reconcile"))
	}

	orders, err := tableorder.New(pool, time.Now)
	if err != nil {
		return err
	}
	orders.CashierTTL = time.Duration(cfg.Ordering.CashierTTLMinute) * time.Minute

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if paySvc != nil {
		go sweep(ctx, paySvc)
	}
	// Pesanan meja tidak bergantung pada adapter pembayaran DOKU, jadi disapu
	// terpisah supaya tetap jalan saat DOKU nonaktif.
	go sweepOrders(ctx, orders)
	return w.Run(ctx)
}

// entityHandler membungkus fungsi yang bekerja pada satu entity id.
func entityHandler(fn func(context.Context, string) error, kind string) worker.Handler {
	return func(ctx context.Context, job jobs.Job) error {
		if job.EntityID == nil {
			slog.Warn("job tanpa entity, dilewati", "kind", kind, "job", job.ID)
			return nil
		}
		return fn(ctx, *job.EntityID)
	}
}

// sweep menjalankan expiry dan rekonsiliasi periodik setiap 30 detik.
func sweep(ctx context.Context, svc *payment.Service) {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			sweepCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			if n, err := svc.ExpireDue(sweepCtx, 50); err != nil {
				slog.Warn("expiry gagal", "error", err)
			} else if n > 0 {
				slog.Info("reservasi kedaluwarsa", "jumlah", n)
			}
			if n, err := svc.EnqueueDueReconciliations(sweepCtx, 50); err != nil {
				slog.Warn("rekonsiliasi periodik gagal", "error", err)
			} else if n > 0 {
				slog.Info("rekonsiliasi diantrekan", "jumlah", n)
			}
			cancel()
		}
	}
}

// sweepOrders mengakhiri pesanan kasir yang tidak kunjung dibayar dan QRIS
// yang lewat batas bayar tanpa pernah diklaim.
func sweepOrders(ctx context.Context, orders *tableorder.Service) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			sweepCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			if n, err := orders.ExpireUnpaid(sweepCtx, 50); err != nil {
				slog.Warn("expiry pesanan meja gagal", "error", err)
			} else if n > 0 {
				slog.Info("pesanan meja kedaluwarsa", "jumlah", n)
			}
			cancel()
		}
	}
}

// buildEmailSender memilih provider email; nil berarti disabled.
func buildEmailSender(cfg config.Config) (email.Sender, error) {
	switch cfg.Email.Provider {
	case config.EmailResend:
		return email.NewResend(cfg.Email.APIKey, cfg.Email.From), nil
	case config.EmailCapture:
		return email.NewCapture(cfg.Email.CaptureDir), nil
	default:
		return nil, nil
	}
}

func splitEmails(value string) []string {
	if value == "" {
		return nil
	}
	parts := strings.Split(value, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if part = strings.TrimSpace(part); part != "" {
			out = append(out, part)
		}
	}
	return out
}
