// Command migrate menjalankan migrasi skema PostgreSQL.
//
// Dijalankan sekali per rilis (container migrate), bukan dari setiap instance
// API. Tanpa argumen: naik ke versi terbaru. "down": turun satu versi, hanya
// untuk rollback manual yang disengaja.
package main

import (
	"errors"
	"log/slog"
	"os"

	"github.com/tentang-kopi/backend/internal/storage/postgres"
)

func main() {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		slog.Error("DATABASE_URL wajib diisi")
		os.Exit(1)
	}

	var err error
	action := "up"
	if len(os.Args) > 1 {
		action = os.Args[1]
	}
	switch action {
	case "up":
		err = postgres.Migrate(url)
	case "down":
		err = postgres.Rollback(url)
	default:
		err = errors.New("pemakaian: migrate [up|down]")
	}
	if err != nil {
		slog.Error("migrasi gagal", "action", action, "error", err)
		os.Exit(1)
	}
	slog.Info("migrasi selesai", "action", action)
}
