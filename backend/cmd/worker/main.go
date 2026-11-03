// Command worker menjalankan job durabel dari PostgreSQL.
//
// Instance ini tidak melayani HTTP. Ia mengambil job dengan lease, menjalankan
// handler, lalu menyimpan hasilnya. Handler pembayaran DOKU dan email
// didaftarkan pada fase berikutnya; tanpa handler worker tetap hidup dan
// mengirim heartbeat, sehingga deployment bisa diuji lebih dulu.
package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/jobs"
	"github.com/tentang-kopi/backend/internal/storage/postgres"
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

	// Worker memakai pool sendiri yang kecil supaya tidak menghabiskan
	// koneksi milik API.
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

	queue := jobs.NewQueue(pool)
	name := os.Getenv("WORKER_NAME")
	if name == "" {
		name = "worker"
	}

	w := worker.New(queue, worker.Config{
		Name:        name,
		Concurrency: map[string]int{"payment_generate": 2, "email_send": 2},
	})

	// Fase 6 dan 10 mendaftarkan handler di sini. Sampai saat itu worker
	// hanya menjaga heartbeat dan tidak mengambil job apa pun.
	slog.Warn("worker belum punya handler terdaftar; hanya heartbeat",
		"kinds", w.Kinds())

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	return w.Run(ctx)
}
