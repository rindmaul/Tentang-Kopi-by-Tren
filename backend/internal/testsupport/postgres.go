// Package testsupport menyediakan database PostgreSQL sementara per test.
//
// Setiap test mendapat database sendiri yang dibuat dari template0 dan dihapus
// saat selesai. Ini mencegah paket test yang berbeda saling menghapus skema
// ketika `go test ./...` menjalankan paket secara paralel.
//
// Wajib TEST_DATABASE_URL (mis. dari scripts/dev-db.sh start). Tanpa variabel
// itu test di-skip, bukan diganti dengan in-memory.
package testsupport

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net/url"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/storage/postgres"
)

const adminTimeout = 30 * time.Second

// New membuat database kosong, menjalankan migrasi, dan mengembalikan pool.
func New(t *testing.T) *pgxpool.Pool {
	t.Helper()
	pool, _ := NewWithURL(t)
	return pool
}

// NewWithURL sama seperti New tetapi juga mengembalikan URL database test,
// dibutuhkan test yang menjalankan migrasi/rollback sendiri.
func NewWithURL(t *testing.T) (*pgxpool.Pool, string) {
	t.Helper()
	base := os.Getenv("TEST_DATABASE_URL")
	if base == "" {
		t.Skip("TEST_DATABASE_URL kosong; jalankan scripts/dev-db.sh start")
	}

	ctx, cancel := context.WithTimeout(context.Background(), adminTimeout)
	defer cancel()

	name := "kopi_test_" + randomHex(6)
	admin, err := pgxpool.New(ctx, base)
	if err != nil {
		t.Fatalf("koneksi admin: %v", err)
	}
	if _, err := admin.Exec(ctx, fmt.Sprintf("CREATE DATABASE %q TEMPLATE template0", name)); err != nil {
		admin.Close()
		t.Fatalf("buat database test: %v", err)
	}
	admin.Close()

	childURL, err := withDatabase(base, name)
	if err != nil {
		t.Fatalf("susun URL database test: %v", err)
	}
	if err := postgres.Migrate(childURL); err != nil {
		t.Fatalf("migrasi database test: %v", err)
	}

	pool, err := postgres.NewPool(ctx, config.Database{
		URL:              childURL,
		APIPoolMax:       6,
		WorkerPoolMax:    2,
		StatementTimeout: 10 * time.Second,
	})
	if err != nil {
		t.Fatalf("pool database test: %v", err)
	}

	t.Cleanup(func() {
		pool.Close()
		cleanupCtx, cancelCleanup := context.WithTimeout(context.Background(), adminTimeout)
		defer cancelCleanup()
		admin, err := pgxpool.New(cleanupCtx, base)
		if err != nil {
			return
		}
		defer admin.Close()
		_, _ = admin.Exec(cleanupCtx, fmt.Sprintf("DROP DATABASE IF EXISTS %q WITH (FORCE)", name))
	})
	return pool, childURL
}

// withDatabase mengganti nama database pada URL.
func withDatabase(raw, name string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return "", err
	}
	u.Path = "/" + name
	return u.String(), nil
}

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "fallback"
	}
	return hex.EncodeToString(b)
}
