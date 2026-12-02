// Package payment memproses pembayaran QRIS: membuat QR lewat worker,
// menelan notifikasi DOKU ke inbox, menerapkan bukti pembayaran, rekonsiliasi,
// dan kedaluwarsa reservasi.
//
// Aturan yang dijaga:
//   - hanya bukti terverifikasi yang boleh menghasilkan status paid;
//   - hanya transaksi konfirmasi ini yang boleh menghasilkan confirmed;
//   - bukti yang datang setelah klaim dilepas menjadi payment_review;
//   - kegagalan/notifikasi lama tidak boleh menimpa pembayaran yang sudah sah.
package payment

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/qris"
)

// Provider adalah nama penyedia di tabel webhook_inbox.
const Provider = "doku"

// Gateway adalah bagian adapter QRIS yang dipakai service.
type Gateway interface {
	BuildGenerateRequest(req qris.GenerateRequest) ([]byte, error)
	GenerateWithBody(ctx context.Context, body []byte, externalRequestID string) (qris.GenerateResult, error)
	Query(ctx context.Context, req qris.QueryRequest) (qris.QueryResult, error)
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
	Verifier       *qris.Verifier
	ClientID       string
	Clock          func() time.Time
	GraceMinutes   int
	PaymentMinutes int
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

// Generate membuat QR untuk satu payment attempt.
//
// Urutan disengaja: status dan body persis disimpan dan di-commit SEBELUM
// panggilan jaringan, sehingga worker yang crash bisa dibedakan dari worker
// yang belum pernah memanggil DOKU.
func (s *Service) Generate(ctx context.Context, attemptID string) error {
	if s.Gateway == nil {
		return errors.New("payment: gateway pembayaran tidak aktif")
	}

	type attemptRow struct {
		merchantRef string
		amount      int64
		status      string
		deadline    time.Time
		resStatus   string
	}
	var a attemptRow
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("mulai transaksi generate: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	err = tx.QueryRow(ctx, `
		SELECT a.merchant_reference, a.amount, a.status, r.payment_deadline, r.status
		FROM payment_attempts a
		JOIN reservations r ON r.id = a.reservation_id
		WHERE a.id = $1::uuid
		FOR UPDATE OF a, r`, attemptID).
		Scan(&a.merchantRef, &a.amount, &a.status, &a.deadline, &a.resStatus)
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
		// sudah terjadi, jadi jangan membuat invoice kedua: anggap unknown.
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'unknown', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("pulihkan creating ke unknown: %w", err)
		}
		return tx.Commit(ctx)
	default:
		return nil
	}

	externalID := numericRequestID()
	body, err := s.Gateway.BuildGenerateRequest(qris.GenerateRequest{
		PartnerReferenceNo: a.merchantRef,
		ExternalRequestID:  externalID,
		Amount:             qris.Amount{Value: a.amount, Currency: "IDR"},
		ValidityPeriod:     time.Until(a.deadline),
	})
	if err != nil {
		return fmt.Errorf("susun permintaan QR: %w", err)
	}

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

	res, err := s.Gateway.GenerateWithBody(ctx, body, externalID)
	if err != nil {
		return s.recordGenerationFailure(ctx, attemptID, err)
	}

	expires := res.ExpiresAt
	if expires.After(a.deadline) {
		expires = a.deadline
	}
	if _, err := s.Pool.Exec(ctx, `
		UPDATE payment_attempts
		SET status = 'pending', provider_reference = $2, qr_content = $3, expires_at = $4,
		    updated_at = now()
		WHERE id = $1::uuid AND status = 'creating'`,
		attemptID, res.ProviderReference, res.QRContent, expires); err != nil {
		return fmt.Errorf("simpan QR: %w", err)
	}
	return nil
}

// recordGenerationFailure menangani kegagalan setelah status creating tercatat.
func (s *Service) recordGenerationFailure(ctx context.Context, attemptID string, callErr error) error {
	if errors.Is(callErr, qris.ErrToken) {
		// Gagal sebelum generate: aman diulang, kembalikan ke antrean.
		if _, err := s.Pool.Exec(ctx, `
			UPDATE payment_attempts SET status = 'queued', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("kembalikan ke queued: %w", err)
		}
		return callErr
	}
	if errors.Is(callErr, qris.ErrAmbiguous) || errors.Is(callErr, qris.ErrInvalidResponse) {
		// Jangan pernah minta QR kedua untuk hasil yang ambigu.
		if _, err := s.Pool.Exec(ctx, `
			UPDATE payment_attempts SET status = 'unknown', updated_at = now()
			WHERE id = $1::uuid AND status = 'creating'`, attemptID); err != nil {
			return fmt.Errorf("tandai unknown: %w", err)
		}
		return nil
	}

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
		VALUES ('system', 'payment_generation_failed', 'payment_attempt', $1, $2)`, attemptID, truncateErr(callErr)); err != nil {
		return fmt.Errorf("audit gagal bayar: %w", err)
	}
	return tx.Commit(ctx)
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
