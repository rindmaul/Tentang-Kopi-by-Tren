package payment

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/tentang-kopi/backend/internal/qris"
)

// evidence adalah satu observasi keuangan yang sudah dinormalisasi.
type evidence struct {
	Source      string // webhook | query
	Invoice     string
	Amount      int64
	Success     bool
	Failure     bool
	StatusText  string
	PaidAt      *time.Time
	ProviderRef string
	Payload     []byte
}

// ErrInvoiceTidakDikenal menandai notifikasi sah untuk invoice yang tidak ada.
var ErrInvoiceTidakDikenal = errors.New("invoice tidak dikenal")

// ProcessWebhook menerapkan satu baris inbox ke state pembayaran.
func (s *Service) ProcessWebhook(ctx context.Context, inboxID string) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("mulai transaksi inbox: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		status    string
		payload   []byte
		requestID string
	)
	err = tx.QueryRow(ctx, `
		SELECT status, payload, request_id FROM webhook_inbox WHERE id = $1::uuid FOR UPDATE`,
		inboxID).Scan(&status, &payload, &requestID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("baca inbox: %w", err)
	}
	if status != "received" {
		return nil
	}

	ev, err := parseNotificationEvidence(payload)
	if err != nil {
		return s.quarantine(ctx, tx, inboxID, err)
	}
	if err := s.applyEvidence(ctx, tx, ev, requestID); err != nil {
		if errors.Is(err, ErrInvoiceTidakDikenal) {
			return s.quarantine(ctx, tx, inboxID, err)
		}
		return err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE webhook_inbox SET status = 'processed', processed_at = now()
		WHERE id = $1::uuid`, inboxID); err != nil {
		return fmt.Errorf("tandai inbox processed: %w", err)
	}
	return tx.Commit(ctx)
}

func (s *Service) quarantine(ctx context.Context, tx pgx.Tx, inboxID string, cause error) error {
	if _, err := tx.Exec(ctx, `
		UPDATE webhook_inbox SET status = 'quarantined', error = $2
		WHERE id = $1::uuid`, inboxID, truncateErr(cause)); err != nil {
		return fmt.Errorf("karantina inbox: %w", err)
	}
	return tx.Commit(ctx)
}

// applyEvidence adalah satu-satunya tempat status finansial berubah.
//
// Dipanggil dengan reservation dan payment attempt sudah dikunci FOR UPDATE.
func (s *Service) applyEvidence(ctx context.Context, tx pgx.Tx, ev evidence, requestID string) error {
	var (
		attemptID     string
		reservationID string
		attemptAmount int64
		attemptStatus string
		resStatus     string
		deadline      time.Time
		version       int
	)
	err := tx.QueryRow(ctx, `
		SELECT a.id::text, a.reservation_id::text, a.amount, a.status,
		       r.status, r.payment_deadline, r.version
		FROM payment_attempts a
		JOIN reservations r ON r.id = a.reservation_id
		WHERE a.merchant_reference = $1
		FOR UPDATE OF a, r`, ev.Invoice).
		Scan(&attemptID, &reservationID, &attemptAmount, &attemptStatus, &resStatus, &deadline, &version)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrInvoiceTidakDikenal
	}
	if err != nil {
		return fmt.Errorf("baca attempt untuk bukti: %w", err)
	}

	statusForEvent := ev.StatusText
	if ev.Success {
		statusForEvent = "paid"
	} else if ev.Failure && attemptStatus != "paid" {
		statusForEvent = "failed"
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO payment_events (payment_attempt_id, source, status, amount, provider_reference, payload)
		VALUES ($1::uuid, $2, $3, $4, NULLIF($5, ''), $6)`,
		attemptID, ev.Source, statusForEvent, ev.Amount, ev.ProviderRef, ev.Payload); err != nil {
		return fmt.Errorf("simpan payment event: %w", err)
	}

	switch {
	case ev.Success:
		if attemptStatus == "paid" {
			return nil // duplikat sukses: jangan kirim tiket/imel lagi
		}
		if ev.Amount != attemptAmount {
			return s.markReview(ctx, tx, reservationID, resStatus, "nominal pembayaran tidak cocok", requestID)
		}
		if resStatus != "awaiting_payment" {
			return s.markReview(ctx, tx, reservationID, resStatus, "pembayaran masuk setelah reservasi tidak aktif", requestID)
		}
		var claimActive bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM resource_claims WHERE reservation_id = $1::uuid AND active)`,
			reservationID).Scan(&claimActive); err != nil {
			return fmt.Errorf("cek klaim: %w", err)
		}
		if !claimActive || s.now().After(deadline.Add(s.grace())) {
			return s.markReview(ctx, tx, reservationID, resStatus, "pembayaran masuk setelah tenggang klaim", requestID)
		}
		return s.confirm(ctx, tx, attemptID, reservationID, ev, version, requestID)

	case ev.Failure:
		if attemptStatus == "paid" {
			return nil // kegagalan tidak boleh menimpa pembayaran sah
		}
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'failed', updated_at = now()
			WHERE id = $1::uuid AND status IN ('queued', 'creating', 'pending', 'unknown')`,
			attemptID); err != nil {
			return fmt.Errorf("tandai gagal: %w", err)
		}
		return nil
	}
	return nil // status provider yang belum dikenal: dicatat, state tidak diubah
}

func (s *Service) confirm(ctx context.Context, tx pgx.Tx, attemptID, reservationID string, ev evidence, version int, requestID string) error {
	paidAt := s.now()
	if ev.PaidAt != nil {
		paidAt = *ev.PaidAt
	}
	if _, err := tx.Exec(ctx, `
		UPDATE payment_attempts
		SET status = 'paid', paid_at = $2, provider_reference = COALESCE(NULLIF($3, ''), provider_reference),
		    updated_at = now()
		WHERE id = $1::uuid AND status <> 'paid'`,
		attemptID, paidAt, ev.ProviderRef); err != nil {
		return fmt.Errorf("tandai paid: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE reservations
		SET status = 'confirmed', confirmed_at = $2, version = version + 1, updated_at = now()
		WHERE id = $1::uuid AND status = 'awaiting_payment'`,
		reservationID, paidAt); err != nil {
		return fmt.Errorf("konfirmasi reservasi: %w", err)
	}
	// Notifikasi otomatis dibuat di transaksi yang sama dengan konfirmasi.
	for _, recipient := range []string{"customer", "staff"} {
		var notifID string
		err := tx.QueryRow(ctx, `
			INSERT INTO notifications (reservation_id, recipient_kind, event, template_version, status)
			VALUES ($1::uuid, $2, 'reservation_confirmed', 'v1', 'queued')
			ON CONFLICT (reservation_id, recipient_kind, event) DO NOTHING
			RETURNING id::text`, reservationID, recipient).Scan(&notifID)
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return fmt.Errorf("antre notifikasi %s: %w", recipient, err)
		}
		if err := queueEmailJob(ctx, tx, notifID); err != nil {
			return err
		}
	}
	after, _ := json.Marshal(map[string]any{
		"status": "confirmed", "paymentStatus": "paid", "version": version + 1,
	})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_log (actor, action, entity_type, entity_id, after, request_id)
		VALUES ('system', 'payment_confirmed', 'reservation', $1, $2, NULLIF($3, ''))`,
		reservationID, after, requestID); err != nil {
		return fmt.Errorf("audit konfirmasi: %w", err)
	}
	return nil
}

func (s *Service) markReview(ctx context.Context, tx pgx.Tx, reservationID, resStatus, reason, requestID string) error {
	// Pembayaran terlambat setelah reservasi expired tetap harus menjadi kasus
	// telaah, bukan dibiarkan expired begitu saja.
	if _, err := tx.Exec(ctx, `
		UPDATE reservations SET status = 'payment_review', version = version + 1, updated_at = now()
		WHERE id = $1::uuid AND status IN ('awaiting_payment', 'expired')`, reservationID); err != nil {
		return fmt.Errorf("tandai review: %w", err)
	}
	var reviewNotifID string
	err := tx.QueryRow(ctx, `
		INSERT INTO notifications (reservation_id, recipient_kind, event, template_version, status)
		VALUES ($1::uuid, 'staff', 'payment_review', 'v1', 'queued')
		ON CONFLICT (reservation_id, recipient_kind, event) DO NOTHING
		RETURNING id::text`, reservationID).Scan(&reviewNotifID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("antre notifikasi review: %w", err)
	}
	if err == nil {
		if err := queueEmailJob(ctx, tx, reviewNotifID); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_log (actor, action, entity_type, entity_id, reason, request_id)
		VALUES ('system', 'payment_review_opened', 'reservation', $1, $2, NULLIF($3, ''))`,
		reservationID, reason, requestID); err != nil {
		return fmt.Errorf("audit review: %w", err)
	}
	return nil
}

// Reconcile menanyakan status ke DOKU untuk attempt yang masih terbuka.
func (s *Service) Reconcile(ctx context.Context, attemptID string) error {
	if s.Gateway == nil {
		return errors.New("payment: gateway pembayaran tidak aktif")
	}
	var (
		status      string
		providerRef string
		merchantRef string
	)
	err := s.Pool.QueryRow(ctx, `
		SELECT status, COALESCE(provider_reference, ''), merchant_reference
		FROM payment_attempts WHERE id = $1::uuid`, attemptID).
		Scan(&status, &providerRef, &merchantRef)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("baca attempt rekonsiliasi: %w", err)
	}
	if status != "pending" && status != "unknown" {
		return nil
	}
	if providerRef == "" {
		// Belum ada referenceNo: hasil generate ambigu, serahkan ke staf.
		return nil
	}

	res, err := s.Gateway.Query(ctx, qris.QueryRequest{
		OriginalReferenceNo: providerRef,
		PartnerReferenceNo:  merchantRef,
		ExternalRequestID:   numericRequestID(),
	})
	if err != nil {
		return err
	}
	return s.applyQueryResult(ctx, attemptID, res)
}

func (s *Service) applyQueryResult(ctx context.Context, attemptID string, res qris.QueryResult) error {
	ev := evidence{
		Source:      "query",
		Amount:      res.Amount,
		StatusText:  res.Status,
		PaidAt:      res.PaidTime,
		ProviderRef: res.ProviderReference,
		Payload:     res.RawBody,
	}
	switch res.Status {
	case "00":
		ev.Success = true
	case "03", "04", "05":
		ev.Failure = true
	}

	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("mulai transaksi rekonsiliasi: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var invoice string
	if err := tx.QueryRow(ctx, `
		SELECT merchant_reference FROM payment_attempts WHERE id = $1::uuid`, attemptID).Scan(&invoice); err != nil {
		return fmt.Errorf("baca invoice: %w", err)
	}
	ev.Invoice = invoice
	if err := s.applyEvidence(ctx, tx, ev, ""); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ExpireDue mengakhiri reservasi yang melewati deadline + tenggang dan
// melepaskan klaimnya. Reservasi yang sudah dibayar tidak disentuh.
func (s *Service) ExpireDue(ctx context.Context, limit int) (int, error) {
	if limit <= 0 {
		limit = 50
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("mulai transaksi expiry: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	rows, err := tx.Query(ctx, `
		SELECT id::text FROM reservations
		WHERE status = 'awaiting_payment'
		  AND payment_deadline + make_interval(secs => $1) < now()
		ORDER BY payment_deadline
		LIMIT $2
		FOR UPDATE SKIP LOCKED`, s.grace().Seconds(), limit)
	if err != nil {
		return 0, fmt.Errorf("cari reservasi kedaluwarsa: %w", err)
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return 0, err
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}

	for _, id := range ids {
		if _, err := tx.Exec(ctx, `
			UPDATE reservations SET status = 'expired', version = version + 1, updated_at = now()
			WHERE id = $1::uuid AND status = 'awaiting_payment'`, id); err != nil {
			return 0, fmt.Errorf("expire reservasi: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE resource_claims SET active = false, released_at = now()
			WHERE reservation_id = $1::uuid AND active`, id); err != nil {
			return 0, fmt.Errorf("lepas klaim expiry: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'expired', updated_at = now()
			WHERE reservation_id = $1::uuid AND status IN ('queued', 'creating', 'pending', 'unknown')`, id); err != nil {
			return 0, fmt.Errorf("expire attempt: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO audit_log (actor, action, entity_type, entity_id, reason)
			VALUES ('system', 'reservation_expired', 'reservation', $1, 'melewati batas pembayaran')`, id); err != nil {
			return 0, fmt.Errorf("audit expiry: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return len(ids), nil
}

// QueueRefresh mengantrekan rekonsiliasi, dikoaleskan per 10 detik.
func (s *Service) QueueRefresh(ctx context.Context, reservationID, sessionID string) (bool, error) {
	var attemptID string
	err := s.Pool.QueryRow(ctx, `
		SELECT a.id::text
		FROM payment_attempts a
		JOIN reservations r ON r.id = a.reservation_id
		WHERE r.id = $1::uuid AND r.session_id = $2::uuid
		ORDER BY a.created_at DESC
		LIMIT 1`, reservationID, sessionID).Scan(&attemptID)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, ErrNotFound
	}
	if err != nil {
		return false, fmt.Errorf("cari attempt refresh: %w", err)
	}
	bucket := s.now().Unix() / 10
	dedupe := fmt.Sprintf("reconcile:%s:%d", attemptID, bucket)
	tag, err := s.Pool.Exec(ctx, `
		INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
		VALUES ('payment_reconcile', $1::uuid, $2, now())
		ON CONFLICT (dedupe_key) DO NOTHING`, attemptID, dedupe)
	if err != nil {
		return false, fmt.Errorf("antre rekonsiliasi: %w", err)
	}
	return tag.RowsAffected() > 0, nil
}

// EnqueueDueReconciliations mengantrekan rekonsiliasi untuk attempt yang lama
// terbuka, supaya callback yang hilang tetap terdeteksi.
func (s *Service) EnqueueDueReconciliations(ctx context.Context, limit int) (int, error) {
	if limit <= 0 {
		limit = 50
	}
	bucket := s.now().Unix() / 30
	rows, err := s.Pool.Query(ctx, `
		SELECT a.id::text FROM payment_attempts a
		WHERE a.status IN ('pending', 'unknown')
		  AND a.updated_at < now() - interval '30 seconds'
		LIMIT $1`, limit)
	if err != nil {
		return 0, fmt.Errorf("cari attempt terbuka: %w", err)
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return 0, err
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}

	queued := 0
	for _, id := range ids {
		dedupe := fmt.Sprintf("reconcile:%s:%d", id, bucket)
		tag, err := s.Pool.Exec(ctx, `
			INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
			VALUES ('payment_reconcile', $1::uuid, $2, now())
			ON CONFLICT (dedupe_key) DO NOTHING`, id, dedupe)
		if err != nil {
			return queued, fmt.Errorf("antre rekonsiliasi periodik: %w", err)
		}
		if tag.RowsAffected() > 0 {
			queued++
		}
	}
	return queued, nil
}

// parseNotificationEvidence mengekstrak bukti dari payload notifikasi QRIS.
func parseNotificationEvidence(raw []byte) (evidence, error) {
	var payload struct {
		Order struct {
			InvoiceNumber string      `json:"invoice_number"`
			Amount        json.Number `json:"amount"`
		} `json:"order"`
		Transaction struct {
			Status string `json:"status"`
			Date   string `json:"date"`
		} `json:"transaction"`
		Acquirer struct {
			ID string `json:"id"`
		} `json:"acquirer"`
	}
	dec := json.NewDecoder(strings.NewReader(string(raw)))
	dec.UseNumber()
	if err := dec.Decode(&payload); err != nil {
		return evidence{}, fmt.Errorf("payload notifikasi tidak valid: %w", err)
	}
	if payload.Order.InvoiceNumber == "" {
		return evidence{}, errors.New("payload notifikasi tanpa invoice")
	}
	var paidAt *time.Time
	if payload.Transaction.Date != "" {
		if t, err := time.Parse(time.RFC3339, payload.Transaction.Date); err == nil {
			paidAt = &t
		}
	}
	ev := evidence{
		Source:     "webhook",
		Invoice:    payload.Order.InvoiceNumber,
		StatusText: strings.ToLower(payload.Transaction.Status),
		PaidAt:     paidAt,
		Payload:    raw,
	}
	if payload.Order.Amount.String() != "" {
		amount, err := qris.ParseAmount(payload.Order.Amount.String())
		if err != nil {
			return evidence{}, fmt.Errorf("nominal notifikasi tidak valid: %w", err)
		}
		ev.Amount = amount
	}
	ev.Success = strings.EqualFold(payload.Transaction.Status, "SUCCESS")
	return ev, nil
}

func truncateErr(err error) string {
	if err == nil {
		return ""
	}
	s := err.Error()
	if len(s) > 500 {
		return s[:500]
	}
	return s
}

func numericRequestID() string {
	const digits = "0123456789"
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return "9999999999999999"
	}
	out := make([]byte, len(buf))
	for i, b := range buf {
		out[i] = digits[int(b)%10]
	}
	return string(out)
}

// queueEmailJob mengantrekan pengiriman satu notifikasi. Dedupe memakai
// intent 1: retry otomatis memakai job yang sama, kirim ulang manual membuat
// intent baru.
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
