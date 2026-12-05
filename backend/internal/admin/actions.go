package admin

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/tentang-kopi/backend/internal/reservation"
)

// Error aksi staf.
var (
	ErrNotFound       = errors.New("data tidak ditemukan")
	ErrStaleVersion   = errors.New("data sudah berubah, muat ulang")
	ErrInvalidState   = errors.New("status data tidak mengizinkan aksi ini")
	ErrNotVerified    = errors.New("pembayaran belum terverifikasi")
	ErrSlotConflict   = errors.New("slot bertabrakan dengan reservasi atau blokir lain")
	ErrRefundTooLarge = errors.New("nominal refund melebihi pembayaran")
	ErrBadInput       = errors.New("input tidak valid")
)

// Summary adalah satu baris daftar reservasi staf.
type Summary struct {
	ID            string
	Code          string
	Status        string
	StartAt       time.Time
	EndAt         time.Time
	Total         int64
	Currency      string
	PaymentStatus string
	CustomerName  string
	CustomerEmail string
}

// ListFilter adalah filter daftar reservasi.
type ListFilter struct {
	Date   string
	Status string
	Cursor string
	Limit  int
}

// ListReservations membaca satu halaman daftar reservasi (cursor pagination).
func (s *Service) ListReservations(ctx context.Context, f ListFilter) ([]Summary, string, error) {
	if f.Limit <= 0 || f.Limit > 100 {
		f.Limit = 25
	}
	var (
		cursorTime *time.Time
		cursorID   *string
		from, to   *time.Time
	)
	if f.Date != "" {
		loc, err := time.LoadLocation("Asia/Jakarta")
		if err != nil {
			return nil, "", ErrBadInput
		}
		day, err := time.ParseInLocation("2006-01-02", f.Date, loc)
		if err != nil {
			return nil, "", ErrBadInput
		}
		next := day.AddDate(0, 0, 1)
		from, to = &day, &next
	}
	if f.Cursor != "" {
		raw, err := base64.RawURLEncoding.DecodeString(f.Cursor)
		if err != nil {
			return nil, "", ErrBadInput
		}
		parts := strings.SplitN(string(raw), "|", 2)
		if len(parts) != 2 {
			return nil, "", ErrBadInput
		}
		t, err := time.Parse(time.RFC3339Nano, parts[0])
		if err != nil {
			return nil, "", ErrBadInput
		}
		cursorTime, cursorID = &t, &parts[1]
	}

	rows, err := s.Pool.Query(ctx, `
		SELECT r.id::text, r.code, r.status, r.start_at, r.end_at, r.total, r.currency,
		       COALESCE(p.status, ''), r.customer_name, r.customer_email, r.created_at
		FROM reservations r
		LEFT JOIN payment_attempts p ON p.reservation_id = r.id
		WHERE ($1::timestamptz IS NULL OR (r.start_at >= $1 AND r.start_at < $2))
		  AND ($3::text IS NULL OR r.status = $3)
		  AND ($4::timestamptz IS NULL OR (r.created_at, r.id) < ($4, $5::uuid))
		ORDER BY r.created_at DESC, r.id DESC
		LIMIT $6`, from, to, nullIfEmpty(f.Status), cursorTime, cursorID, f.Limit+1)
	if err != nil {
		return nil, "", fmt.Errorf("daftar reservasi: %w", err)
	}
	defer rows.Close()

	type row struct {
		Summary
		createdAt time.Time
	}
	items := make([]row, 0, f.Limit+1)
	for rows.Next() {
		var it row
		if err := rows.Scan(&it.ID, &it.Code, &it.Status, &it.StartAt, &it.EndAt,
			&it.Total, &it.Currency, &it.PaymentStatus, &it.CustomerName,
			&it.CustomerEmail, &it.createdAt); err != nil {
			return nil, "", fmt.Errorf("scan reservasi: %w", err)
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, "", err
	}

	next := ""
	if len(items) > f.Limit {
		last := items[f.Limit-1]
		raw := last.createdAt.Format(time.RFC3339Nano) + "|" + last.ID
		next = base64.RawURLEncoding.EncodeToString([]byte(raw))
		items = items[:f.Limit]
	}
	out := make([]Summary, 0, len(items))
	for _, it := range items {
		out = append(out, it.Summary)
	}
	return out, next, nil
}

// Event adalah satu observasi pembayaran.
type Event struct {
	ID                string
	Source            string
	Status            string
	Amount            int64
	ProviderReference string
	ObservedAt        time.Time
}

// AuditEntry adalah satu jejak audit.
type AuditEntry struct {
	Actor  string
	Action string
	Reason string
	At     time.Time
	After  json.RawMessage
}

// Detail adalah reservasi lengkap untuk staf.
type Detail struct {
	Reservation   reservation.Reservation
	PaymentEvents []Event
	Audit         []AuditEntry
}

// GetReservationDetail membaca reservasi beserta bukti pembayaran dan audit.
func (s *Service) GetReservationDetail(ctx context.Context, id string) (Detail, error) {
	store := reservation.NewPostgresStore(s.Pool)
	res, err := store.GetReservationByID(ctx, id, s.now())
	if errors.Is(err, reservation.ErrNotFound) {
		return Detail{}, ErrNotFound
	}
	if err != nil {
		return Detail{}, err
	}

	var d Detail
	d.Reservation = res
	rows, err := s.Pool.Query(ctx, `
		SELECT e.id::text, e.source, e.status, e.amount,
		       COALESCE(e.provider_reference, ''), e.observed_at
		FROM payment_events e
		JOIN payment_attempts a ON a.id = e.payment_attempt_id
		WHERE a.reservation_id = $1::uuid
		ORDER BY e.observed_at DESC`, id)
	if err != nil {
		return Detail{}, fmt.Errorf("baca payment event: %w", err)
	}
	for rows.Next() {
		var e Event
		if err := rows.Scan(&e.ID, &e.Source, &e.Status, &e.Amount, &e.ProviderReference, &e.ObservedAt); err != nil {
			rows.Close()
			return Detail{}, err
		}
		d.PaymentEvents = append(d.PaymentEvents, e)
	}
	rows.Close()

	auditRows, err := s.Pool.Query(ctx, `
		SELECT actor, action, COALESCE(reason, ''), at, COALESCE(after, '{}'::jsonb)
		FROM audit_log
		WHERE entity_type = 'reservation' AND entity_id = $1
		ORDER BY at DESC LIMIT 50`, id)
	if err != nil {
		return Detail{}, fmt.Errorf("baca audit: %w", err)
	}
	defer auditRows.Close()
	for auditRows.Next() {
		var a AuditEntry
		if err := auditRows.Scan(&a.Actor, &a.Action, &a.Reason, &a.At, &a.After); err != nil {
			return Detail{}, err
		}
		d.Audit = append(d.Audit, a)
	}
	return d, auditRows.Err()
}

// CancelReservation membatalkan reservasi dengan alasan wajib.
func (s *Service) CancelReservation(ctx context.Context, actor, id, reason string, version int) error {
	if strings.TrimSpace(reason) == "" || len(reason) > 500 {
		return ErrBadInput
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		status        string
		current       int
		paymentStatus string
	)
	err = tx.QueryRow(ctx, `
		SELECT r.status, r.version, COALESCE(p.status, '')
		FROM reservations r
		LEFT JOIN payment_attempts p ON p.reservation_id = r.id
		WHERE r.id = $1::uuid
		FOR UPDATE OF r`, id).Scan(&status, &current, &paymentStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if current != version {
		return ErrStaleVersion
	}
	if status == "cancelled" {
		return ErrInvalidState
	}

	if _, err := tx.Exec(ctx, `
		UPDATE reservations
		SET status = 'cancelled', cancel_reason = $2, cancelled_at = now(),
		    version = version + 1, updated_at = now()
		WHERE id = $1::uuid`, id, reason); err != nil {
		return fmt.Errorf("batalkan reservasi: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE resource_claims SET active = false, released_at = now()
		WHERE reservation_id = $1::uuid AND active`, id); err != nil {
		return fmt.Errorf("lepas klaim: %w", err)
	}
	if paymentStatus == "paid" {
		var refundNotifID string
		err := tx.QueryRow(ctx, `
			INSERT INTO notifications (reservation_id, recipient_kind, event, template_version, status)
			VALUES ($1::uuid, 'staff', 'refund_due', 'v1', 'queued')
			ON CONFLICT (reservation_id, recipient_kind, event) DO NOTHING
			RETURNING id::text`, id).Scan(&refundNotifID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("antre tugas refund: %w", err)
		}
		if err == nil {
			if err := queueEmailJob(ctx, tx, refundNotifID); err != nil {
				return err
			}
		}
	}
	return s.auditAndCommit(ctx, tx, actor, "reservation_cancelled", id, reason,
		map[string]any{"status": status, "version": current}, map[string]any{"status": "cancelled"})
}

// ConfirmReviewed mengonfirmasi reservasi telaah bila bukti sukses terverifikasi
// dan slot bisa diperoleh kembali.
func (s *Service) ConfirmReviewed(ctx context.Context, actor, id, reason string, version int) error {
	if strings.TrimSpace(reason) == "" || len(reason) > 500 {
		return ErrBadInput
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		status     string
		current    int
		resourceID string
		startAt    time.Time
		endAt      time.Time
		attemptID  string
		verified   bool
	)
	err = tx.QueryRow(ctx, `
		SELECT r.status, r.version, r.resource_id::text, r.start_at, r.end_at, a.id::text
		FROM reservations r
		JOIN payment_attempts a ON a.reservation_id = r.id
		WHERE r.id = $1::uuid
		FOR UPDATE OF r, a`, id).
		Scan(&status, &current, &resourceID, &startAt, &endAt, &attemptID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if current != version {
		return ErrStaleVersion
	}
	if status != "payment_review" {
		return ErrInvalidState
	}
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM payment_events
			WHERE payment_attempt_id = $1::uuid AND status = 'paid'
		)`, attemptID).Scan(&verified); err != nil {
		return err
	}
	if !verified {
		return ErrNotVerified
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO resource_claims (resource_id, start_at, end_at, reservation_id)
		VALUES ($1::uuid, $2, $3, $4::uuid)`, resourceID, startAt, endAt, id); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && (pgErr.Code == "23P01" || pgErr.Code == "55P03") {
			return ErrSlotConflict
		}
		return fmt.Errorf("ambil klaim: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE payment_attempts SET status = 'paid', paid_at = COALESCE(paid_at, now()), updated_at = now()
		WHERE id = $1::uuid`, attemptID); err != nil {
		return fmt.Errorf("tandai paid: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE reservations SET status = 'confirmed', confirmed_at = now(),
		    version = version + 1, updated_at = now()
		WHERE id = $1::uuid`, id); err != nil {
		return fmt.Errorf("konfirmasi reservasi: %w", err)
	}
	for _, recipient := range []string{"customer", "staff"} {
		var notifID string
		err := tx.QueryRow(ctx, `
			INSERT INTO notifications (reservation_id, recipient_kind, event, template_version, status)
			VALUES ($1::uuid, $2, 'reservation_confirmed', 'v1', 'queued')
			ON CONFLICT (reservation_id, recipient_kind, event) DO NOTHING
			RETURNING id::text`, id, recipient).Scan(&notifID)
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return fmt.Errorf("antre notifikasi: %w", err)
		}
		if err := queueEmailJob(ctx, tx, notifID); err != nil {
			return err
		}
	}
	return s.auditAndCommit(ctx, tx, actor, "reservation_confirmed_by_staff", id, reason,
		map[string]any{"status": status, "version": current}, map[string]any{"status": "confirmed"})
}

// RequestReconcile mengantrekan rekonsiliasi untuk satu reservasi.
func (s *Service) RequestReconcile(ctx context.Context, reservationID string) error {
	var attemptID string
	err := s.Pool.QueryRow(ctx,
		"SELECT id::text FROM payment_attempts WHERE reservation_id = $1::uuid", reservationID).Scan(&attemptID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	bucket := s.now().Unix() / 10
	_, err = s.Pool.Exec(ctx, `
		INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
		VALUES ('payment_reconcile', $1::uuid, $2, now())
		ON CONFLICT (dedupe_key) DO NOTHING`,
		attemptID, fmt.Sprintf("reconcile:%s:staff:%d", attemptID, bucket))
	return err
}

// Block adalah blokir jadwal staf.
type Block struct {
	ID        string
	StartAt   time.Time
	EndAt     time.Time
	Reason    string
	CreatedAt time.Time
}

// ListBlocks membaca blokir pada rentang tanggal (opsional).
func (s *Service) ListBlocks(ctx context.Context, from, to string) ([]Block, error) {
	rows, err := s.Pool.Query(ctx, `
		SELECT id::text, start_at, end_at, reason, created_at
		FROM staff_blocks
		WHERE ($1::text IS NULL OR (start_at AT TIME ZONE 'Asia/Jakarta')::date >= $1::date)
		  AND ($2::text IS NULL OR (start_at AT TIME ZONE 'Asia/Jakarta')::date <= $2::date)
		ORDER BY start_at`, nullIfEmpty(from), nullIfEmpty(to))
	if err != nil {
		return nil, fmt.Errorf("daftar blokir: %w", err)
	}
	defer rows.Close()
	out := make([]Block, 0, 8)
	for rows.Next() {
		var b Block
		if err := rows.Scan(&b.ID, &b.StartAt, &b.EndAt, &b.Reason, &b.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

// CreateBlock membuat blokir beserta klaim resource-nya.
func (s *Service) CreateBlock(ctx context.Context, actor string, startAt, endAt time.Time, reason string) (Block, error) {
	if !endAt.After(startAt) || strings.TrimSpace(reason) == "" {
		return Block{}, ErrBadInput
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return Block{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		blockID    string
		resourceID string
	)
	if err := tx.QueryRow(ctx, "SELECT id::text FROM resources WHERE active LIMIT 1").Scan(&resourceID); err != nil {
		return Block{}, fmt.Errorf("resource aktif: %w", err)
	}
	if err := tx.QueryRow(ctx, `
		INSERT INTO staff_blocks (resource_id, start_at, end_at, reason, created_by)
		VALUES ($1::uuid, $2, $3, $4, $5)
		RETURNING id::text`, resourceID, startAt, endAt, reason, actor).Scan(&blockID); err != nil {
		return Block{}, fmt.Errorf("simpan blokir: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO resource_claims (resource_id, start_at, end_at, staff_block_id)
		VALUES ($1::uuid, $2, $3, $4::uuid)`, resourceID, startAt, endAt, blockID); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && (pgErr.Code == "23P01" || pgErr.Code == "55P03") {
			return Block{}, ErrSlotConflict
		}
		return Block{}, fmt.Errorf("klaim blokir: %w", err)
	}
	if err := s.auditAndCommit(ctx, tx, actor, "block_created", blockID, reason,
		nil, map[string]any{"startAt": startAt, "endAt": endAt}); err != nil {
		return Block{}, err
	}
	return Block{ID: blockID, StartAt: startAt, EndAt: endAt, Reason: reason, CreatedAt: s.now()}, nil
}

// DeleteBlock menghapus blokir dan melepas klaimnya.
func (s *Service) DeleteBlock(ctx context.Context, actor, id string) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var reason string
	err = tx.QueryRow(ctx, "SELECT reason FROM staff_blocks WHERE id = $1::uuid FOR UPDATE", id).Scan(&reason)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE resource_claims SET active = false, released_at = now()
		WHERE staff_block_id = $1::uuid AND active`, id); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "DELETE FROM staff_blocks WHERE id = $1::uuid", id); err != nil {
		return err
	}
	return s.auditAndCommit(ctx, tx, actor, "block_deleted", id, reason, nil, nil)
}

// Review adalah satu kasus telaah pembayaran.
type Review struct {
	ID              string
	ReservationID   string
	ReservationCode string
	Amount          int64
	Reason          string
	Status          string
	CreatedAt       time.Time
}

// ListReviews membaca antrean pembayaran yang perlu ditinjau.
func (s *Service) ListReviews(ctx context.Context, limit int) ([]Review, error) {
	if limit <= 0 || limit > 100 {
		limit = 25
	}
	rows, err := s.Pool.Query(ctx, `
		SELECT a.id::text, r.id::text, r.code, r.total,
		       COALESCE((
		         SELECT al.reason FROM audit_log al
		         WHERE al.entity_type = 'reservation' AND al.entity_id = r.id::text
		           AND al.action = 'payment_review_opened'
		         ORDER BY al.at DESC LIMIT 1
		       ), 'perlu telaah'),
		       'open', r.updated_at
		FROM reservations r
		JOIN payment_attempts a ON a.reservation_id = r.id
		WHERE r.status = 'payment_review'
		ORDER BY r.updated_at DESC
		LIMIT $1`, limit)
	if err != nil {
		return nil, fmt.Errorf("daftar telaah: %w", err)
	}
	defer rows.Close()
	out := make([]Review, 0, limit)
	for rows.Next() {
		var rv Review
		if err := rows.Scan(&rv.ID, &rv.ReservationID, &rv.ReservationCode, &rv.Amount,
			&rv.Reason, &rv.Status, &rv.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, rv)
	}
	return out, rows.Err()
}

// EmailFailure adalah satu notifikasi yang gagal terkirim.
type EmailFailure struct {
	ID              string
	ReservationID   string
	RecipientKind   string
	TemplateVersion string
	Attempts        int
	LastError       string
	Status          string
}

// ListEmailFailures membaca antrean email gagal.
func (s *Service) ListEmailFailures(ctx context.Context, limit int) ([]EmailFailure, error) {
	if limit <= 0 || limit > 100 {
		limit = 25
	}
	rows, err := s.Pool.Query(ctx, `
		SELECT id::text, reservation_id::text, recipient_kind, template_version,
		       attempts, COALESCE(last_error, ''), status
		FROM notifications
		WHERE status = 'failed'
		ORDER BY updated_at DESC
		LIMIT $1`, limit)
	if err != nil {
		return nil, fmt.Errorf("daftar email gagal: %w", err)
	}
	defer rows.Close()
	out := make([]EmailFailure, 0, limit)
	for rows.Next() {
		var f EmailFailure
		if err := rows.Scan(&f.ID, &f.ReservationID, &f.RecipientKind, &f.TemplateVersion,
			&f.Attempts, &f.LastError, &f.Status); err != nil {
			return nil, err
		}
		out = append(out, f)
	}
	return out, rows.Err()
}

// RetryNotification menjadwalkan ulang satu notifikasi yang gagal.
func (s *Service) RetryNotification(ctx context.Context, actor, id string) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var intent int
	err = tx.QueryRow(ctx, `
		UPDATE notifications
		SET status = 'queued', delivery_intent = delivery_intent + 1,
		    attempts = 0, last_error = NULL, updated_at = now()
		WHERE id = $1::uuid
		RETURNING delivery_intent`, id).Scan(&intent)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
		VALUES ('email_send', $1::uuid, $2, now())
		ON CONFLICT (dedupe_key) DO NOTHING`,
		id, fmt.Sprintf("email:%s:%d", id, intent)); err != nil {
		return err
	}
	return s.auditAndCommit(ctx, tx, actor, "notification_retried", id, "kirim ulang manual", nil, nil)
}

// RecordRefund mencatat refund manual (bukan bukti transfer bank).
func (s *Service) RecordRefund(ctx context.Context, actor, paymentID string, amount int64, externalRef, reason string) (string, error) {
	if amount <= 0 || strings.TrimSpace(externalRef) == "" || strings.TrimSpace(reason) == "" {
		return "", ErrBadInput
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		paidAmount int64
		status     string
		resID      string
	)
	err = tx.QueryRow(ctx, `
		SELECT a.amount, a.status, a.reservation_id::text
		FROM payment_attempts a WHERE a.id = $1::uuid
		FOR UPDATE`, paymentID).Scan(&paidAmount, &status, &resID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", err
	}
	if status != "paid" {
		return "", ErrInvalidState
	}
	var refunded int64
	if err := tx.QueryRow(ctx,
		"SELECT COALESCE(SUM(amount), 0) FROM manual_refunds WHERE payment_attempt_id = $1::uuid",
		paymentID).Scan(&refunded); err != nil {
		return "", err
	}
	if refunded+amount > paidAmount {
		return "", ErrRefundTooLarge
	}

	var refundID string
	if err := tx.QueryRow(ctx, `
		INSERT INTO manual_refunds (payment_attempt_id, amount, external_reference, actor, reason)
		VALUES ($1::uuid, $2, $3, $4, $5)
		RETURNING id::text`, paymentID, amount, externalRef, actor, reason).Scan(&refundID); err != nil {
		return "", fmt.Errorf("simpan refund: %w", err)
	}
	if err := s.auditAndCommit(ctx, tx, actor, "refund_recorded", resID, reason,
		nil, map[string]any{"refundId": refundID, "amount": amount, "reference": externalRef}); err != nil {
		return "", err
	}
	return refundID, nil
}

// auditAndCommit menulis audit lalu commit, supaya setiap aksi staf tercatat
// dalam transaksi yang sama.
func (s *Service) auditAndCommit(ctx context.Context, tx pgx.Tx, actor, action, entityID, reason string, before, after any) error {
	var beforeJSON, afterJSON []byte
	var err error
	if before != nil {
		if beforeJSON, err = json.Marshal(before); err != nil {
			return err
		}
	}
	if after != nil {
		if afterJSON, err = json.Marshal(after); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_log (actor, action, entity_type, entity_id, before, after, reason)
		VALUES ($1, $2, 'reservation', $3, $4, $5, NULLIF($6, ''))`,
		actor, action, entityID, beforeJSON, afterJSON, reason); err != nil {
		return fmt.Errorf("tulis audit: %w", err)
	}
	return tx.Commit(ctx)
}

func nullIfEmpty(v string) *string {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	return &v
}

// queueEmailJob mengantrekan pengiriman email untuk satu notifikasi.
func queueEmailJob(ctx context.Context, tx pgx.Tx, notificationID string) error {
	if _, err := tx.Exec(ctx, `
		INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
		VALUES ('email_send', $1::uuid, $2, now())
		ON CONFLICT (dedupe_key) DO NOTHING`,
		notificationID, "email:"+notificationID+":1"); err != nil {
		return fmt.Errorf("antre job email: %w", err)
	}
	return nil
}
