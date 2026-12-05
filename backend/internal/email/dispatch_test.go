package email_test

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/email"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

type fakeSender struct {
	calls int
	last  email.Message
	err   error
	id    string
}

func (f *fakeSender) Send(ctx context.Context, msg email.Message) (string, error) {
	f.calls++
	f.last = msg
	if f.err != nil {
		return "", f.err
	}
	if f.id == "" {
		f.id = "provider-1"
	}
	return f.id, nil
}

// seedNotification membuat reservasi confirmed beserta itemnya dan satu baris
// notifikasi yang siap dikirim.
func seedNotification(t *testing.T, pool *pgxpool.Pool, recipient, event, status string) (string, string) {
	t.Helper()
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
		INSERT INTO site_settings (id, name, address, instagram)
		VALUES (1, 'Tentang Kopi by TREN', 'Jl Uji No. 1, Tangerang Selatan', '@tentangkopi')
		ON CONFLICT (id) DO NOTHING`); err != nil {
		t.Fatalf("site: %v", err)
	}
	var resourceID string
	if err := pool.QueryRow(ctx, "INSERT INTO resources (name) VALUES ('room') RETURNING id::text").Scan(&resourceID); err != nil {
		t.Fatalf("resource: %v", err)
	}
	token := []byte("token-dispatch-token-123456789")
	var sessionID string
	if err := pool.QueryRow(ctx,
		"INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at) VALUES ($1, $1, now() + interval '1 day') RETURNING id::text",
		token).Scan(&sessionID); err != nil {
		t.Fatalf("sesi: %v", err)
	}
	start := time.Date(2026, 12, 1, 3, 0, 0, 0, time.UTC)
	var reservationID string
	if err := pool.QueryRow(ctx, `
		INSERT INTO reservations
			(code, session_id, resource_id, customer_name, customer_email, customer_phone,
			 start_at, end_at, room_preference, table_layout, purpose, guest_count,
			 status, total, package_snapshot, payment_deadline)
		VALUES ('TK-1201-AAA', $1::uuid, $2::uuid, 'Rani', 'rani@example.com', '+6281234567890',
		 $3, $4, 'indoor', 'Boardroom', 'Rapat', 8, 'confirmed', 550000,
		 '{"id":"meeting-room-2-jam","price":500000,"currency":"IDR","durationMinutes":120,"maxGuests":25,"includedDrinks":5,"includedPlatters":3}'::jsonb,
		 now())
		RETURNING id::text`, sessionID, resourceID, start, start.Add(2*time.Hour)).Scan(&reservationID); err != nil {
		t.Fatalf("reservasi: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO reservation_items (reservation_id, item_id, name, selection, quantity, included_quantity, charged_quantity, unit_price, line_total)
		VALUES ($1::uuid, 'kopi-dingin-americano', 'Americano', 'drink', 5, 5, 0, 19500, 0)`,
		reservationID); err != nil {
		t.Fatalf("item: %v", err)
	}
	var notificationID string
	if err := pool.QueryRow(ctx, `
		INSERT INTO notifications (reservation_id, recipient_kind, event, template_version, status)
		VALUES ($1::uuid, $2, $3, 'v1', $4)
		RETURNING id::text`, reservationID, recipient, event, status).Scan(&notificationID); err != nil {
		t.Fatalf("notifikasi: %v", err)
	}
	return notificationID, reservationID
}

func statusOf(t *testing.T, pool *pgxpool.Pool, id string) (string, string, int, int) {
	t.Helper()
	var status, providerID string
	var attempts, intent int
	if err := pool.QueryRow(context.Background(), `
		SELECT status, COALESCE(provider_id, ''), attempts, delivery_intent
		FROM notifications WHERE id = $1::uuid`, id).
		Scan(&status, &providerID, &attempts, &intent); err != nil {
		t.Fatalf("status notifikasi: %v", err)
	}
	return status, providerID, attempts, intent
}

func TestDispatchCustomerDenganCapture(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "customer", "reservation_confirmed", "queued")

	dir := t.TempDir()
	dispatcher := &email.Dispatcher{
		Pool: pool, Sender: email.NewCapture(dir),
		From: "Tentang Kopi <reservasi@example.com>", StaffTo: []string{"staf@example.com"},
	}
	if err := dispatcher.Send(context.Background(), notifID); err != nil {
		t.Fatalf("dispatch: %v", err)
	}
	status, providerID, attempts, intent := statusOf(t, pool, notifID)
	if status != "accepted" || providerID == "" || attempts != 1 || intent != 1 {
		t.Fatalf("status=%s provider=%q attempts=%d intent=%d", status, providerID, attempts, intent)
	}

	files, err := os.ReadDir(dir)
	if err != nil || len(files) != 1 {
		t.Fatalf("capture file: %v (%d)", err, len(files))
	}
	raw, _ := os.ReadFile(filepath.Join(dir, files[0].Name()))
	for _, want := range []string{"TK-1201-AAA", "Rp550.000", "rani@example.com", "notif-" + notifID + "-1"} {
		if !strings.Contains(string(raw), want) {
			t.Errorf("email tidak memuat %q", want)
		}
	}
}

func TestDispatchTanpaSenderMenandaiDisabled(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "customer", "reservation_confirmed", "queued")
	dispatcher := &email.Dispatcher{Pool: pool, Sender: nil}
	if err := dispatcher.Send(context.Background(), notifID); err != nil {
		t.Fatalf("dispatch: %v", err)
	}
	if status, _, _, _ := statusOf(t, pool, notifID); status != "disabled" {
		t.Fatalf("status: %s", status)
	}
}

func TestDispatchErrorPermanenTidakDiulang(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "customer", "reservation_confirmed", "queued")
	sender := &fakeSender{err: fmt.Errorf("%w: 422 alamat salah", email.ErrPermanent)}
	dispatcher := &email.Dispatcher{Pool: pool, Sender: sender, From: "a@b.c"}

	if err := dispatcher.Send(context.Background(), notifID); err != nil {
		t.Fatalf("error permanen tidak boleh dikembalikan untuk retry: %v", err)
	}
	status, _, attempts, _ := statusOf(t, pool, notifID)
	if status != "failed" || attempts != 1 {
		t.Fatalf("status=%s attempts=%d", status, attempts)
	}
}

func TestDispatchErrorSementaraDikembalikan(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "customer", "reservation_confirmed", "queued")
	sender := &fakeSender{err: errors.New("timeout koneksi")}
	dispatcher := &email.Dispatcher{Pool: pool, Sender: sender, From: "a@b.c"}

	if err := dispatcher.Send(context.Background(), notifID); err == nil {
		t.Fatal("error sementara harus dikembalikan agar job diulang")
	}
	if status, _, _, _ := statusOf(t, pool, notifID); status != "failed" {
		t.Fatalf("status: %s", status)
	}
}

func TestDispatchStaffMemakaiStaffTo(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "staff", "reservation_confirmed", "queued")
	sender := &fakeSender{id: "msg-staff"}
	dispatcher := &email.Dispatcher{
		Pool: pool, Sender: sender, From: "a@b.c",
		StaffTo: []string{"staf1@example.com", "staf2@example.com"},
	}
	if err := dispatcher.Send(context.Background(), notifID); err != nil {
		t.Fatalf("dispatch: %v", err)
	}
	if len(sender.last.To) != 2 || sender.last.To[0] != "staf1@example.com" {
		t.Fatalf("penerima staff: %v", sender.last.To)
	}
}

func TestDispatchMelewatiYangSudahAccepted(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "customer", "reservation_confirmed", "accepted")
	sender := &fakeSender{}
	dispatcher := &email.Dispatcher{Pool: pool, Sender: sender, From: "a@b.c"}
	if err := dispatcher.Send(context.Background(), notifID); err != nil {
		t.Fatalf("dispatch: %v", err)
	}
	if sender.calls != 0 {
		t.Fatalf("email tidak boleh dikirim ulang, panggilan=%d", sender.calls)
	}
}

func TestDispatchTemplateTidakDikenal(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "staff", "event_ajaib", "queued")
	sender := &fakeSender{}
	dispatcher := &email.Dispatcher{Pool: pool, Sender: sender, From: "a@b.c", StaffTo: []string{"staf@example.com"}}
	if err := dispatcher.Send(context.Background(), notifID); err != nil {
		t.Fatalf("template tak dikenal tidak boleh retry: %v", err)
	}
	if status, _, _, _ := statusOf(t, pool, notifID); status != "failed" {
		t.Fatalf("status: %s", status)
	}
	if sender.calls != 0 {
		t.Fatal("sender tidak boleh dipanggil")
	}
}
