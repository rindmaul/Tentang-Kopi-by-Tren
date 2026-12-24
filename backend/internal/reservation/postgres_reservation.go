package reservation

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// ErrCodeTaken berarti kode reservasi kebetulan sudah dipakai.
var ErrCodeTaken = errors.New("kode reservasi sudah dipakai")

func (s *PostgresStore) LoadQuote(ctx context.Context, id, sessionID string) (StoredQuote, error) {
	var (
		st         StoredQuote
		requestRaw []byte
		pricingRaw []byte
		consumed   bool
	)
	err := s.pool.QueryRow(ctx, `SELECT id::text, session_id::text, request, pricing, total, currency,
			config_revision, start_at, end_at, expires_at, consumed_at IS NOT NULL, resource_id::text
		FROM reservation_quotes WHERE id = $1::uuid AND session_id = $2::uuid`, id, sessionID).
		Scan(&st.ID, &st.SessionID, &requestRaw, &pricingRaw, &st.Total, &st.Currency,
			&st.ConfigRevision, &st.Start, &st.End, &st.ExpiresAt, &consumed, &st.ResourceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return StoredQuote{}, ErrQuoteUnavailable
	}
	if err != nil {
		return StoredQuote{}, fmt.Errorf("baca quote: %w", err)
	}
	st.Consumed = consumed
	if st.Request, err = decodeRequest(requestRaw); err != nil {
		return StoredQuote{}, err
	}
	if st.Package, st.Lines, err = decodePricing(pricingRaw); err != nil {
		return StoredQuote{}, err
	}
	return st, nil
}

func (s *PostgresStore) BusyIntervals(ctx context.Context, resourceID string, from, to time.Time) ([]Interval, error) {
	rows, err := s.pool.Query(ctx, `SELECT start_at, end_at FROM resource_claims
		WHERE resource_id = $1::uuid AND active AND start_at < $3 AND end_at > $2`,
		resourceID, from, to)
	if err != nil {
		return nil, fmt.Errorf("baca klaim: %w", err)
	}
	defer rows.Close()
	var out []Interval
	for rows.Next() {
		var iv Interval
		if err := rows.Scan(&iv.Start, &iv.End); err != nil {
			return nil, fmt.Errorf("scan klaim: %w", err)
		}
		out = append(out, iv)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi klaim: %w", err)
	}
	return out, nil
}

// CreateReservation menjalankan seluruh pembuatan reservasi dalam satu
// transaksi: idempotency, konsumsi quote, reservasi, item, klaim slot,
// payment attempt, dan job QR.
func (s *PostgresStore) CreateReservation(ctx context.Context, params CreateParams) (Reservation, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return Reservation{}, fmt.Errorf("mulai transaksi: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// 1. Idempotency: klaim kunci dulu supaya dua request kembar tidak
	//    sama-sama membuat reservasi.
	var claimedHash []byte
	err = tx.QueryRow(ctx, `INSERT INTO idempotency_keys (owner_id, operation, key, request_hash)
		VALUES ($1::uuid, 'create_reservation', $2, $3)
		ON CONFLICT (owner_id, operation, key) DO NOTHING
		RETURNING request_hash`, params.SessionID, params.IdempotencyKey, params.RequestHash).Scan(&claimedHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return s.replayIdempotent(ctx, tx, params)
	}
	if err != nil {
		return Reservation{}, fmt.Errorf("simpan idempotency: %w", err)
	}

	// 2. Kunci quote milik sesi ini dan pastikan belum dipakai.
	var (
		quoteTotal    int64
		quoteRevision int64
		quoteExpires  time.Time
		quoteConsumed *time.Time
	)
	err = tx.QueryRow(ctx, `SELECT total, config_revision, expires_at, consumed_at
		FROM reservation_quotes
		WHERE id = $1::uuid AND session_id = $2::uuid
		FOR UPDATE`, params.Quote.ID, params.SessionID).
		Scan(&quoteTotal, &quoteRevision, &quoteExpires, &quoteConsumed)
	if errors.Is(err, pgx.ErrNoRows) {
		return Reservation{}, ErrQuoteUnavailable
	}
	if err != nil {
		return Reservation{}, fmt.Errorf("kunci quote: %w", err)
	}
	if quoteConsumed != nil || !quoteExpires.After(params.Now) {
		return Reservation{}, ErrQuoteUnavailable
	}
	if quoteTotal != params.Quote.Total || quoteRevision != params.Quote.ConfigRevision {
		return Reservation{}, ErrQuoteChanged
	}

	// 3. Reservasi.
	packageSnapshot, err := json.Marshal(packageToDoc(params.Quote.Package))
	if err != nil {
		return Reservation{}, fmt.Errorf("snapshot paket: %w", err)
	}
	var (
		reservationID string
		version       int
		createdAt     time.Time
	)
	err = tx.QueryRow(ctx, `INSERT INTO reservations
			(code, session_id, resource_id, customer_name, customer_email, customer_phone,
			 customer_organization, notes, start_at, end_at, room_preference, table_layout,
			 purpose, guest_count, status, total, currency, package_snapshot,
			 payment_deadline, version)
		VALUES ($1, $2::uuid, $3::uuid, $4, $5, $6, NULLIF($7, ''), NULLIF($8, ''),
		 $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 1)
		RETURNING id::text, version, created_at`,
		params.Code, params.SessionID, params.Quote.ResourceID,
		params.Quote.Request.Customer.Name, params.Quote.Request.Customer.Email,
		params.Quote.Request.Customer.Phone, params.Quote.Request.Customer.Organization,
		params.Quote.Request.Notes, params.Quote.Start, params.Quote.End,
		params.Quote.Request.RoomPreference, params.Quote.Request.TableLayout,
		params.Quote.Request.Purpose, params.Quote.Request.GuestCount,
		StatusAwaitingPayment, params.Quote.Total, params.Quote.Currency,
		packageSnapshot, params.PaymentDeadline).Scan(&reservationID, &version, &createdAt)
	if err != nil {
		if isUniqueViolation(err, "reservations_code_key") {
			return Reservation{}, ErrCodeTaken
		}
		return Reservation{}, fmt.Errorf("simpan reservasi: %w", err)
	}

	// 4. Item snapshot.
	for _, line := range params.Quote.Lines {
		if _, err := tx.Exec(ctx, `INSERT INTO reservation_items
				(reservation_id, item_id, name, selection, quantity, included_quantity,
				 charged_quantity, unit_price, line_total)
			VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9)`,
			reservationID, line.ItemID, line.Name, line.Selection, line.Quantity,
			line.IncludedQuantity, line.ChargedQuantity, line.UnitPrice, line.LineTotal); err != nil {
			return Reservation{}, fmt.Errorf("simpan item reservasi: %w", err)
		}
	}

	// 5. Klaim slot: di sinilah database memutuskan pemenangnya.
	if _, err := tx.Exec(ctx, `INSERT INTO resource_claims
			(resource_id, start_at, end_at, reservation_id)
		VALUES ($1::uuid, $2, $3, $4::uuid)`,
		params.Quote.ResourceID, params.Quote.Start, params.Quote.End, reservationID); err != nil {
		if isExclusionViolation(err) || isLockTimeout(err) {
			return Reservation{}, ErrSlotUnavailable
		}
		return Reservation{}, fmt.Errorf("klaim slot: %w", err)
	}

	// 6. Quote dianggap terpakai.
	if _, err := tx.Exec(ctx, "UPDATE reservation_quotes SET consumed_at = $2 WHERE id = $1::uuid",
		params.Quote.ID, params.Now); err != nil {
		return Reservation{}, fmt.Errorf("tandai quote terpakai: %w", err)
	}

	// 7. Payment attempt antre untuk dibuatkan Checkout QRIS oleh worker.
	var attemptID string
	merchantRef := "PAY-" + params.Code
	err = tx.QueryRow(ctx, `INSERT INTO payment_attempts
			(reservation_id, merchant_reference, amount, status, expires_at, payment_product)
		VALUES ($1::uuid, $2, $3, 'queued', $4, 'doku_checkout_qris')
		RETURNING id::text`,
		reservationID, merchantRef, params.Quote.Total, params.PaymentDeadline).Scan(&attemptID)
	if err != nil {
		return Reservation{}, fmt.Errorf("simpan payment attempt: %w", err)
	}

	// 8. Job pembuatan Checkout QRIS (dedupe per attempt).
	if _, err := tx.Exec(ctx, `INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
		VALUES ('payment_generate', $1::uuid, $2, $3)`,
		attemptID, "payment_generate:"+attemptID, params.Now); err != nil {
		return Reservation{}, fmt.Errorf("simpan job QR: %w", err)
	}

	// 9. Simpan hasil idempoten supaya retry mengembalikan reservasi yang sama.
	if _, err := tx.Exec(ctx, `UPDATE idempotency_keys
		SET resource_type = 'reservation', resource_id = $4::uuid, response = $5
		WHERE owner_id = $1::uuid AND operation = 'create_reservation' AND key = $2 AND request_hash = $3`,
		params.SessionID, params.IdempotencyKey, params.RequestHash, reservationID,
		[]byte("{\"reservationId\":\""+reservationID+"\"}")); err != nil {
		return Reservation{}, fmt.Errorf("simpan hasil idempotency: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return Reservation{}, fmt.Errorf("commit reservasi: %w", err)
	}

	return Reservation{
		ID: reservationID, Code: params.Code, Status: StatusAwaitingPayment,
		Start: params.Quote.Start, End: params.Quote.End,
		RoomPreference: params.Quote.Request.RoomPreference,
		GuestCount:     params.Quote.Request.GuestCount,
		TableLayout:    params.Quote.Request.TableLayout,
		Purpose:        params.Quote.Request.Purpose,
		Customer:       params.Quote.Request.Customer,
		Notes:          params.Quote.Request.Notes,
		Items:          params.Quote.Lines, Package: params.Quote.Package,
		Total: params.Quote.Total, Currency: params.Quote.Currency,
		Payment:     PaymentState{Status: PaymentQueued, ExpiresAt: params.PaymentDeadline, AttemptID: attemptID},
		EmailStatus: "disabled", ServerTime: params.Now, Version: version,
	}, nil
}

// replayIdempotent mengembalikan reservasi yang sudah dibuat untuk kunci yang
// sama, atau menolak bila payload-nya berbeda.
func (s *PostgresStore) replayIdempotent(ctx context.Context, tx pgx.Tx, params CreateParams) (Reservation, error) {
	var (
		storedHash []byte
		resourceID *string
	)
	if err := tx.QueryRow(ctx, `SELECT request_hash, resource_id::text FROM idempotency_keys
		WHERE owner_id = $1::uuid AND operation = 'create_reservation' AND key = $2`,
		params.SessionID, params.IdempotencyKey).Scan(&storedHash, &resourceID); err != nil {
		return Reservation{}, fmt.Errorf("baca idempotency: %w", err)
	}
	if !bytes.Equal(storedHash, params.RequestHash) {
		return Reservation{}, ErrIdempotencyMismatch
	}
	if resourceID == nil {
		return Reservation{}, fmt.Errorf("idempotency tercatat tanpa reservasi")
	}
	res, err := s.getReservationTx(ctx, tx, *resourceID, &params.SessionID, params.Now)
	if err != nil {
		return Reservation{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Reservation{}, fmt.Errorf("commit replay: %w", err)
	}
	return res, nil
}

func (s *PostgresStore) GetReservation(ctx context.Context, id, sessionID string, now time.Time) (Reservation, error) {
	return s.getReservationTx(ctx, s.pool, id, &sessionID, now)
}

// GetReservationByID membaca reservasi tanpa batas sesi. Hanya untuk staf:
// pemanggil wajib sudah memeriksa otorisasi.
func (s *PostgresStore) GetReservationByID(ctx context.Context, id string, now time.Time) (Reservation, error) {
	return s.getReservationTx(ctx, s.pool, id, nil, now)
}

// queryer memungkinkan pembacaan yang sama dipakai pool maupun transaksi.
type queryer interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

func (s *PostgresStore) getReservationTx(ctx context.Context, q queryer, id string, sessionID *string, now time.Time) (Reservation, error) {
	var (
		res         Reservation
		packageRaw  []byte
		paymentID   *string
		payStatus   *string
		checkoutURL *string
		payExpires  *time.Time
		paidAt      *time.Time
		emailStatus *string
	)
	err := q.QueryRow(ctx, `SELECT r.id::text, r.code, r.status, r.start_at, r.end_at,
			r.room_preference, r.guest_count, r.table_layout, r.purpose,
			r.customer_name, r.customer_email, r.customer_phone,
			COALESCE(r.customer_organization, ''), COALESCE(r.notes, ''),
			r.total, r.currency, r.version, r.package_snapshot,
			p.id::text, p.status, p.checkout_url, p.expires_at, p.paid_at,
			(SELECT n.status FROM notifications n
			 WHERE n.reservation_id = r.id AND n.recipient_kind = 'customer'
			 ORDER BY n.created_at DESC LIMIT 1)
		FROM reservations r
		LEFT JOIN payment_attempts p ON p.reservation_id = r.id
		WHERE r.id = $1::uuid AND ($2::uuid IS NULL OR r.session_id = $2::uuid)`, id, sessionID).
		Scan(&res.ID, &res.Code, &res.Status, &res.Start, &res.End,
			&res.RoomPreference, &res.GuestCount, &res.TableLayout, &res.Purpose,
			&res.Customer.Name, &res.Customer.Email, &res.Customer.Phone,
			&res.Customer.Organization, &res.Notes,
			&res.Total, &res.Currency, &res.Version, &packageRaw,
			&paymentID, &payStatus, &checkoutURL, &payExpires, &paidAt, &emailStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return Reservation{}, ErrNotFound
	}
	if err != nil {
		return Reservation{}, fmt.Errorf("baca reservasi: %w", err)
	}

	if res.Package, err = decodePackage(packageRaw); err != nil {
		return Reservation{}, err
	}
	if payStatus != nil {
		res.Payment.Status = *payStatus
		if checkoutURL != nil {
			res.Payment.CheckoutURL = *checkoutURL
		}
		if payExpires != nil {
			res.Payment.ExpiresAt = *payExpires
		}
		res.Payment.PaidAt = paidAt
		if paymentID != nil {
			res.Payment.AttemptID = *paymentID
		}
	}
	res.EmailStatus = "disabled"
	if emailStatus != nil {
		res.EmailStatus = *emailStatus
	}
	res.ServerTime = now

	itemRows, err := q.Query(ctx, `SELECT item_id, name, selection, quantity, included_quantity,
			charged_quantity, unit_price, line_total
		FROM reservation_items WHERE reservation_id = $1::uuid ORDER BY selection, name`, res.ID)
	if err != nil {
		return Reservation{}, fmt.Errorf("baca item reservasi: %w", err)
	}
	defer itemRows.Close()
	for itemRows.Next() {
		var l Line
		if err := itemRows.Scan(&l.ItemID, &l.Name, &l.Selection, &l.Quantity,
			&l.IncludedQuantity, &l.ChargedQuantity, &l.UnitPrice, &l.LineTotal); err != nil {
			return Reservation{}, fmt.Errorf("scan item reservasi: %w", err)
		}
		res.Items = append(res.Items, l)
	}
	if err := itemRows.Err(); err != nil {
		return Reservation{}, fmt.Errorf("iterasi item reservasi: %w", err)
	}
	return res, nil
}

func (s *PostgresStore) ListReservations(ctx context.Context, sessionID string) ([]ReservationSummary, error) {
	rows, err := s.pool.Query(ctx, `SELECT r.id::text, r.code, r.status, r.start_at, r.end_at,
			r.total, r.currency, COALESCE(p.status, '')
		FROM reservations r
		LEFT JOIN payment_attempts p ON p.reservation_id = r.id
		WHERE r.session_id = $1::uuid
		ORDER BY r.created_at DESC
		LIMIT 100`, sessionID)
	if err != nil {
		return nil, fmt.Errorf("daftar reservasi: %w", err)
	}
	defer rows.Close()
	out := make([]ReservationSummary, 0, 8)
	for rows.Next() {
		var s ReservationSummary
		if err := rows.Scan(&s.ID, &s.Code, &s.Status, &s.Start, &s.End,
			&s.Total, &s.Currency, &s.PaymentStatus); err != nil {
			return nil, fmt.Errorf("scan reservasi: %w", err)
		}
		out = append(out, s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi reservasi: %w", err)
	}
	return out, nil
}

func isUniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23505" {
		return false
	}
	return constraint == "" || pgErr.ConstraintName == constraint
}

func isExclusionViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23P01"
}

// isLockTimeout menandai kontensi klaim yang melewati lock_timeout. Slot
// memang sedang dipakai transaksi lain, jadi jawabannya sama: tidak tersedia.
func isLockTimeout(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "55P03"
}
