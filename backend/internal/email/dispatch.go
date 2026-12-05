package email

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Dispatcher mengirim satu notifikasi berdasarkan baris di tabel notifications.
type Dispatcher struct {
	Pool    *pgxpool.Pool
	Sender  Sender
	From    string
	StaffTo []string
	Clock   func() time.Time
}

func (d *Dispatcher) now() time.Time {
	if d.Clock != nil {
		return d.Clock()
	}
	return time.Now()
}

// Send memproses satu notifikasi. Status pembayaran tidak pernah diubah di
// sini: kegagalan email hanya tercatat pada baris notifikasi.
func (d *Dispatcher) Send(ctx context.Context, notificationID string) error {
	var (
		recipient     string
		event         string
		status        string
		intent        int
		reservationID string
		snap          Snapshot
	)
	err := d.Pool.QueryRow(ctx, `
		SELECT n.recipient_kind, n.event, n.status, n.delivery_intent,
		       r.id::text, r.code, r.customer_name, r.customer_email,
		       r.start_at, r.end_at, r.table_layout, r.guest_count, r.total,
		       st.name, st.address
		FROM notifications n
		JOIN reservations r ON r.id = n.reservation_id
		JOIN site_settings st ON st.id = 1
		WHERE n.id = $1::uuid`, notificationID).
		Scan(&recipient, &event, &status, &intent, &reservationID,
			&snap.Code, &snap.CustomerName, &snap.CustomerEmail,
			&snap.StartAt, &snap.EndAt, &snap.TableLayout, &snap.GuestCount, &snap.Total,
			&snap.SiteName, &snap.Address)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("baca notifikasi: %w", err)
	}
	if status == "accepted" || status == "disabled" {
		return nil
	}

	// Tanpa sender (EMAIL_PROVIDER=disabled) notifikasi ditandai, bukan gagal
	// berulang.
	if d.Sender == nil {
		return d.mark(ctx, notificationID, "disabled", "", "")
	}

	rows, err := d.Pool.Query(ctx, `
		SELECT name, quantity, line_total FROM reservation_items
		WHERE reservation_id = $1::uuid ORDER BY selection, name`, reservationID)
	if err != nil {
		return fmt.Errorf("baca item notifikasi: %w", err)
	}
	for rows.Next() {
		var item Item
		if err := rows.Scan(&item.Name, &item.Quantity, &item.LineTotal); err != nil {
			rows.Close()
			return err
		}
		snap.Items = append(snap.Items, item)
	}
	rows.Close()

	rendered, err := Render(recipient, event, snap)
	if err != nil {
		// Template tidak dikenal tidak akan membaik dengan retry.
		return d.mark(ctx, notificationID, "failed", "", err.Error())
	}

	to := []string{snap.CustomerEmail}
	if recipient == "staff" {
		to = d.StaffTo
		if len(to) == 0 {
			return d.mark(ctx, notificationID, "failed", "", "STAFF_EMAIL belum diisi")
		}
	}
	if len(to) == 0 || to[0] == "" {
		return d.mark(ctx, notificationID, "failed", "", "alamat tujuan kosong")
	}

	if _, err := d.Pool.Exec(ctx, `
		UPDATE notifications
		SET status = 'sending', attempts = attempts + 1, updated_at = now()
		WHERE id = $1::uuid`, notificationID); err != nil {
		return fmt.Errorf("tandai sending: %w", err)
	}

	providerID, sendErr := d.Sender.Send(ctx, Message{
		From:           d.From,
		To:             to,
		Subject:        rendered.Subject,
		Text:           rendered.Text,
		HTML:           rendered.HTML,
		IdempotencyKey: fmt.Sprintf("notif-%s-%d", notificationID, intent),
	})
	if sendErr == nil {
		return d.mark(ctx, notificationID, "accepted", providerID, "")
	}
	if errors.Is(sendErr, ErrPermanent) {
		return d.mark(ctx, notificationID, "failed", "", truncate(sendErr.Error()))
	}
	// Error sementara: catat lalu kembalikan agar job dijadwalkan ulang.
	if err := d.mark(ctx, notificationID, "failed", "", truncate(sendErr.Error())); err != nil {
		return err
	}
	return sendErr
}

func (d *Dispatcher) mark(ctx context.Context, id, status, providerID, lastError string) error {
	_, err := d.Pool.Exec(ctx, `
		UPDATE notifications
		SET status = $2, provider_id = NULLIF($3, ''), last_error = NULLIF($4, ''),
		    updated_at = now()
		WHERE id = $1::uuid`, id, status, providerID, lastError)
	if err != nil {
		return fmt.Errorf("perbarui notifikasi: %w", err)
	}
	return nil
}

func truncate(s string) string {
	if len(s) > 500 {
		return s[:500]
	}
	return s
}
