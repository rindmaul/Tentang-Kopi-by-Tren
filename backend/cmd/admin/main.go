// Command admin mengelola akun staf: tidak ada pendaftaran publik.
//
// Pemakaian:
//
//	ADMIN_PASSWORD=... DATABASE_URL=... go run ./cmd/admin create --email staf@toko.id
//	ADMIN_PASSWORD=... DATABASE_URL=... go run ./cmd/admin reset-password --email staf@toko.id
//	DATABASE_URL=... go run ./cmd/admin list
//
// Kata sandi dibaca dari ADMIN_PASSWORD supaya tidak muncul di riwayat shell.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/storage/postgres"
)

func main() {
	if err := run(); err != nil {
		slog.Error("admin gagal", "error", err)
		os.Exit(1)
	}
}

func run() error {
	if len(os.Args) < 2 {
		return errors.New("pemakaian: admin create|reset-password|list [--email ...]")
	}
	command := os.Args[1]
	fs := flag.NewFlagSet(command, flag.ContinueOnError)
	email := fs.String("email", "", "email staf")
	if err := fs.Parse(os.Args[2:]); err != nil {
		return err
	}

	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return errors.New("DATABASE_URL wajib diisi")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := postgres.NewPool(ctx, config.Database{
		URL: url, APIPoolMax: 2, WorkerPoolMax: 1, StatementTimeout: 10 * time.Second,
	})
	if err != nil {
		return err
	}
	defer pool.Close()

	switch command {
	case "list":
		return list(ctx, pool)
	case "create", "reset-password":
		if strings.TrimSpace(*email) == "" {
			return errors.New("--email wajib diisi")
		}
		password, err := readPassword()
		if err != nil {
			return err
		}
		hash, err := admin.HashPassword(password)
		if err != nil {
			return err
		}
		if command == "create" {
			return create(ctx, pool, *email, hash)
		}
		return reset(ctx, pool, *email, hash)
	default:
		return fmt.Errorf("perintah tidak dikenal: %s", command)
	}
}

func readPassword() (string, error) {
	if v := os.Getenv("ADMIN_PASSWORD"); v != "" {
		return v, nil
	}
	stat, _ := os.Stdin.Stat()
	if stat != nil && stat.Mode()&os.ModeCharDevice != 0 {
		return "", errors.New("set ADMIN_PASSWORD (hindari mengetik sandi di argv)")
	}
	line, err := bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil {
		return "", err
	}
	return strings.TrimRight(line, "\r\n"), nil
}

func create(ctx context.Context, pool *pgxpool.Pool, email, hash string) error {
	_, err := pool.Exec(ctx, `
		INSERT INTO admin_users (email, password_hash, active)
		VALUES (lower($1), $2, true)`, email, hash)
	if err != nil {
		return fmt.Errorf("buat admin: %w", err)
	}
	slog.Info("akun staf dibuat", "email", strings.ToLower(email))
	return nil
}

func reset(ctx context.Context, pool *pgxpool.Pool, email, hash string) error {
	tag, err := pool.Exec(ctx, `
		UPDATE admin_users SET password_hash = $2 WHERE lower(email) = lower($1)`, email, hash)
	if err != nil {
		return fmt.Errorf("reset sandi: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	if _, err := pool.Exec(ctx, `
		UPDATE admin_sessions SET revoked_at = now()
		WHERE admin_id = (SELECT id FROM admin_users WHERE lower(email) = lower($1))
		  AND revoked_at IS NULL`, email); err != nil {
		return fmt.Errorf("cabut sesi lama: %w", err)
	}
	slog.Info("sandi staf direset dan sesi lama dicabut", "email", strings.ToLower(email))
	return nil
}

func list(ctx context.Context, pool *pgxpool.Pool) error {
	rows, err := pool.Query(ctx, "SELECT email, active, created_at FROM admin_users ORDER BY email")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var (
			email   string
			active  bool
			created time.Time
		)
		if err := rows.Scan(&email, &active, &created); err != nil {
			return err
		}
		fmt.Printf("%s	aktif=%v	dibuat=%s\n", email, active, created.Format(time.RFC3339))
	}
	return rows.Err()
}
