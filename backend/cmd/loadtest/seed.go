package main

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// seedData membuat dataset historis dan booking masa depan untuk uji beban.
//
// Semua baris berawalan TK-H- (historis) dihapus lebih dulu sehingga perintah
// ini idempoten. Booking masa depan memakai TK-F- dan blokir memakai alasan
// "loadtest".
func seedData(ctx context.Context, pool *pgxpool.Pool, count int) error {
	if count <= 0 {
		return fmt.Errorf("jumlah seed harus > 0")
	}
	if _, err := pool.Exec(ctx, "DELETE FROM jobs WHERE dedupe_key LIKE 'seed-job-%'"); err != nil {
		return fmt.Errorf("hapus job seed lama: %w", err)
	}
	if _, err := pool.Exec(ctx, "DELETE FROM audit_log WHERE actor = 'seed'"); err != nil {
		return fmt.Errorf("hapus audit seed lama: %w", err)
	}

	if _, err := pool.Exec(ctx, `DELETE FROM reservations WHERE code LIKE 'TK-H-%' OR code LIKE 'TK-F-%'`); err != nil {
		return fmt.Errorf("hapus data lama: %w", err)
	}
	if _, err := pool.Exec(ctx, `DELETE FROM staff_blocks WHERE reason = 'loadtest'`); err != nil {
		return fmt.Errorf("hapus blokir lama: %w", err)
	}

	var resourceID string
	if err := pool.QueryRow(ctx, "SELECT id::text FROM resources WHERE active LIMIT 1").Scan(&resourceID); err != nil {
		return fmt.Errorf("resource aktif belum ada (jalankan cmd/seed): %w", err)
	}
	var pkgCount int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM reservation_packages").Scan(&pkgCount); err != nil || pkgCount == 0 {
		return fmt.Errorf("paket reservasi belum di-seed (jalankan cmd/seed)")
	}

	// 200 sesi tamu; hash dibuat deterministik dari md5 (cukup untuk data uji).
	if _, err := pool.Exec(ctx, `
		INSERT INTO guest_sessions (token_hash, csrf_hash, created_at, expires_at)
		SELECT decode(md5('loadtest-session-' || g::text), 'hex'),
		       decode(md5('loadtest-csrf-' || g::text), 'hex'),
		       now() - interval '1 day', now() + interval '30 days'
		FROM generate_series(1, 200) g
		ON CONFLICT (token_hash) DO NOTHING`); err != nil {
		return fmt.Errorf("sesi uji: %w", err)
	}

	snapshot := `{"id":"meeting-room-2-jam","price":500000,"currency":"IDR","durationMinutes":120,"maxGuests":25,"includedDrinks":5,"includedPlatters":3}`
	start := time.Now()
	if _, err := pool.Exec(ctx, `
		WITH sess AS (
			SELECT id, row_number() OVER (ORDER BY created_at) AS rn, count(*) OVER () AS total
			FROM guest_sessions
		), base AS (
			SELECT g,
			       now() - ((g % 730) || ' days')::interval - ((g % 10) || ' hours')::interval AS start_at
			FROM generate_series(1, $1) g
		)
		INSERT INTO reservations (
			code, session_id, resource_id, customer_name, customer_email, customer_phone,
			start_at, end_at, room_preference, table_layout, purpose, guest_count,
			status, total, currency, package_snapshot, payment_deadline, created_at, confirmed_at)
		SELECT 'TK-H-' || lpad(b.g::text, 6, '0'), s.id, $2::uuid,
		       'Tamu ' || b.g, 'tamu' || b.g || '@example.com', '+6281234567890',
		       b.start_at, b.start_at + interval '2 hours', 'indoor', 'Boardroom', 'Rapat',
		       (b.g % 25) + 1,
		       CASE WHEN b.g % 10 < 7 THEN 'confirmed' WHEN b.g % 10 < 9 THEN 'expired' ELSE 'cancelled' END,
		       500000, 'IDR', $3::jsonb,
		       b.start_at - interval '1 day',
		       b.start_at - interval '1 day',
		       CASE WHEN b.g % 10 < 7 THEN b.start_at - interval '23 hours' END
		FROM base b
		JOIN sess s ON s.rn = (b.g % s.total) + 1`, count, resourceID, snapshot); err != nil {
		return fmt.Errorf("seed reservasi: %w", err)
	}

	if _, err := pool.Exec(ctx, `
		INSERT INTO payment_attempts
			(reservation_id, merchant_reference, amount, status, expires_at, created_at, paid_at)
		SELECT r.id, 'PAY-' || r.code, r.total,
		       CASE WHEN r.status = 'confirmed' THEN 'paid' ELSE 'expired' END,
		       r.payment_deadline, r.created_at,
		       CASE WHEN r.status = 'confirmed' THEN r.confirmed_at END
		FROM reservations r
		WHERE r.code LIKE 'TK-H-%'`); err != nil {
		return fmt.Errorf("seed payment attempt: %w", err)
	}

	// Beberapa ribu event, job selesai, dan audit agar planner melihat data nyata.
	if _, err := pool.Exec(ctx, `
		INSERT INTO payment_events (payment_attempt_id, source, status, amount, observed_at)
		SELECT a.id, 'webhook', 'paid', a.amount, a.created_at + interval '5 minutes'
		FROM payment_attempts a
		JOIN reservations r ON r.id = a.reservation_id
		WHERE r.code LIKE 'TK-H-%' AND a.status = 'paid'
		LIMIT 5000`); err != nil {
		return fmt.Errorf("seed payment event: %w", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO jobs (kind, entity_id, dedupe_key, run_at, status, attempts, created_at, updated_at)
		SELECT 'email_send', r.id, 'seed-job-' || r.code, r.created_at, 'done', 1, r.created_at, r.created_at
		FROM reservations r WHERE r.code LIKE 'TK-H-%' LIMIT 5000`); err != nil {
		return fmt.Errorf("seed job: %w", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO audit_log (actor, action, entity_type, entity_id, reason, at)
		SELECT 'seed', 'reservation_cancelled', 'reservation', r.id::text, 'data uji', r.created_at
		FROM reservations r WHERE r.code LIKE 'TK-H-%' AND r.status = 'cancelled' LIMIT 5000`); err != nil {
		return fmt.Errorf("seed audit: %w", err)
	}

	if _, err := pool.Exec(ctx, `
		WITH sess AS (
			SELECT id, row_number() OVER (ORDER BY created_at) AS rn, count(*) OVER () AS total
			FROM guest_sessions
		), base AS (
			SELECT g,
			       date_trunc('day', now()) + ((g % 30) + 21) * interval '1 day'
			         + interval '18 hours' AS start_at
			FROM generate_series(1, 30) g
		)
		INSERT INTO reservations (
			code, session_id, resource_id, customer_name, customer_email, customer_phone,
			start_at, end_at, room_preference, table_layout, purpose, guest_count,
			status, total, currency, package_snapshot, payment_deadline, created_at, confirmed_at)
		SELECT 'TK-F-' || lpad(b.g::text, 4, '0'), s.id, $1::uuid, 'Future ' || b.g,
		       'future' || b.g || '@example.com', '+6281234567890',
		       b.start_at, b.start_at + interval '2 hours', 'indoor', 'Boardroom', 'Rapat', 6,
		       'confirmed', 500000, 'IDR', $2::jsonb, b.start_at - interval '1 day',
		       now() - interval '1 hour', now() - interval '1 hour'
		FROM base b JOIN sess s ON s.rn = (b.g % s.total) + 1`, resourceID, snapshot); err != nil {
		return fmt.Errorf("seed booking masa depan: %w", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO resource_claims (resource_id, start_at, end_at, reservation_id)
		SELECT r.resource_id, r.start_at, r.end_at, r.id
		FROM reservations r WHERE r.code LIKE 'TK-F-%'`); err != nil {
		return fmt.Errorf("seed klaim masa depan: %w", err)
	}

	for i := 0; i < 10; i++ {
		startAt := time.Now().Add(time.Duration(40+i) * 24 * time.Hour)
		if _, err := pool.Exec(ctx, `
			INSERT INTO staff_blocks (resource_id, start_at, end_at, reason, created_by)
			VALUES ($1::uuid, $2, $3, 'loadtest', 'loadtest')`,
			resourceID, startAt, startAt.Add(2*time.Hour)); err != nil {
			return fmt.Errorf("seed blokir: %w", err)
		}
	}

	fmt.Printf("seed selesai: %d reservasi historis (%.1fs)\n", count, time.Since(start).Seconds())
	return nil
}
