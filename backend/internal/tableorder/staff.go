package tableorder

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// transitions adalah perpindahan status yang boleh dilakukan staf. Mundur satu
// langkah diizinkan karena salah tekan di layar kasir pasti terjadi.
var transitions = map[string]map[string]bool{
	StatusQueued:     {StatusPreparing: true},
	StatusPreparing:  {StatusQueued: true, StatusDelivering: true},
	StatusDelivering: {StatusPreparing: true, StatusCompleted: true},
	StatusCompleted:  {StatusDelivering: true},
}

// Board membaca pesanan yang masih perlu ditangani staf, terlama dulu.
//
// QRIS yang belum lunas ikut terbaca untuk jalur Cek QRIS: kasir perlu melihat
// pesanan yang belum diklaim juga, karena pelanggan bisa lupa menekan "Saya
// sudah bayar". Layar barista tetap hanya menampilkan yang sudah lunas.
func (s *Service) Board(ctx context.Context) ([]Order, error) {
	return s.readMany(ctx, `
		WHERE o.status IN ('awaiting_payment', 'awaiting_cashier', 'payment_review',
		                   'queued', 'preparing', 'delivering')
		   OR (o.refund_required AND o.refunded_at IS NULL)
		ORDER BY o.created_at
		LIMIT 200`, s.Clock())
}

// History membaca pesanan yang sudah berakhir pada satu hari bisnis, terbaru
// dulu. Tanggal kosong berarti hari ini.
func (s *Service) History(ctx context.Context, date string) ([]Order, error) {
	now := s.Clock()
	if date == "" {
		date = now.In(s.Location).Format("2006-01-02")
	} else if _, err := time.ParseInLocation("2006-01-02", date, s.Location); err != nil {
		return nil, ErrBadInput
	}
	return s.readMany(ctx, `
		WHERE o.business_date = $1::date
		  AND o.status IN ('completed', 'cancelled', 'expired')
		ORDER BY o.created_at DESC
		LIMIT 200`, now, date)
}

// GetForStaff membaca pesanan tanpa batas sesi. Pemanggil wajib sudah
// memeriksa sesi staf.
func (s *Service) GetForStaff(ctx context.Context, id string) (Order, error) {
	return s.readOne(ctx, s.Pool, id, nil, s.Clock())
}

type lockedOrder struct {
	status  string
	method  string
	version int
	paidAt  *time.Time
}

func lockOrder(ctx context.Context, tx pgx.Tx, id string, version int) (lockedOrder, error) {
	var o lockedOrder
	err := tx.QueryRow(ctx, `
		SELECT status, payment_method, version, paid_at FROM table_orders
		WHERE id = $1::uuid FOR UPDATE`, id).
		Scan(&o.status, &o.method, &o.version, &o.paidAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return lockedOrder{}, ErrOrderNotFound
	}
	if err != nil {
		return lockedOrder{}, fmt.Errorf("kunci pesanan: %w", err)
	}
	if o.version != version {
		return lockedOrder{}, ErrStaleVersion
	}
	return o, nil
}

// mutate menjalankan satu aksi staf dalam satu transaksi dan mengembalikan
// pesanan terbaru.
func (s *Service) mutate(ctx context.Context, id string, run func(pgx.Tx) error) (Order, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return Order{}, fmt.Errorf("mulai transaksi staf: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := run(tx); err != nil {
		return Order{}, err
	}
	order, err := s.readOne(ctx, tx, id, nil, s.Clock())
	if err != nil {
		return Order{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Order{}, fmt.Errorf("commit aksi staf: %w", err)
	}
	return order, nil
}

// ConfirmPayment mencatat uang yang sudah dilihat staf: dibayar di kasir, atau
// QRIS yang nominalnya cocok di aplikasi merchant. QRIS boleh diterima walau
// pelanggan belum menekan "Saya sudah bayar", karena uangnya bisa masuk lebih
// dulu.
func (s *Service) ConfirmPayment(ctx context.Context, actor, id string, version int) (Order, error) {
	return s.mutate(ctx, id, func(tx pgx.Tx) error {
		o, err := lockOrder(ctx, tx, id, version)
		if err != nil {
			return err
		}
		var action string
		switch o.status {
		case StatusAwaitingCashier:
			action = "table_order_paid_at_cashier"
		case StatusAwaitingPayment, StatusPaymentReview:
			action = "table_order_qris_confirmed"
		default:
			return ErrInvalidState
		}
		if _, err := tx.Exec(ctx, `
			UPDATE table_orders
			SET status = 'queued', paid_at = COALESCE(paid_at, now()), paid_by = $2,
			    queued_at = now(), version = version + 1
			WHERE id = $1::uuid`, id, actor); err != nil {
			return fmt.Errorf("konfirmasi pembayaran: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE payment_attempts
			SET status = 'paid', paid_at = COALESCE(paid_at, now()), updated_at = now()
			WHERE table_order_id = $1::uuid AND status <> 'paid'`, id); err != nil {
			return fmt.Errorf("konfirmasi payment attempt: %w", err)
		}
		return audit(ctx, tx, actor, action, id, "",
			map[string]any{"status": o.status}, map[string]any{"status": StatusQueued})
	})
}

// MarkPaymentMissing dipakai kasir saat klaim "Saya sudah bayar" tidak cocok
// dengan uang yang masuk. Pesanan kembali menunggu pembayaran dan pelanggan
// melihat bahwa uangnya belum ditemukan. Batas bayar tidak berlaku lagi:
// pesanan yang pernah diklaim hanya diakhiri staf.
func (s *Service) MarkPaymentMissing(ctx context.Context, actor, id string, version int) (Order, error) {
	return s.mutate(ctx, id, func(tx pgx.Tx) error {
		o, err := lockOrder(ctx, tx, id, version)
		if err != nil {
			return err
		}
		if o.status != StatusPaymentReview {
			return ErrInvalidState
		}
		var hasDokuPayment bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM payment_attempts WHERE table_order_id = $1::uuid)`, id).
			Scan(&hasDokuPayment); err != nil {
			return fmt.Errorf("cek payment attempt DOKU: %w", err)
		}
		if hasDokuPayment {
			// Pembayaran DOKU yang masuk sudah tercatat sebagai lunas; kasir
			// tidak boleh mengembalikannya ke awaiting_payment.
			return ErrInvalidState
		}
		if _, err := tx.Exec(ctx, `
			UPDATE table_orders
			SET status = 'awaiting_payment', payment_missing_at = now(), version = version + 1
			WHERE id = $1::uuid`, id); err != nil {
			return fmt.Errorf("tandai pembayaran belum masuk: %w", err)
		}
		return audit(ctx, tx, actor, "table_order_qris_missing", id, "",
			map[string]any{"status": o.status}, map[string]any{"status": StatusAwaitingPayment})
	})
}

// Advance memindahkan pesanan antarlajur layar barista.
func (s *Service) Advance(ctx context.Context, actor, id, to string, version int) (Order, error) {
	return s.mutate(ctx, id, func(tx pgx.Tx) error {
		o, err := lockOrder(ctx, tx, id, version)
		if err != nil {
			return err
		}
		if !transitions[o.status][to] {
			return ErrInvalidState
		}
		if _, err := tx.Exec(ctx, `
			UPDATE table_orders
			SET status = $2,
			    preparing_at = CASE
			        WHEN $2 = 'preparing' THEN COALESCE(preparing_at, now())
			        WHEN $2 = 'queued' THEN NULL
			        ELSE preparing_at END,
			    delivering_at = CASE
			        WHEN $2 = 'delivering' THEN COALESCE(delivering_at, now())
			        WHEN $2 IN ('queued', 'preparing') THEN NULL
			        ELSE delivering_at END,
			    completed_at = CASE WHEN $2 = 'completed' THEN now() ELSE NULL END,
			    version = version + 1
			WHERE id = $1::uuid`, id, to); err != nil {
			return fmt.Errorf("ubah status pesanan: %w", err)
		}
		return audit(ctx, tx, actor, "table_order_status_changed", id, "",
			map[string]any{"status": o.status}, map[string]any{"status": to})
	})
}

// CancelByStaff membatalkan pesanan dengan alasan wajib. Pesanan yang sudah
// dibayar otomatis masuk daftar yang perlu dikembalikan uangnya.
func (s *Service) CancelByStaff(ctx context.Context, actor, id, reason string, version int) (Order, error) {
	reason = normalizeText(reason)
	if reason == "" || !validText(reason, maxReasonLength) {
		return Order{}, ErrBadInput
	}
	return s.mutate(ctx, id, func(tx pgx.Tx) error {
		o, err := lockOrder(ctx, tx, id, version)
		if err != nil {
			return err
		}
		switch o.status {
		case StatusAwaitingPayment, StatusAwaitingCashier, StatusQueued,
			StatusPreparing, StatusDelivering, StatusPaymentReview:
		default:
			return ErrInvalidState
		}
		// Hanya uang yang sudah dilihat staf yang wajib dikembalikan. QRIS yang
		// diklaim tapi belum dicek diterima dulu bila uangnya ternyata masuk.
		refund := o.paidAt != nil
		if err := cancelTx(ctx, tx, id, reason, refund); err != nil {
			return err
		}
		return audit(ctx, tx, actor, "table_order_cancelled", id, reason,
			map[string]any{"status": o.status},
			map[string]any{"status": StatusCancelled, "refundRequired": refund})
	})
}

// MarkRefunded mencatat bahwa uang pesanan batal sudah dikembalikan. Ini
// catatan operasional, bukan bukti transfer.
func (s *Service) MarkRefunded(ctx context.Context, actor, id, reference string, version int) (Order, error) {
	reference = normalizeText(reference)
	if reference == "" || !validText(reference, maxReferenceLength) {
		return Order{}, ErrBadInput
	}
	return s.mutate(ctx, id, func(tx pgx.Tx) error {
		if _, err := lockOrder(ctx, tx, id, version); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `
			UPDATE table_orders
			SET refunded_at = now(), refund_reference = $2, version = version + 1
			WHERE id = $1::uuid AND refund_required AND refunded_at IS NULL`, id, reference)
		if err != nil {
			return fmt.Errorf("catat pengembalian: %w", err)
		}
		if tag.RowsAffected() == 0 {
			return ErrInvalidState
		}
		return audit(ctx, tx, actor, "table_order_refunded", id, reference, nil,
			map[string]any{"reference": reference})
	})
}

// --- meja ---

// ListTables membaca semua meja, termasuk yang nonaktif.
func (s *Service) ListTables(ctx context.Context) ([]Table, error) {
	rows, err := s.Pool.Query(ctx, `
		SELECT id::text, number, area, token, active, created_at, updated_at
		FROM dining_tables ORDER BY number`)
	if err != nil {
		return nil, fmt.Errorf("daftar meja: %w", err)
	}
	defer rows.Close()
	out := make([]Table, 0, 32)
	for rows.Next() {
		var t Table
		if err := rows.Scan(&t.ID, &t.Number, &t.Area, &t.Token, &t.Active, &t.CreatedAt, &t.UpdatedAt); err != nil {
			return nil, fmt.Errorf("scan meja: %w", err)
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// CreateTables membuat meja from..to yang belum ada. Nomor yang sudah dipakai
// dilewati supaya menambah meja bisa diulang tanpa merusak QR yang tercetak.
func (s *Service) CreateTables(ctx context.Context, actor string, from, to int, area string) ([]Table, error) {
	area = normalizeText(area)
	if from < 1 || to > MaxTableNumber || from > to || to-from > 99 || !validText(area, MaxAreaLength) {
		return nil, ErrBadInput
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("mulai transaksi meja: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	created := 0
	for number := from; number <= to; number++ {
		token, err := NewTableToken()
		if err != nil {
			return nil, err
		}
		tag, err := tx.Exec(ctx, `
			INSERT INTO dining_tables (number, area, token) VALUES ($1, $2, $3)
			ON CONFLICT ON CONSTRAINT dining_tables_nomor_unik DO NOTHING`, number, area, token)
		if err != nil {
			return nil, fmt.Errorf("buat meja %d: %w", number, err)
		}
		created += int(tag.RowsAffected())
	}
	if created == 0 {
		return nil, ErrTableNumberTaken
	}
	if err := auditTable(ctx, tx, actor, "dining_tables_created", fmt.Sprintf("%d-%d", from, to),
		map[string]any{"created": created, "area": area}); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit meja: %w", err)
	}
	return s.ListTables(ctx)
}

// TableUpdate adalah perubahan meja; field nil tidak diubah.
type TableUpdate struct {
	Area   *string
	Active *bool
}

// UpdateTable mengubah area atau status aktif sebuah meja.
func (s *Service) UpdateTable(ctx context.Context, actor, id string, update TableUpdate) (Table, error) {
	if update.Area == nil && update.Active == nil {
		return Table{}, ErrBadInput
	}
	if update.Area != nil {
		area := normalizeText(*update.Area)
		if !validText(area, MaxAreaLength) {
			return Table{}, ErrBadInput
		}
		update.Area = &area
	}
	return s.mutateTable(ctx, actor, "dining_table_updated", id, `
		UPDATE dining_tables
		SET area = COALESCE($2, area), active = COALESCE($3, active)
		WHERE id = $1::uuid`, update.Area, update.Active)
}

// RotateToken mengganti token QR sebuah meja. QR lama langsung tidak berlaku.
func (s *Service) RotateToken(ctx context.Context, actor, id string) (Table, error) {
	token, err := NewTableToken()
	if err != nil {
		return Table{}, err
	}
	return s.mutateTable(ctx, actor, "dining_table_token_rotated", id, `
		UPDATE dining_tables SET token = $2 WHERE id = $1::uuid`, token)
}

func (s *Service) mutateTable(ctx context.Context, actor, action, id, sql string, args ...any) (Table, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return Table{}, fmt.Errorf("mulai transaksi meja: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(ctx, sql, append([]any{id}, args...)...)
	if err != nil {
		return Table{}, fmt.Errorf("ubah meja: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return Table{}, ErrTableNotFound
	}
	var t Table
	if err := tx.QueryRow(ctx, `
		SELECT id::text, number, area, token, active, created_at, updated_at
		FROM dining_tables WHERE id = $1::uuid`, id).
		Scan(&t.ID, &t.Number, &t.Area, &t.Token, &t.Active, &t.CreatedAt, &t.UpdatedAt); err != nil {
		return Table{}, fmt.Errorf("baca meja: %w", err)
	}
	// Token tidak pernah ditulis ke audit: cukup tahu bahwa ia diganti.
	if err := auditTable(ctx, tx, actor, action, id,
		map[string]any{"number": t.Number, "area": t.Area, "active": t.Active}); err != nil {
		return Table{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return Table{}, fmt.Errorf("commit meja: %w", err)
	}
	return t, nil
}

func auditTable(ctx context.Context, tx pgx.Tx, actor, action, entityID string, after map[string]any) error {
	if strings.TrimSpace(actor) == "" {
		return ErrBadInput
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_log (actor, action, entity_type, entity_id, after)
		VALUES ($1, $2, 'dining_table', $3, $4)`, actor, action, entityID, after); err != nil {
		return fmt.Errorf("tulis audit meja: %w", err)
	}
	return nil
}
