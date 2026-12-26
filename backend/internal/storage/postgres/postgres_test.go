package postgres_test

import (
	"context"
	"crypto/rand"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/storage/postgres"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

// Test ini memakai PostgreSQL sungguhan, bukan pengganti in-memory: batasan
// yang diuji (exclusion constraint, FK komposit, partial unique index) tidak
// bisa direplikasi di SQLite. Setiap test memakai database sendiri.
func freshDB(t *testing.T) (*pgxpool.Pool, string) {
	t.Helper()
	return testsupport.NewWithURL(t)
}

func TestMigrasiNaikTurun(t *testing.T) {
	pool, dbURL := freshDB(t)
	ctx := context.Background()

	version, dirty, err := postgres.SchemaVersion(ctx, pool)
	if err != nil {
		t.Fatalf("schema version: %v", err)
	}
	if version != 13 || dirty {
		t.Fatalf("versi skema: %d dirty=%v", version, dirty)
	}

	if got := countTables(t, pool); got < 20 {
		t.Fatalf("tabel terlalu sedikit: %d", got)
	}

	// Migrate kedua harus idempoten (ErrNoChange ditelan).
	if err := postgres.Migrate(dbURL); err != nil {
		t.Fatalf("migrasi ulang harus idempoten: %v", err)
	}

	if err := postgres.DropAll(dbURL); err != nil {
		t.Fatalf("rollback: %v", err)
	}
	if got := countTables(t, pool); got != 0 {
		t.Fatalf("setelah rollback harus kosong, dapat %d tabel", got)
	}
}

func TestKlaimTumpangTindihDitolak(t *testing.T) {
	pool, _ := freshDB(t)
	resource := seedResource(t, pool)
	block := seedBlock(t, pool, resource)

	day := time.Date(2026, 11, 10, 0, 0, 0, 0, time.UTC)
	mustClaim(t, pool, resource, block, day.Add(10*time.Hour), day.Add(12*time.Hour))
	// Bersambung boleh: 10-12 dan 12-14 tidak tumpang tindih.
	mustClaim(t, pool, resource, block, day.Add(12*time.Hour), day.Add(14*time.Hour))

	_, err := pool.Exec(context.Background(),
		"INSERT INTO resource_claims (resource_id, staff_block_id, start_at, end_at) VALUES ($1, $2, $3, $4)",
		resource, block, day.Add(11*time.Hour), day.Add(13*time.Hour))
	if !isPgCode(err, "23P01") {
		t.Fatalf("klaim tumpang tindih harus ditolak exclusion constraint, dapat %v", err)
	}
}

func TestKlaimNonaktifTidakMenghalangi(t *testing.T) {
	pool, _ := freshDB(t)
	resource := seedResource(t, pool)
	block := seedBlock(t, pool, resource)
	day := time.Date(2026, 11, 11, 0, 0, 0, 0, time.UTC)

	var claimID string
	if err := pool.QueryRow(context.Background(),
		"INSERT INTO resource_claims (resource_id, staff_block_id, start_at, end_at) VALUES ($1, $2, $3, $4) RETURNING id",
		resource, block, day.Add(10*time.Hour), day.Add(12*time.Hour)).Scan(&claimID); err != nil {
		t.Fatalf("insert klaim: %v", err)
	}
	if _, err := pool.Exec(context.Background(),
		"UPDATE resource_claims SET active = false, released_at = now() WHERE id = $1", claimID); err != nil {
		t.Fatalf("lepas klaim: %v", err)
	}

	// Slot yang sama boleh dipakai lagi setelah klaim lama dinonaktifkan.
	mustClaim(t, pool, resource, block, day.Add(10*time.Hour), day.Add(12*time.Hour))
}

// TestKlaimWajibPunyaPemilik memastikan klaim tanpa reservasi/blok tidak bisa
// dibuat, supaya tidak ada slot "hilang" yang tidak bisa ditelusuri.
func TestKlaimWajibPunyaPemilik(t *testing.T) {
	pool, _ := freshDB(t)
	resource := seedResource(t, pool)
	day := time.Date(2026, 11, 13, 0, 0, 0, 0, time.UTC)

	_, err := pool.Exec(context.Background(),
		"INSERT INTO resource_claims (resource_id, start_at, end_at) VALUES ($1, $2, $3)",
		resource, day.Add(10*time.Hour), day.Add(12*time.Hour))
	if !isPgCode(err, "23514") {
		t.Fatalf("klaim tanpa pemilik harus ditolak, dapat %v", err)
	}
}

func TestNominalPembayaranHarusSamaDenganReservasi(t *testing.T) {
	pool, _ := freshDB(t)
	session := seedSession(t, pool)
	resource := seedResource(t, pool)
	resID := seedReservation(t, pool, session, resource, "awaiting_payment", 500_000, "KOPI-1")

	_, err := pool.Exec(context.Background(),
		"INSERT INTO payment_attempts (reservation_id, merchant_reference, amount, status, expires_at) VALUES ($1, $2, $3, 'queued', now() + interval '15 minutes')",
		resID, "MERCHANT-1", 400_000)
	if !isPgCode(err, "23503") {
		t.Fatalf("nominal berbeda harus ditolak FK, dapat %v", err)
	}

	if _, err := pool.Exec(context.Background(),
		"INSERT INTO payment_attempts (reservation_id, merchant_reference, amount, status, expires_at) VALUES ($1, $2, $3, 'queued', now() + interval '15 minutes')",
		resID, "MERCHANT-2", 500_000); err != nil {
		t.Fatalf("nominal sama harus diterima: %v", err)
	}
}

func TestSatuReservasiBelumBayarPerSesi(t *testing.T) {
	pool, _ := freshDB(t)
	session := seedSession(t, pool)
	resource := seedResource(t, pool)

	seedReservation(t, pool, session, resource, "awaiting_payment", 500_000, "KOPI-1")

	_, err := insertReservation(pool, session, resource, "awaiting_payment", 500_000, "KOPI-2")
	if !isPgCode(err, "23505") {
		t.Fatalf("dua hold aktif dari satu sesi harus ditolak, dapat %v", err)
	}

	if _, err := insertReservation(pool, session, resource, "confirmed", 500_000, "KOPI-3"); err != nil {
		t.Fatalf("reservasi terkonfirmasi harus boleh: %v", err)
	}
}

// --- helper ---

func isPgCode(err error, code string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == code
}

func countTables(t *testing.T, pool *pgxpool.Pool) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(context.Background(),
		"SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'schema_migrations'").Scan(&n); err != nil {
		t.Fatalf("hitung tabel: %v", err)
	}
	return n
}

func seedResource(t *testing.T, pool *pgxpool.Pool) string {
	t.Helper()
	var id string
	if err := pool.QueryRow(context.Background(),
		"INSERT INTO resources (name) VALUES ('Meeting room') RETURNING id").Scan(&id); err != nil {
		t.Fatalf("resource: %v", err)
	}
	return id
}

func seedBlock(t *testing.T, pool *pgxpool.Pool, resource string) string {
	t.Helper()
	var id string
	if err := pool.QueryRow(context.Background(),
		"INSERT INTO staff_blocks (resource_id, start_at, end_at, reason, created_by) VALUES ($1, now(), now() + interval '1 hour', 'uji', 'test') RETURNING id",
		resource).Scan(&id); err != nil {
		t.Fatalf("staff block: %v", err)
	}
	return id
}

func seedSession(t *testing.T, pool *pgxpool.Pool) string {
	t.Helper()
	token := make([]byte, 32)
	if _, err := rand.Read(token); err != nil {
		t.Fatalf("rand: %v", err)
	}
	var id string
	if err := pool.QueryRow(context.Background(),
		"INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at) VALUES ($1, $1, now() + interval '1 day') RETURNING id",
		token).Scan(&id); err != nil {
		t.Fatalf("session: %v", err)
	}
	return id
}

func mustClaim(t *testing.T, pool *pgxpool.Pool, resource, block string, start, end time.Time) {
	t.Helper()
	if _, err := pool.Exec(context.Background(),
		"INSERT INTO resource_claims (resource_id, staff_block_id, start_at, end_at) VALUES ($1, $2, $3, $4)",
		resource, block, start, end); err != nil {
		t.Fatalf("insert klaim %s-%s: %v", start, end, err)
	}
}

func seedReservation(t *testing.T, pool *pgxpool.Pool, session, resource, status string, total int64, code string) string {
	t.Helper()
	id, err := insertReservation(pool, session, resource, status, total, code)
	if err != nil {
		t.Fatalf("reservation: %v", err)
	}
	return id
}

func insertReservation(pool *pgxpool.Pool, session, resource, status string, total int64, code string) (string, error) {
	start := time.Date(2026, 11, 12, 10, 0, 0, 0, time.UTC)
	var id string
	err := pool.QueryRow(context.Background(),
		`INSERT INTO reservations
		(code, session_id, resource_id, customer_name, customer_email, customer_phone,
		 start_at, end_at, room_preference, table_layout, purpose, guest_count,
		 status, total, package_snapshot, payment_deadline)
		VALUES ($1, $2, $3, 'Rani', 'rani@example.com', '+6281234567890',
		 $4, $5, 'indoor', 'boardroom', 'meeting', 5,
		 $6, $7, '{}'::jsonb, now() + interval '15 minutes')
		RETURNING id`,
		code, session, resource, start, start.Add(2*time.Hour), status, total).Scan(&id)
	return id, err
}
