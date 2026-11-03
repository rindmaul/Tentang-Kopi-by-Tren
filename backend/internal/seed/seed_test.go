package seed_test

import (
	"context"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/storage/postgres"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

func freshPool(t *testing.T) (*pgxpool.Pool, string) {
	t.Helper()
	return testsupport.NewWithURL(t)
}

func count(t *testing.T, pool *pgxpool.Pool, query string) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(context.Background(), query).Scan(&n); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return n
}

func TestSeedIdempoten(t *testing.T) {
	pool, _ := freshPool(t)
	ctx := context.Background()

	res, err := seed.Apply(ctx, pool)
	if err != nil {
		t.Fatalf("seed pertama: %v", err)
	}
	if res.Categories != 6 {
		t.Errorf("kategori: %d, mau 6", res.Categories)
	}
	if res.Items != 77 {
		t.Errorf("item: %d, mau 77", res.Items)
	}
	if res.Options != 11 {
		t.Errorf("opsi: %d, mau 11", res.Options)
	}
	if res.ResourceID == "" {
		t.Error("resource aktif harus ada")
	}
	if got := count(t, pool, "SELECT count(*) FROM menu_items WHERE drink_eligible"); got != 42 {
		t.Errorf("item minuman eligible: %d, mau 42", got)
	}

	rev1, err := seed.Rev(ctx, pool)
	if err != nil {
		t.Fatalf("revisi: %v", err)
	}

	// Seed kedua tidak boleh mengubah data maupun menaikkan revisi.
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed kedua: %v", err)
	}
	rev2, err := seed.Rev(ctx, pool)
	if err != nil {
		t.Fatalf("revisi: %v", err)
	}
	if rev1 != rev2 {
		t.Fatalf("revisi berubah tanpa perubahan data: %d -> %d", rev1, rev2)
	}
	if got := count(t, pool, "SELECT count(*) FROM resources WHERE active"); got != 1 {
		t.Errorf("resource aktif harus tepat satu, dapat %d", got)
	}
}

// TestSeedTidakMenghidupkanItemNonaktif menjaga keputusan staf: seed ulang
// tidak boleh mengaktifkan lagi menu yang sudah dimatikan.
func TestSeedTidakMenghidupkanItemNonaktif(t *testing.T) {
	pool, _ := freshPool(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}
	if _, err := pool.Exec(ctx, "UPDATE menu_items SET active = false WHERE id = 'kopi-dingin-americano'"); err != nil {
		t.Fatalf("nonaktifkan: %v", err)
	}
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed ulang: %v", err)
	}

	var active bool
	if err := pool.QueryRow(ctx, "SELECT active FROM menu_items WHERE id = 'kopi-dingin-americano'").Scan(&active); err != nil {
		t.Fatalf("baca item: %v", err)
	}
	if active {
		t.Fatal("seed tidak boleh mengaktifkan kembali item yang dimatikan staf")
	}
}

// TestDataBertahanSetelahReconnect memastikan data benar-benar di PostgreSQL,
// bukan cache proses.
func TestDataBertahanSetelahReconnect(t *testing.T) {
	pool, dbURL := freshPool(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}
	pool.Close()

	pool2, err := postgres.NewPool(ctx, config.Database{URL: dbURL, APIPoolMax: 2, WorkerPoolMax: 1, StatementTimeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("pool baru: %v", err)
	}
	t.Cleanup(pool2.Close)
	if got := count(t, pool2, "SELECT count(*) FROM menu_items"); got != 77 {
		t.Fatalf("item setelah reconnect: %d, mau 77", got)
	}
}
