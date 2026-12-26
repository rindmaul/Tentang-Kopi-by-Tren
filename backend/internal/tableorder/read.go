package tableorder

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// queryer memungkinkan pembacaan yang sama dipakai pool maupun transaksi.
type queryer interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

const orderColumns = `
	SELECT o.id::text, o.order_no, o.business_date::text, t.number, t.area,
	       o.customer_name, o.payment_method, o.status, o.total, o.currency,
	       o.payment_deadline, o.payment_claimed_at, o.payment_missing_at,
	       o.paid_at, COALESCE(o.paid_by, ''),
	       o.queued_at, o.preparing_at, o.delivering_at, o.completed_at, o.cancelled_at,
	       COALESCE(o.cancel_reason, ''), o.refund_required, o.refunded_at,
	       COALESCE(o.refund_reference, ''), o.version, o.created_at
	FROM table_orders o
	JOIN dining_tables t ON t.id = o.table_id
`

func scanOrder(row pgx.Row, now time.Time) (Order, error) {
	var o Order
	err := row.Scan(&o.ID, &o.OrderNo, &o.BusinessDate, &o.TableNumber, &o.TableArea,
		&o.CustomerName, &o.PaymentMethod, &o.Status, &o.Total, &o.Currency,
		&o.PaymentDeadline, &o.ClaimedAt, &o.MissingAt,
		&o.PaidAt, &o.PaidBy,
		&o.QueuedAt, &o.PreparingAt, &o.DeliveringAt, &o.CompletedAt, &o.CancelledAt,
		&o.CancelReason, &o.RefundRequired, &o.RefundedAt,
		&o.RefundReference, &o.Version, &o.CreatedAt)
	if err != nil {
		return Order{}, err
	}
	o.ServerTime = now
	return o, nil
}

// paymentAttempt adalah ringkasan payment attempt DOKU milik satu pesanan.
type paymentAttempt struct {
	Status      string
	CheckoutURL string
	ExpiresAt   *time.Time
	PaidAt      *time.Time
}

// loadPaymentAttempts membaca payment attempt DOKU untuk sekumpulan pesanan.
// Pesanan kasir/lama tidak memiliki attempt sehingga tidak masuk map.
func loadPaymentAttempts(ctx context.Context, q queryer, orders []Order) (map[string]paymentAttempt, error) {
	out := make(map[string]paymentAttempt)
	if len(orders) == 0 {
		return out, nil
	}
	ids := make([]string, len(orders))
	for i, o := range orders {
		ids[i] = o.ID
	}
	rows, err := q.Query(ctx, `
		SELECT table_order_id::text, status, COALESCE(checkout_url, ''), expires_at, paid_at
		FROM payment_attempts
		WHERE table_order_id = ANY($1::uuid[])`, ids)
	if err != nil {
		return nil, fmt.Errorf("baca payment attempt pesanan meja: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var (
			orderID string
			a       paymentAttempt
		)
		if err := rows.Scan(&orderID, &a.Status, &a.CheckoutURL, &a.ExpiresAt, &a.PaidAt); err != nil {
			return nil, fmt.Errorf("scan payment attempt pesanan meja: %w", err)
		}
		out[orderID] = a
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi payment attempt pesanan meja: %w", err)
	}
	return out, nil
}

// paymentState menurunkan keadaan pembayaran dari payment attempt DOKU atau,
// untuk baris lama, dari kolom QRIS statis.
func (s *Service) paymentState(o Order, attempt *paymentAttempt) *PaymentState {
	if o.PaymentMethod != MethodQRIS {
		return nil
	}
	if attempt != nil {
		p := &PaymentState{
			Provider: ProviderDoku, ClaimedAt: o.ClaimedAt, MissingAt: o.MissingAt,
			PaidAt: attempt.PaidAt,
		}
		if p.PaidAt == nil {
			p.PaidAt = o.PaidAt
		}
		switch {
		case o.PaidAt != nil:
			p.State = QRISPaid
		case o.Status == StatusCancelled:
			p.State = QRISClosed
		case o.Status == StatusExpired:
			p.State = DokuExpired
		case o.Status == StatusAwaitingPayment:
			switch attempt.Status {
			case "queued", "creating":
				p.State = DokuPreparing
				p.ExpiresAt = attempt.ExpiresAt
			case "pending":
				p.State = DokuPending
				p.ExpiresAt = attempt.ExpiresAt
				p.CheckoutURL = attempt.CheckoutURL
			case "unknown":
				p.State = DokuUnknown
				p.ExpiresAt = attempt.ExpiresAt
			case "failed":
				p.State = DokuFailed
				p.ExpiresAt = attempt.ExpiresAt
			case "paid":
				p.State = QRISPaid
			case "expired":
				p.State = DokuExpired
			default:
				p.State = QRISClosed
			}
		case o.Status == StatusPaymentReview:
			// Pembayaran telat/mismatch sudah masuk; kasir yang memutuskan.
			p.State = QRISPaid
		default:
			p.State = QRISClosed
		}
		return p
	}

	// Fallback kompatibilitas untuk baris QRIS statis lama.
	p := &PaymentState{
		Provider: ProviderStatic, ClaimedAt: o.ClaimedAt, MissingAt: o.MissingAt, PaidAt: o.PaidAt,
	}
	switch {
	case o.PaidAt != nil:
		p.State = QRISPaid
	case o.Status == StatusPaymentReview:
		p.State = QRISClaimed
	case o.Status == StatusAwaitingPayment && o.MissingAt != nil:
		p.State = QRISMissing
	case o.Status == StatusAwaitingPayment:
		p.State = QRISUnpaid
		if o.ClaimedAt == nil {
			p.ExpiresAt = o.PaymentDeadline
		}
	default:
		p.State = QRISClosed
	}
	if s.QRIS != nil {
		p.MerchantName = s.QRIS.MerchantName
		if o.Status == StatusAwaitingPayment {
			p.QRContent = s.QRIS.Payload
		}
	}
	if s.QRIS == nil && s.QRISEnabled {
		// DOKU aktif tetapi attempt tidak ditemukan: jangan menampilkan QRIS
		// statis; tandai gagal agar pelanggan bisa memilih kasir/membatalkan.
		p.Provider = ProviderDoku
		if o.Status == StatusAwaitingPayment {
			p.State = DokuFailed
		} else if o.PaidAt != nil {
			p.State = QRISPaid
		} else {
			p.State = QRISClosed
		}
	}
	return p
}

// readOne membaca satu pesanan. sessionID nil hanya dipakai jalur staf yang
// sudah diotorisasi.
func (s *Service) readOne(ctx context.Context, q queryer, id string, sessionID *string, now time.Time) (Order, error) {
	order, err := scanOrder(q.QueryRow(ctx, orderColumns+`
		WHERE o.id = $1::uuid AND ($2::uuid IS NULL OR o.session_id = $2::uuid)`, id, sessionID), now)
	if errors.Is(err, pgx.ErrNoRows) {
		return Order{}, ErrOrderNotFound
	}
	if err != nil {
		return Order{}, fmt.Errorf("baca pesanan: %w", err)
	}
	orders := []Order{order}
	attempts, err := loadPaymentAttempts(ctx, q, orders)
	if err != nil {
		return Order{}, err
	}
	var attempt *paymentAttempt
	if a, ok := attempts[order.ID]; ok {
		attempt = &a
	}
	orders[0].Payment = s.paymentState(orders[0], attempt)
	if err := loadLines(ctx, q, orders); err != nil {
		return Order{}, err
	}
	return orders[0], nil
}

// readMany membaca daftar pesanan beserta barisnya tanpa query per pesanan.
func (s *Service) readMany(ctx context.Context, where string, now time.Time, args ...any) ([]Order, error) {
	rows, err := s.Pool.Query(ctx, orderColumns+where, args...)
	if err != nil {
		return nil, fmt.Errorf("daftar pesanan: %w", err)
	}
	orders := make([]Order, 0, 16)
	for rows.Next() {
		order, err := scanOrder(rows, now)
		if err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan pesanan: %w", err)
		}
		orders = append(orders, order)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi pesanan: %w", err)
	}
	attempts, err := loadPaymentAttempts(ctx, s.Pool, orders)
	if err != nil {
		return nil, err
	}
	for i := range orders {
		var attempt *paymentAttempt
		if a, ok := attempts[orders[i].ID]; ok {
			attempt = &a
		}
		orders[i].Payment = s.paymentState(orders[i], attempt)
	}
	if err := loadLines(ctx, s.Pool, orders); err != nil {
		return nil, err
	}
	return orders, nil
}

// loadLines mengisi baris untuk semua pesanan sekaligus.
func loadLines(ctx context.Context, q queryer, orders []Order) error {
	if len(orders) == 0 {
		return nil
	}
	ids := make([]string, len(orders))
	index := make(map[string]int, len(orders))
	for i, o := range orders {
		ids[i] = o.ID
		index[o.ID] = i
		orders[i].Lines = []Line{}
	}
	rows, err := q.Query(ctx, `
		SELECT order_id::text, item_id, name, serving, quantity, base_price, unit_price,
		       line_total, add_ons, note
		FROM table_order_items
		WHERE order_id = ANY($1::uuid[])
		ORDER BY order_id, line_no`, ids)
	if err != nil {
		return fmt.Errorf("baca baris pesanan: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var (
			orderID   string
			line      Line
			addOnsRaw []byte
		)
		if err := rows.Scan(&orderID, &line.ItemID, &line.Name, &line.Serving, &line.Quantity,
			&line.BasePrice, &line.UnitPrice, &line.LineTotal, &addOnsRaw, &line.Note); err != nil {
			return fmt.Errorf("scan baris pesanan: %w", err)
		}
		if err := json.Unmarshal(addOnsRaw, &line.AddOns); err != nil {
			return fmt.Errorf("decode tambahan: %w", err)
		}
		if line.AddOns == nil {
			line.AddOns = []AddOn{}
		}
		if i, ok := index[orderID]; ok {
			orders[i].Lines = append(orders[i].Lines, line)
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterasi baris pesanan: %w", err)
	}
	return nil
}

// tableByToken mencari meja aktif berdasarkan token QR.
func (s *Service) tableByToken(ctx context.Context, token string) (Table, error) {
	var t Table
	err := s.Pool.QueryRow(ctx, `
		SELECT id::text, number, area, token, active, created_at, updated_at
		FROM dining_tables WHERE token = $1 AND active`, token).
		Scan(&t.ID, &t.Number, &t.Area, &t.Token, &t.Active, &t.CreatedAt, &t.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Table{}, ErrTableNotFound
	}
	if err != nil {
		return Table{}, fmt.Errorf("baca meja: %w", err)
	}
	return t, nil
}

// openState membaca jam buka dari site_settings, sumber yang sama dengan
// perhitungan slot reservasi.
func (s *Service) openState(ctx context.Context, now time.Time) (OpenState, error) {
	var raw []byte
	err := s.Pool.QueryRow(ctx, `SELECT booking_hours FROM site_settings WHERE id = 1`).Scan(&raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return OpenState{}, fmt.Errorf("jam buka belum di-seed")
	}
	if err != nil {
		return OpenState{}, fmt.Errorf("baca jam buka: %w", err)
	}
	var hours []Hours
	if err := json.Unmarshal(raw, &hours); err != nil {
		return OpenState{}, fmt.Errorf("decode jam buka: %w", err)
	}
	return openState(now, s.Location, hours)
}

// loadItems membaca item katalog. ids nil berarti seluruh katalog.
func (s *Service) loadItems(ctx context.Context, ids []string) (map[string]Item, error) {
	rows, err := s.Pool.Query(ctx, `
		SELECT id, name, category_id, price, max_price, active,
		       CASE WHEN presentation->'tags' ? 'Hot' THEN 'hot'
		            WHEN presentation->'tags' ? 'Iced' THEN 'iced'
		            ELSE '' END
		FROM menu_items WHERE ($1::text[] IS NULL OR id = ANY($1::text[]))`, ids)
	if err != nil {
		return nil, fmt.Errorf("baca katalog: %w", err)
	}
	defer rows.Close()
	out := map[string]Item{}
	for rows.Next() {
		var it Item
		if err := rows.Scan(&it.ID, &it.Name, &it.CategoryID, &it.Price, &it.MaxPrice,
			&it.Active, &it.Serving); err != nil {
			return nil, fmt.Errorf("scan katalog: %w", err)
		}
		out[it.ID] = it
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi katalog: %w", err)
	}
	return out, nil
}
