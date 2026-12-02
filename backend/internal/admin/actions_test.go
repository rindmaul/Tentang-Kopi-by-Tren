package admin_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/admin"
)

// seedReservation membuat resource, sesi tamu, reservasi, dan payment attempt
// minimal untuk menguji aksi staf.
func seedReservation(t *testing.T, pool *pgxpool.Pool, status, payStatus string, withClaim bool) (resID, attemptID, resourceID string) {
	t.Helper()
	ctx := context.Background()
	token := []byte("token-token-token-token-token-123")
	var sessionID string
	if err := pool.QueryRow(ctx,
		"INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at) VALUES ($1, $1, now() + interval '1 day') RETURNING id::text",
		token).Scan(&sessionID); err != nil {
		t.Fatalf("sesi: %v", err)
	}
	if err := pool.QueryRow(ctx, "INSERT INTO resources (name) VALUES ('room') RETURNING id::text").Scan(&resourceID); err != nil {
		t.Fatalf("resource: %v", err)
	}

	start := time.Date(2026, 12, 1, 3, 0, 0, 0, time.UTC)
	end := start.Add(2 * time.Hour)
	err := pool.QueryRow(ctx, `
		INSERT INTO reservations
			(code, session_id, resource_id, customer_name, customer_email, customer_phone,
			 start_at, end_at, room_preference, table_layout, purpose, guest_count,
			 status, total, package_snapshot, payment_deadline)
		VALUES ('TK-1201-AAA', $1::uuid, $2::uuid, 'Rani', 'rani@example.com', '+6281234567890',
		 $3, $4, 'indoor', 'Boardroom', 'Rapat', 5,
		 $5, 500000, '{"id":"meeting-room-2-jam","price":500000,"currency":"IDR","durationMinutes":120,"maxGuests":25,"includedDrinks":5,"includedPlatters":3}'::jsonb,
		 now() + interval '15 minutes')
		RETURNING id::text`, sessionID, resourceID, start, end, status).Scan(&resID)
	if err != nil {
		t.Fatalf("reservasi: %v", err)
	}
	if err := pool.QueryRow(ctx, `
		INSERT INTO payment_attempts (reservation_id, merchant_reference, amount, status, expires_at)
		VALUES ($1::uuid, 'PAY-TK-1201-AAA', 500000, $2, now() + interval '15 minutes')
		RETURNING id::text`, resID, payStatus).Scan(&attemptID); err != nil {
		t.Fatalf("attempt: %v", err)
	}
	if withClaim {
		if _, err := pool.Exec(ctx, `
			INSERT INTO resource_claims (resource_id, start_at, end_at, reservation_id)
			VALUES ($1::uuid, $2, $3, $4::uuid)`, resourceID, start, end, resID); err != nil {
			t.Fatalf("klaim: %v", err)
		}
	}
	return resID, attemptID, resourceID
}

func countRows(t *testing.T, pool *pgxpool.Pool, query string, args ...any) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&n); err != nil {
		t.Fatalf("query %q: %v", query, err)
	}
	return n
}

func TestCancelMembutuhkanVersiDanAlasan(t *testing.T) {
	pool := newPool(t)
	svc := admin.New(pool)
	resID, _, _ := seedReservation(t, pool, "awaiting_payment", "pending", true)

	if err := svc.CancelReservation(context.Background(), "staf@uji.id", resID, "salah", 99); !errors.Is(err, admin.ErrStaleVersion) {
		t.Fatalf("versi lama harus ditolak, dapat %v", err)
	}
	if err := svc.CancelReservation(context.Background(), "staf@uji.id", resID, "", 1); !errors.Is(err, admin.ErrBadInput) {
		t.Fatalf("alasan kosong harus ditolak, dapat %v", err)
	}

	if err := svc.CancelReservation(context.Background(), "staf@uji.id", resID, "tamu membatalkan", 1); err != nil {
		t.Fatalf("cancel: %v", err)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM reservations WHERE id = $1::uuid AND status = 'cancelled'", resID); got != 1 {
		t.Fatalf("reservasi tidak dibatalkan: %d", got)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM resource_claims WHERE reservation_id = $1::uuid AND active", resID); got != 0 {
		t.Fatalf("klaim harus dilepas, masih %d", got)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM audit_log WHERE entity_id = $1 AND action = 'reservation_cancelled'", resID); got != 1 {
		t.Fatalf("audit cancel: %d", got)
	}
}

func TestCancelReservasiBerbayarMenandaiRefund(t *testing.T) {
	pool := newPool(t)
	svc := admin.New(pool)
	resID, _, _ := seedReservation(t, pool, "confirmed", "paid", true)

	if err := svc.CancelReservation(context.Background(), "staf@uji.id", resID, "pelanggan minta refund", 1); err != nil {
		t.Fatalf("cancel: %v", err)
	}
	if got := countRows(t, pool, `
		SELECT count(*) FROM notifications
		WHERE reservation_id = $1::uuid AND event = 'refund_due'`, resID); got != 1 {
		t.Fatalf("tugas refund harus dibuat, dapat %d", got)
	}
}

func TestConfirmReviewedButuhBuktiDanSlot(t *testing.T) {
	pool := newPool(t)
	svc := admin.New(pool)
	resID, attemptID, _ := seedReservation(t, pool, "payment_review", "pending", false)

	if err := svc.ConfirmReviewed(context.Background(), "staf@uji.id", resID, "cek manual", 1); !errors.Is(err, admin.ErrNotVerified) {
		t.Fatalf("tanpa bukti harus ErrNotVerified, dapat %v", err)
	}

	if _, err := pool.Exec(context.Background(), `
		INSERT INTO payment_events (payment_attempt_id, source, status, amount)
		VALUES ($1::uuid, 'webhook', 'paid', 500000)`, attemptID); err != nil {
		t.Fatalf("event: %v", err)
	}
	if err := svc.ConfirmReviewed(context.Background(), "staf@uji.id", resID, "bukti cocok", 1); err != nil {
		t.Fatalf("confirm: %v", err)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM reservations WHERE id = $1::uuid AND status = 'confirmed'", resID); got != 1 {
		t.Fatal("reservasi harus confirmed")
	}
	if got := countRows(t, pool, "SELECT count(*) FROM resource_claims WHERE reservation_id = $1::uuid AND active", resID); got != 1 {
		t.Fatal("klaim harus didapat ulang")
	}
	if got := countRows(t, pool, "SELECT count(*) FROM notifications WHERE reservation_id = $1::uuid", resID); got != 2 {
		t.Fatalf("notifikasi konfirmasi: %d", got)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM jobs WHERE kind = 'email_send'"); got != 2 {
		t.Fatalf("job email konfirmasi: %d", got)
	}
	if err := svc.ConfirmReviewed(context.Background(), "staf@uji.id", resID, "lagi", 2); !errors.Is(err, admin.ErrInvalidState) {
		t.Fatalf("status non-review harus ditolak, dapat %v", err)
	}
}

func TestBlokirBentrokDanHapus(t *testing.T) {
	pool := newPool(t)
	svc := admin.New(pool)
	_, _, _ = seedReservation(t, pool, "awaiting_payment", "pending", true)

	start := time.Date(2026, 12, 1, 4, 0, 0, 0, time.UTC)
	end := start.Add(2 * time.Hour)
	if _, err := svc.CreateBlock(context.Background(), "staf@uji.id", start, end, "maintenance"); !errors.Is(err, admin.ErrSlotConflict) {
		t.Fatalf("blokir tumpang tindih harus konflik, dapat %v", err)
	}

	okStart := time.Date(2026, 12, 1, 6, 0, 0, 0, time.UTC)
	block, err := svc.CreateBlock(context.Background(), "staf@uji.id", okStart, okStart.Add(2*time.Hour), "maintenance")
	if err != nil {
		t.Fatalf("blokir bersambung: %v", err)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM resource_claims WHERE staff_block_id = $1::uuid AND active", block.ID); got != 1 {
		t.Fatal("klaim blokir harus aktif")
	}
	if err := svc.DeleteBlock(context.Background(), "staf@uji.id", block.ID); err != nil {
		t.Fatalf("hapus blokir: %v", err)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM resource_claims WHERE staff_block_id = $1::uuid AND active", block.ID); got != 0 {
		t.Fatal("klaim harus dilepas setelah blokir dihapus")
	}
}

func TestRefundValidasi(t *testing.T) {
	pool := newPool(t)
	svc := admin.New(pool)
	_, attemptID, _ := seedReservation(t, pool, "confirmed", "paid", true)

	if _, err := svc.RecordRefund(context.Background(), "staf@uji.id", attemptID, 600000, "REF-1", "refund penuh"); !errors.Is(err, admin.ErrRefundTooLarge) {
		t.Fatalf("refund melebihi pembayaran harus ditolak, dapat %v", err)
	}
	if _, err := svc.RecordRefund(context.Background(), "staf@uji.id", attemptID, 200000, "", "tanpa referensi"); !errors.Is(err, admin.ErrBadInput) {
		t.Fatalf("referensi kosong harus ditolak, dapat %v", err)
	}
	id, err := svc.RecordRefund(context.Background(), "staf@uji.id", attemptID, 200000, "REF-1", "refund sebagian")
	if err != nil || id == "" {
		t.Fatalf("refund valid: %v", err)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM audit_log WHERE action = 'refund_recorded'"); got != 1 {
		t.Fatalf("audit refund: %d", got)
	}
	if _, err := svc.RecordRefund(context.Background(), "staf@uji.id", attemptID, 300001, "REF-2", "sisa"); !errors.Is(err, admin.ErrRefundTooLarge) {
		t.Fatalf("akumulasi refund harus dibatasi, dapat %v", err)
	}
}

func TestRetryNotificationMengantreJob(t *testing.T) {
	pool := newPool(t)
	svc := admin.New(pool)
	resID, _, _ := seedReservation(t, pool, "confirmed", "paid", true)

	var notifID string
	if err := pool.QueryRow(context.Background(), `
		INSERT INTO notifications (reservation_id, recipient_kind, event, template_version, status, attempts, last_error)
		VALUES ($1::uuid, 'customer', 'reservation_confirmed', 'v1', 'failed', 2, 'smtp down')
		RETURNING id::text`, resID).Scan(&notifID); err != nil {
		t.Fatalf("notifikasi: %v", err)
	}
	if err := svc.RetryNotification(context.Background(), "staf@uji.id", notifID); err != nil {
		t.Fatalf("retry: %v", err)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM notifications WHERE id = $1::uuid AND status = 'queued'", notifID); got != 1 {
		t.Fatal("notifikasi harus kembali queued")
	}
	if got := countRows(t, pool, "SELECT count(*) FROM jobs WHERE kind = 'email_send'"); got != 1 {
		t.Fatalf("job email: %d", got)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM audit_log WHERE action = 'notification_retried'"); got != 1 {
		t.Fatalf("audit retry: %d", got)
	}
	// Kirim ulang manual menaikkan delivery_intent supaya memakai
	// idempotency key baru, dan job memakai intent tersebut.
	var intent int
	if err := pool.QueryRow(context.Background(),
		"SELECT delivery_intent FROM notifications WHERE id = $1::uuid", notifID).Scan(&intent); err != nil {
		t.Fatalf("baca intent: %v", err)
	}
	if intent != 2 {
		t.Fatalf("delivery_intent harus 2, dapat %d", intent)
	}
	if got := countRows(t, pool, "SELECT count(*) FROM jobs WHERE dedupe_key LIKE $1", "%:"+notifID+":2"); got != 1 {
		t.Fatalf("job harus memakai intent baru, dapat %d", got)
	}
}

func TestDaftarReservasiFilterDanCursor(t *testing.T) {
	pool := newPool(t)
	svc := admin.New(pool)
	_, _, _ = seedReservation(t, pool, "awaiting_payment", "pending", true)

	items, next, err := svc.ListReservations(context.Background(), admin.ListFilter{Limit: 10})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(items) != 1 || items[0].PaymentStatus != "pending" || items[0].CustomerEmail != "rani@example.com" {
		t.Fatalf("item tidak sesuai: %+v", items)
	}
	if next != "" {
		t.Fatalf("tanpa item tambahan cursor harus kosong: %s", next)
	}

	items, _, err = svc.ListReservations(context.Background(), admin.ListFilter{Status: "confirmed"})
	if err != nil {
		t.Fatalf("filter: %v", err)
	}
	if len(items) != 0 {
		t.Fatalf("filter status harus menyaring, dapat %d", len(items))
	}
}
