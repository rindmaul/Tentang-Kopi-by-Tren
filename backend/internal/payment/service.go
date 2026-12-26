// Package payment memproses pembayaran QRIS via DOKU Checkout: membuat
// halaman pembayaran lewat worker, menelan notifikasi DOKU ke inbox, menerapkan
// bukti pembayaran, rekonsiliasi, dan kedaluwarsa reservasi.
//
// Aturan yang dijaga:
//   - hanya bukti sukses terverifikasi yang boleh menghasilkan status paid;
//   - hanya transaksi konfirmasi ini yang boleh menghasilkan confirmed;
//   - bukti yang datang setelah klaim dilepas menjadi payment_review;
//   - kegagalan/notifikasi lama tidak boleh menimpa pembayaran yang sudah sah.
package payment

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/doku"
)

// Provider adalah nama penyedia di tabel webhook_inbox.
const Provider = "doku"

// Gateway adalah adapter DOKU Checkout yang dipakai service.
//
// CreateCheckout menerima body JSON yang sudah disusun dan ditandatangani
// dengan Request-Id yang sama; CheckStatus memakai invoice number.
type Gateway interface {
	CreateCheckout(ctx context.Context, requestID string, body []byte) (*doku.CheckoutResult, error)
	CheckStatus(ctx context.Context, invoiceNo string) (*doku.StatusResponse, error)
}

// Error yang bisa dipetakan handler HTTP.
var (
	ErrInvalidSignature = errors.New("tanda tangan notifikasi tidak valid")
	ErrNotFound         = errors.New("pembayaran tidak ditemukan")
)

// IngestStatus adalah hasil penerimaan notifikasi.
type IngestStatus string

const (
	IngestAccepted    IngestStatus = "ok"
	IngestDuplicate   IngestStatus = "duplicate"
	IngestQuarantined IngestStatus = "quarantined"
)

// Service menjalankan seluruh pemrosesan pembayaran.
type Service struct {
	Pool           *pgxpool.Pool
	Gateway        Gateway
	Verifier       *NotificationVerifier
	ClientID       string
	Clock          func() time.Time
	GraceMinutes   int
	PaymentMinutes int
	ReturnURL      string
	// PublicBaseURL adalah origin publik untuk return URL pesanan meja
	// (/meja/<token>?v=status).
	PublicBaseURL string
	// NotificationURL adalah URL absolut webhook yang dikirim lewat
	// additional_info.override_notification_url.
	NotificationURL string
	// Mock dipakai hanya oleh gateway mock development. Pada mode itu URL
	// Checkout sengaja tidak dibuat dan validasi URL DOKU dilewati.
	Mock bool
}

func (s *Service) now() time.Time {
	if s.Clock != nil {
		return s.Clock()
	}
	return time.Now()
}

func (s *Service) grace() time.Duration {
	if s.GraceMinutes <= 0 {
		return 2 * time.Minute
	}
	return time.Duration(s.GraceMinutes) * time.Minute
}

// Generate membuat halaman DOKU Checkout untuk satu payment attempt, baik
// milik reservasi maupun pesanan dari meja.
func (s *Service) Generate(ctx context.Context, attemptID string) error {
	if s.Gateway == nil {
		return errors.New("payment: gateway pembayaran tidak aktif")
	}
	var tableOrderID *string
	err := s.Pool.QueryRow(ctx, `
		SELECT table_order_id::text FROM payment_attempts WHERE id = $1::uuid`,
		attemptID).Scan(&tableOrderID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("baca target attempt: %w", err)
	}
	if tableOrderID != nil {
		return s.generateTableOrder(ctx, attemptID, *tableOrderID)
	}
	return s.generateReservation(ctx, attemptID)
}

// generateReservation membuat halaman DOKU Checkout untuk satu payment attempt
// reservasi.
//
// Urutan disengaja: status dan body persis disimpan dan di-commit SEBELUM
// panggilan jaringan, sehingga worker yang crash bisa dibedakan dari worker
// yang belum pernah memanggil DOKU.
func (s *Service) generateReservation(ctx context.Context, attemptID string) error {
	if s.Gateway == nil {
		return errors.New("payment: gateway pembayaran tidak aktif")
	}

	type attemptRow struct {
		merchantRef   string
		amount        int64
		status        string
		deadline      time.Time
		resStatus     string
		customerName  string
		customerEmail string
		customerPhone string
	}
	var a attemptRow
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("mulai transaksi generate: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	err = tx.QueryRow(ctx, `
		SELECT a.merchant_reference, a.amount, a.status, r.payment_deadline, r.status,
		       r.customer_name, r.customer_email, r.customer_phone
		FROM payment_attempts a
		JOIN reservations r ON r.id = a.reservation_id
		WHERE a.id = $1::uuid
		FOR UPDATE OF a, r`, attemptID).
		Scan(&a.merchantRef, &a.amount, &a.status, &a.deadline, &a.resStatus,
			&a.customerName, &a.customerEmail, &a.customerPhone)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("baca attempt: %w", err)
	}
	if a.resStatus != "awaiting_payment" {
		return nil
	}
	switch a.status {
	case "queued":
		// jalur normal
	case "creating":
		// Worker sebelumnya mencatat mulai lalu mati. Panggilan ke DOKU mungkin
		// sudah terjadi, jadi jangan membuat order kedua: anggap unknown.
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'unknown', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("pulihkan creating ke unknown: %w", err)
		}
		return tx.Commit(ctx)
	default:
		return nil
	}

	// DOKU Checkout menerima due date dalam menit dan tidak boleh sudah lewat.
	minutes := int(math.Ceil(a.deadline.Sub(s.now()).Minutes()))
	if minutes < 1 {
		minutes = 1
	}
	req := doku.CheckoutRequest{
		Order: doku.CheckoutOrder{
			Order:             doku.Order{InvoiceNumber: a.merchantRef, Amount: a.amount},
			Currency:          "IDR",
			CallbackURL:       s.ReturnURL,
			CallbackURLCancel: s.ReturnURL,
			CallbackURLResult: s.ReturnURL,
		},
		Payment: doku.CheckoutPayment{
			DueDate: minutes,
			Methods: []string{"QRIS"},
		},
		Customer: &doku.Customer{
			Name:  a.customerName,
			Email: a.customerEmail,
			Phone: a.customerPhone,
		},
		AdditionalInfo: doku.CheckoutAdditionalInfo{
			OverrideNotificationURL: s.NotificationURL,
		},
	}
	body, err := json.Marshal(req)
	if err != nil {
		return fmt.Errorf("susun permintaan Checkout: %w", err)
	}

	externalID := doku.NewRequestId()
	tag, err := tx.Exec(ctx, `
		UPDATE payment_attempts
		SET status = 'creating', external_request_id = $2, request_body = $3,
		    attempt_started_at = now(), updated_at = now()
		WHERE id = $1::uuid AND status = 'queued'`, attemptID, externalID, body)
	if err != nil {
		return fmt.Errorf("tandai creating: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit creating: %w", err)
	}

	res, err := s.Gateway.CreateCheckout(ctx, externalID, body)
	if err != nil {
		return s.recordCheckoutFailure(ctx, attemptID, err)
	}
	if res == nil || (!s.Mock && res.Payment.URL == "") {
		return s.recordCheckoutFailure(ctx, attemptID, errors.New("respons Checkout tidak memuat payment.url"))
	}

	expires := a.deadline
	if t, ok := res.Payment.ExpiresAt(); ok && t.Before(expires) {
		expires = t
	}
	if _, err := s.Pool.Exec(ctx, `
		UPDATE payment_attempts
		SET status = 'pending', provider_reference = NULLIF($2, ''), checkout_url = NULLIF($3, ''),
		    expires_at = $4, payment_product = 'doku_checkout_qris', updated_at = now()
		WHERE id = $1::uuid AND status = 'creating'`,
		attemptID, res.Payment.TokenID, res.Payment.URL, expires); err != nil {
		return fmt.Errorf("simpan Checkout: %w", err)
	}
	return nil
}

// generateTableOrder membuat halaman DOKU Checkout untuk pesanan dari meja.
// Kunci diambil berurutan: pesanan meja dulu, lalu payment attempt, sama
// seperti jalur pembatalan/konfirmasi pesanan agar tidak saling mengunci.
func (s *Service) generateTableOrder(ctx context.Context, attemptID, orderID string) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("mulai transaksi generate pesanan meja: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		orderStatus  string
		deadline     time.Time
		customerName string
		token        string
	)
	err = tx.QueryRow(ctx, `
		SELECT o.status, o.payment_deadline, o.customer_name, t.token
		FROM table_orders o
		JOIN dining_tables t ON t.id = o.table_id
		WHERE o.id = $1::uuid
		FOR UPDATE OF o`, orderID).Scan(&orderStatus, &deadline, &customerName, &token)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("baca pesanan meja: %w", err)
	}

	var (
		merchantRef   string
		amount        int64
		attemptStatus string
	)
	err = tx.QueryRow(ctx, `
		SELECT merchant_reference, amount, status
		FROM payment_attempts WHERE id = $1::uuid FOR UPDATE`, attemptID).
		Scan(&merchantRef, &amount, &attemptStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("baca attempt pesanan meja: %w", err)
	}
	if orderStatus != "awaiting_payment" {
		return nil
	}
	switch attemptStatus {
	case "queued":
		// jalur normal
	case "creating":
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'unknown', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("pulihkan creating pesanan meja ke unknown: %w", err)
		}
		return tx.Commit(ctx)
	default:
		return nil
	}

	minutes := int(math.Ceil(deadline.Sub(s.now()).Minutes()))
	if minutes < 1 {
		minutes = 1
	}
	returnURL := s.tableOrderReturnURL(token)
	req := doku.CheckoutRequest{
		Order: doku.CheckoutOrder{
			Order:             doku.Order{InvoiceNumber: merchantRef, Amount: amount},
			Currency:          "IDR",
			CallbackURL:       returnURL,
			CallbackURLCancel: returnURL,
			CallbackURLResult: returnURL,
		},
		Payment: doku.CheckoutPayment{
			DueDate: minutes,
			Methods: []string{"QRIS"},
		},
		// Pesanan meja hanya mengumpulkan nama; DOKU menerima customer tanpa
		// email/telepon (field kosong di-omit).
		Customer: &doku.Customer{Name: customerName},
		AdditionalInfo: doku.CheckoutAdditionalInfo{
			OverrideNotificationURL: s.NotificationURL,
		},
	}
	body, err := json.Marshal(req)
	if err != nil {
		return fmt.Errorf("susun permintaan Checkout pesanan meja: %w", err)
	}

	externalID := doku.NewRequestId()
	tag, err := tx.Exec(ctx, `
		UPDATE payment_attempts
		SET status = 'creating', external_request_id = $2, request_body = $3,
		    attempt_started_at = now(), updated_at = now()
		WHERE id = $1::uuid AND status = 'queued'`, attemptID, externalID, body)
	if err != nil {
		return fmt.Errorf("tandai creating pesanan meja: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return nil
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit creating pesanan meja: %w", err)
	}

	res, err := s.Gateway.CreateCheckout(ctx, externalID, body)
	if err != nil {
		return s.recordCheckoutFailure(ctx, attemptID, err)
	}
	if res == nil || (!s.Mock && res.Payment.URL == "") {
		return s.recordCheckoutFailure(ctx, attemptID, errors.New("respons Checkout tidak memuat payment.url"))
	}

	expires := deadline
	if t, ok := res.Payment.ExpiresAt(); ok && t.Before(expires) {
		expires = t
	}
	tx2, err := s.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("mulai transaksi simpan Checkout pesanan meja: %w", err)
	}
	defer func() { _ = tx2.Rollback(ctx) }()
	if _, err := tx2.Exec(ctx, `
		UPDATE payment_attempts
		SET status = 'pending', provider_reference = NULLIF($2, ''), checkout_url = NULLIF($3, ''),
		    expires_at = $4, payment_product = 'doku_checkout_qris', updated_at = now()
		WHERE id = $1::uuid AND status = 'creating'`,
		attemptID, res.Payment.TokenID, res.Payment.URL, expires); err != nil {
		return fmt.Errorf("simpan Checkout pesanan meja: %w", err)
	}
	// Deadline pesanan mengikuti expiry DOKU bila DOKU lebih cepat, supaya
	// penghitung waktu pelanggan dan sweeper tetap sejalan.
	if _, err := tx2.Exec(ctx, `
		UPDATE table_orders
		SET payment_deadline = LEAST(payment_deadline, $2), updated_at = now()
		WHERE id = $1::uuid AND status = 'awaiting_payment'`, orderID, expires); err != nil {
		return fmt.Errorf("selaraskan deadline pesanan meja: %w", err)
	}
	if err := tx2.Commit(ctx); err != nil {
		return fmt.Errorf("commit simpan Checkout pesanan meja: %w", err)
	}
	return nil
}

// tableOrderReturnURL mengarahkan pelanggan kembali ke halaman status meja.
func (s *Service) tableOrderReturnURL(token string) string {
	base := strings.TrimRight(s.PublicBaseURL, "/")
	if base == "" {
		return ""
	}
	return base + "/meja/" + token + "?v=status"
}

// checkoutFailureKind mengklasifikasikan kegagalan setelah status creating.
//
// "retry"   : masalah auth/konfigurasi; jangan buat pelanggan gagal, biarkan
//
//	worker mengulang setelah operator memperbaiki konfigurasi.
//
// "terminal": DOKU menolak request secara definitif.
// "unknown" : hasil ambigu (timeout, 5xx, 409, respons invalid); jangan pernah
//
//	membuat order kedua.
func checkoutFailureKind(err error) string {
	var de *doku.Error
	if errors.As(err, &de) {
		switch de.StatusCode {
		case http.StatusUnauthorized, http.StatusForbidden, http.StatusNotFound:
			return "retry"
		case http.StatusBadRequest, http.StatusUnprocessableEntity:
			return "terminal"
		}
	}
	return "unknown"
}

// recordCheckoutFailure menangani kegagalan setelah status creating tercatat.
func (s *Service) recordCheckoutFailure(ctx context.Context, attemptID string, callErr error) error {
	var tableOrderID *string
	err := s.Pool.QueryRow(ctx, `
		SELECT table_order_id::text FROM payment_attempts WHERE id = $1::uuid`, attemptID).
		Scan(&tableOrderID)
	if err == nil && tableOrderID != nil {
		return s.recordTableOrderCheckoutFailure(ctx, attemptID, *tableOrderID, callErr)
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("baca target gagal Checkout: %w", err)
	}
	switch checkoutFailureKind(callErr) {
	case "retry":
		if _, err := s.Pool.Exec(ctx, `
			UPDATE payment_attempts
			SET status = 'queued', external_request_id = NULL, request_body = NULL,
			    attempt_started_at = NULL, updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("kembalikan ke queued: %w", err)
		}
		return callErr
	case "terminal":
		// Penolakan definitif: reservasi gagal bayar dan klaim dilepas.
		tx, err := s.Pool.Begin(ctx)
		if err != nil {
			return fmt.Errorf("transaksi gagal bayar: %w", err)
		}
		defer func() { _ = tx.Rollback(ctx) }()
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'failed', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("tandai failed: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE reservations SET status = 'payment_failed', updated_at = now()
			WHERE id = (SELECT reservation_id FROM payment_attempts WHERE id = $1::uuid)
			  AND status = 'awaiting_payment'`, attemptID); err != nil {
			return fmt.Errorf("tandai reservasi gagal: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE resource_claims SET active = false, released_at = now()
			WHERE reservation_id = (SELECT reservation_id FROM payment_attempts WHERE id = $1::uuid)
			  AND active`, attemptID); err != nil {
			return fmt.Errorf("lepas klaim: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO audit_log (actor, action, entity_type, entity_id, reason)
			VALUES ('system', 'payment_generation_failed', 'payment_attempt', $1, $2)`,
			attemptID, truncateErr(callErr)); err != nil {
			return fmt.Errorf("audit gagal bayar: %w", err)
		}
		return tx.Commit(ctx)
	default:
		if _, err := s.Pool.Exec(ctx, `
			UPDATE payment_attempts SET status = 'unknown', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("tandai unknown: %w", err)
		}
		return nil
	}
}

// recordTableOrderCheckoutFailure menangani kegagalan Checkout untuk pesanan
// meja. Kegagalan terminal tidak membatalkan pesanan diam-diam: attempt
// ditandai failed, pesanan tetap awaiting_payment, dan pelanggan dapat memilih
// bayar di kasir atau membatalkan. Kegagalan ambigu ditandai unknown dan
// direkonsiliasi tanpa membuat order kedua.
func (s *Service) recordTableOrderCheckoutFailure(ctx context.Context, attemptID, orderID string, callErr error) error {
	switch checkoutFailureKind(callErr) {
	case "retry":
		if _, err := s.Pool.Exec(ctx, `
			UPDATE payment_attempts
			SET status = 'queued', external_request_id = NULL, request_body = NULL,
			    attempt_started_at = NULL, updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("kembalikan attempt pesanan meja ke queued: %w", err)
		}
		return callErr
	case "terminal":
		tx, err := s.Pool.Begin(ctx)
		if err != nil {
			return fmt.Errorf("transaksi gagal Checkout pesanan meja: %w", err)
		}
		defer func() { _ = tx.Rollback(ctx) }()
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'failed', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("tandai attempt pesanan meja failed: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO audit_log (actor, action, entity_type, entity_id, reason)
			VALUES ('system', 'table_order_payment_failed', 'table_order', $1::uuid, $2)`,
			orderID, truncateErr(callErr)); err != nil {
			return fmt.Errorf("audit gagal Checkout pesanan meja: %w", err)
		}
		return tx.Commit(ctx)
	default:
		if _, err := s.Pool.Exec(ctx, `
			UPDATE payment_attempts SET status = 'unknown', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("tandai attempt pesanan meja unknown: %w", err)
		}
		return nil
	}
}

// Ingest menerima notifikasi DOKU mentah, memverifikasinya, dan menyimpannya.
func (s *Service) Ingest(ctx context.Context, header http.Header, body []byte) (IngestStatus, error) {
	if s.Verifier == nil {
		return "", errors.New("payment: verifikator notifikasi tidak aktif")
	}
	event, err := s.Verifier.Verify(header, body)
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrInvalidSignature, err)
	}

	hash := sha256.Sum256(body)
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return "", fmt.Errorf("mulai transaksi inbox: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var inboxID string
	err = tx.QueryRow(ctx, `
		INSERT INTO webhook_inbox (provider, merchant_id, request_id, body_hash, payload, signature_valid)
		VALUES ($1, $2, $3, $4, $5, true)
		ON CONFLICT (provider, merchant_id, request_id) DO NOTHING
		RETURNING id::text`,
		Provider, s.ClientID, event.RequestID, hash[:], body).Scan(&inboxID)
	if errors.Is(err, pgx.ErrNoRows) {
		var storedHash []byte
		if err := tx.QueryRow(ctx, `
			SELECT body_hash FROM webhook_inbox
			WHERE provider = $1 AND merchant_id = $2 AND request_id = $3`,
			Provider, s.ClientID, event.RequestID).Scan(&storedHash); err != nil {
			return "", fmt.Errorf("baca inbox lama: %w", err)
		}
		if string(storedHash) == string(hash[:]) {
			if err := tx.Commit(ctx); err != nil {
				return "", err
			}
			return IngestDuplicate, nil
		}
		if _, err := tx.Exec(ctx, `
			UPDATE webhook_inbox SET status = 'quarantined', error = 'request id sama dengan body berbeda'
			WHERE provider = $1 AND merchant_id = $2 AND request_id = $3`,
			Provider, s.ClientID, event.RequestID); err != nil {
			return "", fmt.Errorf("karantina notifikasi: %w", err)
		}
		if err := tx.Commit(ctx); err != nil {
			return "", err
		}
		return IngestQuarantined, nil
	}
	if err != nil {
		return "", fmt.Errorf("simpan inbox: %w", err)
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
		VALUES ('webhook_process', $1::uuid, $2, now())
		ON CONFLICT (dedupe_key) DO NOTHING`, inboxID, "webhook:"+inboxID); err != nil {
		return "", fmt.Errorf("antre pemrosesan notifikasi: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return IngestAccepted, nil
}
