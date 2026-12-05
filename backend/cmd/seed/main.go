// Command seed mengisi katalog, identitas bisnis, paket, opsi, dan resource.
//
// Jalankan setelah migrasi: seed tidak membuat skema. Operasi ini idempoten,
// jadi aman dijalankan ulang saat deploy.
package main

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"time"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/storage/postgres"
)

func main() {
	if err := run(); err != nil {
		slog.Error("seed gagal", "error", err)
		os.Exit(1)
	}
}

func run() error {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return errors.New("DATABASE_URL wajib diisi")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pool, err := postgres.NewPool(ctx, config.Database{
		URL:              url,
		APIPoolMax:       2,
		WorkerPoolMax:    1,
		StatementTimeout: 10 * time.Second,
	})
	if err != nil {
		return err
	}
	defer pool.Close()

	res, err := seed.Apply(ctx, pool)
	if err != nil {
		return err
	}
	rev, err := seed.Rev(ctx, pool)
	if err != nil {
		return err
	}
	slog.Info("seed selesai",
		"categories", res.Categories,
		"items", res.Items,
		"options", res.Options,
		"package", res.PackageID,
		"resource", res.ResourceID,
		"configRevision", rev,
	)
	return nil
}
