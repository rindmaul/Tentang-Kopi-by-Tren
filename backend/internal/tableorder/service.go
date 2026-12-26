package tableorder

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/staticqris"
)

const (
	defaultPaymentMinutes = 30
	defaultCashierTTL     = 3 * time.Hour
	idempotencyOperation  = "create_table_order"
)

// Service menyatukan aturan pesanan meja, jam bisnis, dan PostgreSQL.
type Service struct {
	Pool     *pgxpool.Pool
	Clock    func() time.Time
	Location *time.Location
	// PaymentMinutes adalah batas bayar QRIS sebelum pelanggan mengklaim.
	PaymentMinutes int
	// Enabled adalah sakelar pemesanan dari meja.
	Enabled bool
	// QRIS adalah QRIS statis kafe dari pengaturan server; nil berarti
	// pelanggan tidak memakai fallback statis. Hanya dipertahankan untuk
	// kompatibilitas data/tes lama.
	QRIS *staticqris.Code
	// QRISEnabled menandakan DOKU Checkout aktif untuk pesanan QRIS baru.
	// Bila true, setiap pesanan QRIS membuat payment attempt DOKU dan tidak
	// memakai QRIS statis.
	QRISEnabled bool
	// CashierTTL adalah batas menunggu pembayaran di kasir.
	CashierTTL time.Duration
}

// New membuat service dengan nilai bawaan yang aman untuk development.
func New(pool *pgxpool.Pool, clock func() time.Time) (*Service, error) {
	loc, err := reservation.LoadLocation()
	if err != nil {
		return nil, err
	}
	if clock == nil {
		clock = time.Now
	}
	return &Service{
		Pool:           pool,
		Clock:          clock,
		Location:       loc,
		PaymentMinutes: defaultPaymentMinutes,
		Enabled:        true,
		CashierTTL:     defaultCashierTTL,
	}, nil
}

// TableInfo adalah data yang dibutuhkan halaman pesan satu meja.
type TableInfo struct {
	Table          Table
	State          OpenState
	Enabled        bool
	QRISEnabled    bool
	PaymentMinutes int
	AddOns         map[string][]string
	ServerTime     time.Time
}

// Info membaca meja dari token QR beserta status buka dan aturan tambahan.
func (s *Service) Info(ctx context.Context, token string) (TableInfo, error) {
	if !ValidToken(token) {
		return TableInfo{}, ErrTableNotFound
	}
	now := s.Clock()
	table, err := s.tableByToken(ctx, token)
	if err != nil {
		return TableInfo{}, err
	}
	state, err := s.openState(ctx, now)
	if err != nil {
		return TableInfo{}, err
	}
	items, err := s.loadItems(ctx, nil)
	if err != nil {
		return TableInfo{}, err
	}
	return TableInfo{
		Table:          table,
		State:          state,
		Enabled:        s.Enabled,
		QRISEnabled:    s.QRISEnabled || s.QRIS != nil,
		PaymentMinutes: s.PaymentMinutes,
		AddOns:         AddOnRulesFor(items),
		ServerTime:     now,
	}, nil
}

// Create membuat pesanan untuk satu meja.
//
// Harga, ketersediaan, dan nomor meja ditentukan di sini. Retry dengan kunci
// idempotency yang sama mengembalikan pesanan lama.
func (s *Service) Create(ctx context.Context, sessionID, idempotencyKey string, input CreateInput) (Order, error) {
	if idempotencyKey == "" || len(idempotencyKey) > 128 {
		return Order{}, ErrIdempotencyKey
	}
	if !s.Enabled {
		return Order{}, ErrOrderingDisabled
	}
	in, verr := normalizeInput(input)
	if verr != nil {
		return Order{}, verr
	}
	if !ValidToken(in.TableToken) {
		return Order{}, ErrTableNotFound
	}
	hash := RequestHash(in)
	now := s.Clock()

	// Retry dengan kunci yang sama harus mengembalikan pesanan lama, bahkan
	// ketika kedai sudah tutup atau harga berubah setelah percobaan pertama.
	if replay, found, err := s.replay(ctx, sessionID, idempotencyKey, hash, now); err != nil {
		return Order{}, err
	} else if found {
		return replay, nil
	}

	table, err := s.tableByToken(ctx, in.TableToken)
	if err != nil {
		return Order{}, err
	}
	state, err := s.openState(ctx, now)
	if err != nil {
		return Order{}, err
	}
	if !state.Open {
		return Order{}, &ClosedError{Open: state.Opens, Close: state.Close}
	}
	if in.PaymentMethod == MethodQRIS && !s.QRISEnabled && s.QRIS == nil {
		return Order{}, ErrPaymentUnavailable
	}

	items, err := s.loadItems(ctx, referencedItems(in.Lines))
	if err != nil {
		return Order{}, err
	}
	lines, total, verr := price(in.Lines, items)
	if verr != nil {
		return Order{}, verr
	}
	if total != in.ExpectedTotal {
		return Order{}, &PriceChangedError{Total: total}
	}

	params := createParams{
		sessionID: sessionID, key: idempotencyKey, hash: hash, table: table,
		name: in.CustomerName, method: in.PaymentMethod, lines: lines, total: total,
		now: now, businessDate: now.In(s.Location).Format("2006-01-02"),
		deadline: now.Add(time.Duration(s.PaymentMinutes) * time.Minute),
	}

	// Nomor harian memakai satu baris penghitung, jadi lonjakan pesanan bisa
	// saling menunggu. Kontensi itu dicoba ulang, bukan dilempar ke pelanggan.
	var lastErr error
	for attempt := 0; attempt < 4; attempt++ {
		order, err := s.insert(ctx, params)
		if err == nil || !isRetryable(err) {
			return order, err
		}
		lastErr = err
		select {
		case <-ctx.Done():
			return Order{}, ctx.Err()
		case <-time.After(time.Duration(25*(attempt+1)) * time.Millisecond):
		}
	}
	return Order{}, lastErr
}

type createParams struct {
	sessionID    string
	key          string
	hash         []byte
	table        Table
	name         string
	method       string
	lines        []Line
	total        int64
	now          time.Time
	businessDate string
	deadline     time.Time
}

// insert menjalankan seluruh pembuatan pesanan dalam satu transaksi.
func (s *Service) insert(ctx context.Context, p createParams) (Order, error) {
	tx, err := s.Pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return Order{}, fmt.Errorf("mulai transaksi pesanan: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// 1. Klaim kunci idempotency supaya dua request kembar tidak sama-sama
	//    membuat pesanan.
	var claimed []byte
	err = tx.QueryRow(ctx, `
		INSERT INTO idempotency_keys (owner_id, operation, key, request_hash)
		VALUES ($1::uuid, $2, $3, $4)
		ON CONFLICT (owner_id, operation, key) DO NOTHING
		RETURNING request_hash`, p.sessionID, idempotencyOperation, p.key, p.hash).Scan(&claimed)
	if errors.Is(err, pgx.ErrNoRows) {
		return s.replayTx(ctx, tx, p)
	}
	if err != nil {
		return Order{}, fmt.Errorf("simpan idempotency: %w", err)
	}

	// 2. Kunci meja: batas pesanan per meja dan status aktif dibaca di sini.
	var active bool
	err = tx.QueryRow(ctx, `SELECT active FROM dining_tables WHERE id = $1::uuid FOR UPDATE`,
		p.table.ID).Scan(&active)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !active) {
		return Order{}, ErrTableNotFound
	}
	if err != nil {
		return Order{}, fmt.Errorf("kunci meja: %w", err)
	}

	// 3. Batas jumlah, supaya satu sesi atau satu meja tidak membanjiri dapur.
	var openBySession, recentByTable int
	if err := tx.QueryRow(ctx, `
		SELECT (SELECT count(*) FROM table_orders
		        WHERE session_id = $1::uuid
		          AND status IN ('awaiting_payment', 'awaiting_cashier', 'payment_review')),
		       (SELECT count(*) FROM table_orders
		        WHERE table_id = $2::uuid AND created_at > now() - make_interval(secs => $3)
		          AND status NOT IN ('cancelled', 'expired'))`,
		p.sessionID, p.table.ID, TableWindow.Seconds()).Scan(&openBySession, &recentByTable); err != nil {
		return Order{}, fmt.Errorf("hitung batas pesanan: %w", err)
	}
	if openBySession >= MaxOpenPerSession || recentByTable >= MaxPerTable {
		return Order{}, ErrRateLimited
	}

	// 4. Nomor pesanan harian.
	var orderNo int
	if err := tx.QueryRow(ctx, `
		INSERT INTO table_order_counters (business_date, last_no) VALUES ($1::date, 1)
		ON CONFLICT (business_date) DO UPDATE SET last_no = table_order_counters.last_no + 1
		RETURNING last_no`, p.businessDate).Scan(&orderNo); err != nil {
		return Order{}, fmt.Errorf("nomor pesanan: %w", err)
	}

	// 5. Pesanan dan barisnya.
	status := StatusAwaitingCashier
	var deadline *time.Time
	if p.method == MethodQRIS {
		status = StatusAwaitingPayment
		deadline = &p.deadline
	}
	var orderID string
	err = tx.QueryRow(ctx, `
		INSERT INTO table_orders
			(business_date, order_no, table_id, session_id, customer_name, payment_method,
			 status, total, payment_deadline)
		VALUES ($1::date, $2, $3::uuid, $4::uuid, $5, $6, $7, $8, $9)
		RETURNING id::text`,
		p.businessDate, orderNo, p.table.ID, p.sessionID, p.name, p.method,
		status, p.total, deadline).Scan(&orderID)
	if err != nil {
		if isUniqueViolation(err, "table_orders_satu_qris_belum_bayar") {
			return Order{}, ErrPendingPaymentExists
		}
		return Order{}, fmt.Errorf("simpan pesanan: %w", err)
	}
	for i, line := range p.lines {
		addOns, err := json.Marshal(line.AddOns)
		if err != nil {
			return Order{}, fmt.Errorf("encode tambahan: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO table_order_items
				(order_id, line_no, item_id, name, serving, quantity, base_price, unit_price,
				 line_total, add_ons, note)
			VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
			orderID, i+1, line.ItemID, line.Name, line.Serving, line.Quantity, line.BasePrice,
			line.UnitPrice, line.LineTotal, addOns, line.Note); err != nil {
			return Order{}, fmt.Errorf("simpan baris pesanan: %w", err)
		}
	}

	// 5b. Pesanan QRIS baru memakai DOKU Checkout: simpan payment attempt dan
	// antrekan job pembuatan halaman Checkout. QRIS statis hanya fallback lama.
	if p.method == MethodQRIS && s.QRISEnabled {
		merchantRef := fmt.Sprintf("PAY-TO-%s-%03d",
			strings.ReplaceAll(p.businessDate, "-", ""), orderNo)
		var attemptID string
		if err := tx.QueryRow(ctx, `
			INSERT INTO payment_attempts
				(table_order_id, merchant_reference, amount, status, expires_at, payment_product)
			VALUES ($1::uuid, $2, $3, 'queued', $4, 'doku_checkout_qris')
			RETURNING id::text`,
			orderID, merchantRef, p.total, p.deadline).Scan(&attemptID); err != nil {
			return Order{}, fmt.Errorf("simpan payment attempt pesanan meja: %w", err)
		}
		if _, err := tx.Exec(ctx, `INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
			VALUES ('payment_generate', $1::uuid, $2, $3)`,
			attemptID, "payment_generate:"+attemptID, p.now); err != nil {
			return Order{}, fmt.Errorf("simpan job Checkout pesanan meja: %w", err)
		}
	}

	// 6. Simpan hasil idempoten supaya retry mengembalikan pesanan yang sama.
	if _, err := tx.Exec(ctx, `
		UPDATE idempotency_keys SET resource_type = 'table_order', resource_id = $4::uuid
		WHERE owner_id = $1::uuid AND operation = $2 AND key = $3`,
		p.sessionID, idempotencyOperation, p.key, orderID); err != nil {
		return Order{}, fmt.Errorf("simpan hasil idempotency: %w", err)
	}

	order, err := s.readOne(ctx, tx, orderID, nil, p.now)
	if err != nil {
		return Order{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Order{}, fmt.Errorf("commit pesanan: %w", err)
	}
	return order, nil
}

// replay mencari pesanan yang pernah dibuat dengan kunci yang sama.
func (s *Service) replay(ctx context.Context, sessionID, key string, hash []byte, now time.Time) (Order, bool, error) {
	var (
		storedHash []byte
		resourceID *string
	)
	err := s.Pool.QueryRow(ctx, `
		SELECT request_hash, resource_id::text FROM idempotency_keys
		WHERE owner_id = $1::uuid AND operation = $2 AND key = $3`,
		sessionID, idempotencyOperation, key).Scan(&storedHash, &resourceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Order{}, false, nil
	}
	if err != nil {
		return Order{}, false, fmt.Errorf("baca idempotency: %w", err)
	}
	if !bytes.Equal(storedHash, hash) {
		return Order{}, false, ErrIdempotencyMismatch
	}
	if resourceID == nil {
		return Order{}, false, nil
	}
	order, err := s.readOne(ctx, s.Pool, *resourceID, &sessionID, now)
	if err != nil {
		return Order{}, false, err
	}
	return order, true, nil
}

// replayTx dipakai saat percobaan kembar kalah klaim idempotency.
func (s *Service) replayTx(ctx context.Context, tx pgx.Tx, p createParams) (Order, error) {
	var (
		storedHash []byte
		resourceID *string
	)
	if err := tx.QueryRow(ctx, `
		SELECT request_hash, resource_id::text FROM idempotency_keys
		WHERE owner_id = $1::uuid AND operation = $2 AND key = $3`,
		p.sessionID, idempotencyOperation, p.key).Scan(&storedHash, &resourceID); err != nil {
		return Order{}, fmt.Errorf("baca idempotency: %w", err)
	}
	if !bytes.Equal(storedHash, p.hash) {
		return Order{}, ErrIdempotencyMismatch
	}
	if resourceID == nil {
		return Order{}, fmt.Errorf("idempotency tercatat tanpa pesanan")
	}
	return s.readOne(ctx, tx, *resourceID, &p.sessionID, p.now)
}

// Get membaca pesanan milik sesi tamu. Pesanan sesi lain dijawab tidak ada.
func (s *Service) Get(ctx context.Context, id, sessionID string) (Order, error) {
	return s.readOne(ctx, s.Pool, id, &sessionID, s.Clock())
}

// ListForSession mengembalikan pesanan sesi ini dari satu meja pada hari bisnis
// yang sedang berjalan, terbaru dulu.
func (s *Service) ListForSession(ctx context.Context, sessionID, token string) ([]Order, error) {
	if !ValidToken(token) {
		return nil, ErrTableNotFound
	}
	table, err := s.tableByToken(ctx, token)
	if err != nil {
		return nil, err
	}
	now := s.Clock()
	return s.readMany(ctx, `
		WHERE o.session_id = $1::uuid AND o.table_id = $2::uuid AND o.business_date = $3::date
		ORDER BY o.created_at DESC
		LIMIT 20`, now, sessionID, table.ID, now.In(s.Location).Format("2006-01-02"))
}

// Cancel membatalkan pesanan yang belum dibayar atas permintaan pelanggan.
//
// Pesanan yang sudah lunas tidak bisa dibatalkan sendiri: uangnya harus
// dikembalikan staf, jadi alurnya lewat layar kasir. Begitu pula QRIS yang
// pernah diklaim sudah dibayar: uangnya mungkin sudah masuk walau kasir belum
// menemukannya, jadi keputusannya ada di staf.
func (s *Service) Cancel(ctx context.Context, id, sessionID string) (Order, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return Order{}, fmt.Errorf("mulai transaksi batal: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		status    string
		claimedAt *time.Time
	)
	err = tx.QueryRow(ctx, `
		SELECT status, payment_claimed_at FROM table_orders
		WHERE id = $1::uuid AND session_id = $2::uuid FOR UPDATE`, id, sessionID).Scan(&status, &claimedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Order{}, ErrOrderNotFound
	}
	if err != nil {
		return Order{}, fmt.Errorf("baca pesanan: %w", err)
	}
	cancellable := status == StatusAwaitingCashier ||
		(status == StatusAwaitingPayment && claimedAt == nil)
	if !cancellable {
		return Order{}, ErrInvalidState
	}
	if err := cancelTx(ctx, tx, id, "dibatalkan pelanggan", false); err != nil {
		return Order{}, err
	}
	if err := audit(ctx, tx, "guest", "table_order_cancelled", id, "dibatalkan pelanggan",
		map[string]any{"status": status}, map[string]any{"status": StatusCancelled}); err != nil {
		return Order{}, err
	}
	order, err := s.readOne(ctx, tx, id, &sessionID, s.Clock())
	if err != nil {
		return Order{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Order{}, fmt.Errorf("commit batal: %w", err)
	}
	return order, nil
}

// cancelTx menandai pesanan batal.
func cancelTx(ctx context.Context, tx pgx.Tx, id, reason string, refund bool) error {
	if _, err := tx.Exec(ctx, `
		UPDATE table_orders
		SET status = 'cancelled', cancelled_at = now(), cancel_reason = $2,
		    refund_required = $3, version = version + 1
		WHERE id = $1::uuid`, id, reason, refund); err != nil {
		return fmt.Errorf("batalkan pesanan: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE payment_attempts SET status = 'expired', updated_at = now()
		WHERE table_order_id = $1::uuid AND status NOT IN ('paid', 'failed', 'expired')`, id); err != nil {
		return fmt.Errorf("akhiri payment attempt pesanan: %w", err)
	}
	return nil
}

// ClaimPayment mencatat bahwa pelanggan sudah membayar lewat QRIS statis.
//
// Klaim tidak membuat pesanan lunas: pesanan pindah ke jalur cek kasir dan
// baru masuk ke barista setelah staf melihat uangnya. Klaim kedua selama
// masih dicek, atau setelah lunas, tidak mengubah apa pun supaya ketukan
// ganda aman.
func (s *Service) ClaimPayment(ctx context.Context, id, sessionID string) (Order, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return Order{}, fmt.Errorf("mulai transaksi klaim: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var status, method string
	var paidAt *time.Time
	err = tx.QueryRow(ctx, `
		SELECT status, payment_method, paid_at FROM table_orders
		WHERE id = $1::uuid AND session_id = $2::uuid FOR UPDATE`, id, sessionID).
		Scan(&status, &method, &paidAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Order{}, ErrOrderNotFound
	}
	if err != nil {
		return Order{}, fmt.Errorf("baca pesanan: %w", err)
	}
	if method != MethodQRIS {
		return Order{}, ErrInvalidState
	}
	var hasDokuPayment bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS (SELECT 1 FROM payment_attempts WHERE table_order_id = $1::uuid)`, id).
		Scan(&hasDokuPayment); err != nil {
		return Order{}, fmt.Errorf("cek payment attempt DOKU: %w", err)
	}
	if hasDokuPayment {
		// Pesanan QRIS DOKU dikonfirmasi webhook/rekonsiliasi, bukan klaim
		// manual "Saya sudah bayar".
		return Order{}, ErrInvalidState
	}
	switch {
	case status == StatusAwaitingPayment:
		if _, err := tx.Exec(ctx, `
			UPDATE table_orders
			SET status = 'payment_review', payment_claimed_at = now(), version = version + 1
			WHERE id = $1::uuid`, id); err != nil {
			return Order{}, fmt.Errorf("catat klaim bayar: %w", err)
		}
		if err := audit(ctx, tx, "guest", "table_order_payment_claimed", id, "",
			map[string]any{"status": status}, map[string]any{"status": StatusPaymentReview}); err != nil {
			return Order{}, err
		}
	case status == StatusPaymentReview, paidAt != nil:
		// Sudah diklaim atau sudah lunas.
	default:
		return Order{}, ErrInvalidState
	}
	order, err := s.readOne(ctx, tx, id, &sessionID, s.Clock())
	if err != nil {
		return Order{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Order{}, fmt.Errorf("commit klaim: %w", err)
	}
	return order, nil
}

// ExpireUnpaid mengakhiri pesanan kasir yang tidak kunjung dibayar dan pesanan
// QRIS yang melewati batas bayar tanpa pernah diklaim. QRIS yang pernah
// diklaim tidak pernah berakhir sendiri: uangnya mungkin sudah masuk, jadi
// staf yang memutuskan.
func (s *Service) ExpireUnpaid(ctx context.Context, limit int) (int, error) {
	if limit <= 0 {
		limit = 50
	}
	ttl := s.CashierTTL
	if ttl <= 0 {
		ttl = defaultCashierTTL
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return 0, fmt.Errorf("mulai transaksi kedaluwarsa: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	rows, err := tx.Query(ctx, `
		SELECT id::text, status FROM table_orders
		WHERE (status = 'awaiting_cashier' AND created_at < now() - make_interval(secs => $1))
		   OR (status = 'awaiting_payment' AND payment_claimed_at IS NULL
		       AND payment_deadline < now())
		ORDER BY created_at
		LIMIT $2
		FOR UPDATE SKIP LOCKED`, ttl.Seconds(), limit)
	if err != nil {
		return 0, fmt.Errorf("cari pesanan kedaluwarsa: %w", err)
	}
	type due struct{ id, status string }
	var list []due
	for rows.Next() {
		var d due
		if err := rows.Scan(&d.id, &d.status); err != nil {
			rows.Close()
			return 0, fmt.Errorf("baca pesanan kedaluwarsa: %w", err)
		}
		list = append(list, d)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, fmt.Errorf("iterasi pesanan kedaluwarsa: %w", err)
	}
	for _, d := range list {
		if _, err := tx.Exec(ctx, `
			UPDATE table_orders SET status = 'expired', version = version + 1
			WHERE id = $1::uuid AND status = $2`, d.id, d.status); err != nil {
			return 0, fmt.Errorf("akhiri pesanan: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts SET status = 'expired', updated_at = now()
			WHERE table_order_id = $1::uuid AND status NOT IN ('paid', 'failed', 'expired')`, d.id); err != nil {
			return 0, fmt.Errorf("akhiri payment attempt pesanan: %w", err)
		}
		reason := "tidak dibayar di kasir"
		if d.status == StatusAwaitingPayment {
			reason = "QRIS tidak dibayar sampai batas waktu"
		}
		if err := audit(ctx, tx, "system", "table_order_expired", d.id, reason,
			map[string]any{"status": d.status}, map[string]any{"status": StatusExpired}); err != nil {
			return 0, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return len(list), nil
}

// audit menulis jejak dalam transaksi yang sama dengan perubahan datanya.
func audit(ctx context.Context, tx pgx.Tx, actor, action, entityID, reason string, before, after any) error {
	encode := func(v any) ([]byte, error) {
		if v == nil {
			return nil, nil
		}
		return json.Marshal(v)
	}
	beforeJSON, err := encode(before)
	if err != nil {
		return err
	}
	afterJSON, err := encode(after)
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_log (actor, action, entity_type, entity_id, before, after, reason)
		VALUES ($1, $2, 'table_order', $3, $4, $5, NULLIF($6, ''))`,
		actor, action, entityID, beforeJSON, afterJSON, reason); err != nil {
		return fmt.Errorf("tulis audit: %w", err)
	}
	return nil
}

func isUniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint
}

// isRetryable menandai kontensi sementara: lock_timeout, deadlock, dan
// serialization failure.
func isRetryable(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return false
	}
	switch pgErr.Code {
	case "55P03", "40P01", "40001":
		return true
	}
	return false
}
