package payment_test

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/qris"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

const (
	clientID  = "MCH-0001-TEST"
	secretKey = "SK-test"
	notifPath = "/v1/payments/doku/notification"
)

var clockNow = time.Date(2026, 11, 3, 16, 30, 0, 0, time.FixedZone("WIB", 7*3600))

type fakeGateway struct {
	generateResult qris.GenerateResult
	generateErr    error
	generateCalls  int
	queryResult    qris.QueryResult
	queryErr       error
	queryCalls     int
}

func (f *fakeGateway) BuildGenerateRequest(req qris.GenerateRequest) ([]byte, error) {
	return json.Marshal(map[string]any{
		"partnerReferenceNo": req.PartnerReferenceNo,
		"validityPeriod":     clockNow.Add(req.ValidityPeriod).Format(time.RFC3339),
		"amount":             map[string]string{"value": qris.FormatAmount(req.Amount.Value), "currency": "IDR"},
	})
}

func (f *fakeGateway) GenerateWithBody(ctx context.Context, body []byte, externalID string) (qris.GenerateResult, error) {
	f.generateCalls++
	if f.generateErr != nil {
		return qris.GenerateResult{}, f.generateErr
	}
	return f.generateResult, nil
}

func (f *fakeGateway) Query(ctx context.Context, req qris.QueryRequest) (qris.QueryResult, error) {
	f.queryCalls++
	if f.queryErr != nil {
		return qris.QueryResult{}, f.queryErr
	}
	return f.queryResult, nil
}

type fixture struct {
	pool        *pgxpool.Pool
	res         *reservation.Service
	pay         *payment.Service
	gateway     *fakeGateway
	verifier    *qris.Verifier
	clock       *time.Time
	reservation string
	attempt     string
	merchantRef string
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	pool := testsupport.New(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}
	clock := clockNow
	clockFn := func() time.Time { return clock }

	resSvc, err := reservation.New(reservation.NewPostgresStore(pool), clockFn)
	if err != nil {
		t.Fatalf("reservation service: %v", err)
	}
	resSvc.PaymentMinutes = 15
	resSvc.GraceMinutes = 2

	verifier, err := qris.NewVerifier(clientID, secretKey, notifPath)
	if err != nil {
		t.Fatalf("verifier: %v", err)
	}
	verifier.Clock = clockFn

	gateway := &fakeGateway{
		generateResult: qris.GenerateResult{
			ProviderReference: "DOKU-REF-1",
			QRContent:         "0002010102122667QRIS-CONTENT",
			ExpiresAt:         clock.Add(15 * time.Minute),
			ResponseCode:      "2004700",
		},
		queryResult: qris.QueryResult{
			Status: "00", Amount: 500_000, ProviderReference: "DOKU-REF-1",
			PaidTime: func() *time.Time { t := clock.Add(2 * time.Minute); return &t }(),
			RawBody:  []byte("{}"),
		},
	}
	paySvc := &payment.Service{
		Pool: pool, Gateway: gateway, Verifier: verifier,
		ClientID: clientID, Clock: clockFn, GraceMinutes: 2, PaymentMinutes: 15,
	}

	f := &fixture{pool: pool, res: resSvc, pay: paySvc, gateway: gateway, verifier: verifier, clock: &clock}
	f.reservation, f.attempt, f.merchantRef = f.seedReservation(t)
	return f
}

func (f *fixture) seedReservation(t *testing.T) (resID, attemptID, merchantRef string) {
	t.Helper()
	ctx := context.Background()
	token := make([]byte, 32)
	_, _ = rand.Read(token)
	var session string
	if err := f.pool.QueryRow(ctx,
		"INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at) VALUES ($1, $2, now() + interval '1 day') RETURNING id::text",
		token, token).Scan(&session); err != nil {
		t.Fatalf("sesi: %v", err)
	}
	req := reservation.Request{
		Date: "2026-11-10", StartHour: 10, RoomPreference: "indoor", GuestCount: 8,
		TableLayout: "Boardroom", Purpose: "Rapat / meeting",
		Customer: reservation.Customer{
			Name: "Rani Putri", Email: "rani@example.com", Phone: "+6281234567890",
		},
		PlatterQuantity: 1,
		Drinks: []reservation.Selection{
			{ItemID: "kopi-dingin-americano", Quantity: 3},
			{ItemID: "kopi-dingin-cafe-latte", Quantity: 2},
		},
	}
	q, err := f.res.Quote(ctx, session, req)
	if err != nil {
		t.Fatalf("quote: %v", err)
	}
	res, err := f.res.CreateReservation(ctx, session, q.ID, "key-1")
	if err != nil {
		t.Fatalf("reservasi: %v", err)
	}
	if err := f.pool.QueryRow(ctx,
		"SELECT id::text, merchant_reference FROM payment_attempts WHERE reservation_id = $1::uuid",
		res.ID).Scan(&attemptID, &merchantRef); err != nil {
		t.Fatalf("attempt: %v", err)
	}
	return res.ID, attemptID, merchantRef
}

func count(t *testing.T, pool *pgxpool.Pool, query string, args ...any) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(context.Background(), query, args...).Scan(&n); err != nil {
		t.Fatalf("query %q: %v", query, err)
	}
	return n
}

func (f *fixture) status(t *testing.T) (resStatus, payStatus string) {
	t.Helper()
	if err := f.pool.QueryRow(context.Background(), `
		SELECT r.status, a.status FROM reservations r
		JOIN payment_attempts a ON a.reservation_id = r.id
		WHERE r.id = $1::uuid`, f.reservation).Scan(&resStatus, &payStatus); err != nil {
		t.Fatalf("status: %v", err)
	}
	return
}

func notificationBody(invoice, amount, status, date string) []byte {
	return []byte(fmt.Sprintf(`{
  "service": {"id": "QRIS", "name": "QRIS"},
  "channel": {"id": "QRIS_DOKU"},
  "order": {"invoice_number": %q, "amount": %s},
  "transaction": {"status": %q, "date": %q}
}`, invoice, amount, status, date))
}

func (f *fixture) sendNotification(t *testing.T, requestID string, body []byte) payment.IngestStatus {
	t.Helper()
	header := http.Header{}
	ts := (*f.clock).Format(time.RFC3339)
	header.Set("Client-Id", clientID)
	header.Set("Request-Id", requestID)
	header.Set("Request-Timestamp", ts)
	header.Set("Signature", qris.SignNotification(secretKey, clientID, requestID, ts, notifPath, body))
	status, err := f.pay.Ingest(context.Background(), header, body)
	if err != nil {
		t.Fatalf("ingest: %v", err)
	}
	return status
}

func (f *fixture) processInbox(t *testing.T, requestID string) {
	t.Helper()
	var inboxID string
	if err := f.pool.QueryRow(context.Background(),
		"SELECT id::text FROM webhook_inbox WHERE request_id = $1", requestID).Scan(&inboxID); err != nil {
		t.Fatalf("inbox: %v", err)
	}
	if err := f.pay.ProcessWebhook(context.Background(), inboxID); err != nil {
		t.Fatalf("process: %v", err)
	}
}

func (f *fixture) confirm(t *testing.T) {
	t.Helper()
	body := notificationBody(f.merchantRef, "500000.00", "SUCCESS", (*f.clock).Format(time.RFC3339))
	if got := f.sendNotification(t, "req-1", body); got != payment.IngestAccepted {
		t.Fatalf("ingest: %s", got)
	}
	f.processInbox(t, "req-1")
}

func TestGenerateMenyimpanQR(t *testing.T) {
	f := newFixture(t)
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	var (
		status, qr, providerRef string
		bodyStored              bool
		externalID              string
	)
	if err := f.pool.QueryRow(context.Background(), `
		SELECT status, COALESCE(qr_content, ''), COALESCE(provider_reference, ''),
		       request_body IS NOT NULL, COALESCE(external_request_id, '')
		FROM payment_attempts WHERE id = $1::uuid`, f.attempt).
		Scan(&status, &qr, &providerRef, &bodyStored, &externalID); err != nil {
		t.Fatalf("baca attempt: %v", err)
	}
	if status != "pending" || qr == "" || providerRef != "DOKU-REF-1" {
		t.Fatalf("status=%s qr=%q ref=%q", status, qr, providerRef)
	}
	if !bodyStored || externalID == "" {
		t.Fatalf("body harus tersimpan sebelum panggilan; body=%v ext=%q", bodyStored, externalID)
	}
}

func TestGenerateAmbiguMenjadiUnknownTanpaMengulang(t *testing.T) {
	f := newFixture(t)
	f.gateway.generateErr = fmt.Errorf("%w: timeout", qris.ErrAmbiguous)

	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	if f.gateway.generateCalls != 1 {
		t.Fatalf("panggilan gateway: %d", f.gateway.generateCalls)
	}
	_, payStatus := f.status(t)
	if payStatus != "unknown" {
		t.Fatalf("status: %s", payStatus)
	}
	// Pemanggilan kedua tidak boleh membuat QR baru karena status bukan queued.
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate kedua: %v", err)
	}
	if f.gateway.generateCalls != 1 {
		t.Fatalf("tidak boleh ada panggilan kedua, dapat %d", f.gateway.generateCalls)
	}
}

func TestGenerateDitolakMelepasKlaim(t *testing.T) {
	f := newFixture(t)
	f.gateway.generateErr = fmt.Errorf("%w: merchant salah", qris.ErrRejected)

	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	resStatus, payStatus := f.status(t)
	if resStatus != "payment_failed" || payStatus != "failed" {
		t.Fatalf("res=%s pay=%s", resStatus, payStatus)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM resource_claims WHERE reservation_id = $1::uuid AND active", f.reservation); got != 0 {
		t.Fatalf("klaim harus dilepas, masih %d", got)
	}
}

func TestNotifikasiSuksesMengonfirmasiSekali(t *testing.T) {
	f := newFixture(t)
	f.confirm(t)

	resStatus, payStatus := f.status(t)
	if resStatus != "confirmed" || payStatus != "paid" {
		t.Fatalf("res=%s pay=%s", resStatus, payStatus)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM notifications WHERE reservation_id = $1::uuid", f.reservation); got != 2 {
		t.Fatalf("notifikasi harus 2 (customer+staff), dapat %d", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM audit_log WHERE entity_id = $1", f.reservation); got == 0 {
		t.Fatal("audit konfirmasi wajib ada")
	}
	if got := count(t, f.pool, "SELECT count(*) FROM resource_claims WHERE reservation_id = $1::uuid AND active", f.reservation); got != 1 {
		t.Fatalf("klaim harus tetap aktif setelah konfirmasi, dapat %d", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM jobs WHERE kind = 'email_send'"); got != 2 {
		t.Fatalf("job email harus 2 (customer+staff), dapat %d", got)
	}

	// Notifikasi duplikat: tidak menambah event atau notifikasi.
	body := notificationBody(f.merchantRef, "500000.00", "SUCCESS", (*f.clock).Format(time.RFC3339))
	if got := f.sendNotification(t, "req-1", body); got != payment.IngestDuplicate {
		t.Fatalf("duplikat harus terdeteksi, dapat %s", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM notifications WHERE reservation_id = $1::uuid", f.reservation); got != 2 {
		t.Fatalf("notifikasi bertambah: %d", got)
	}
}

func TestRequestIdSamaBodyBedaDikarantina(t *testing.T) {
	f := newFixture(t)
	first := notificationBody(f.merchantRef, "500000.00", "SUCCESS", (*f.clock).Format(time.RFC3339))
	if got := f.sendNotification(t, "req-x", first); got != payment.IngestAccepted {
		t.Fatalf("ingest pertama: %s", got)
	}
	second := notificationBody(f.merchantRef, "400000.00", "SUCCESS", (*f.clock).Format(time.RFC3339))
	if got := f.sendNotification(t, "req-x", second); got != payment.IngestQuarantined {
		t.Fatalf("harus quarantined, dapat %s", got)
	}
	var status string
	if err := f.pool.QueryRow(context.Background(),
		"SELECT status FROM webhook_inbox WHERE request_id = 'req-x'").Scan(&status); err != nil {
		t.Fatalf("status inbox: %v", err)
	}
	if status != "quarantined" {
		t.Fatalf("status inbox: %s", status)
	}
}

func TestNominalTidakCocokMenjadiReview(t *testing.T) {
	f := newFixture(t)
	body := notificationBody(f.merchantRef, "400000.00", "SUCCESS", (*f.clock).Format(time.RFC3339))
	if got := f.sendNotification(t, "req-nom", body); got != payment.IngestAccepted {
		t.Fatalf("ingest: %s", got)
	}
	f.processInbox(t, "req-nom")

	resStatus, payStatus := f.status(t)
	if resStatus != "payment_review" || payStatus == "paid" {
		t.Fatalf("res=%s pay=%s", resStatus, payStatus)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM notifications WHERE reservation_id = $1::uuid AND recipient_kind = 'staff'", f.reservation); got != 1 {
		t.Fatalf("staff alert review: %d", got)
	}
}

func TestPembayaranSetelahKlaimDilepasMenjadiReview(t *testing.T) {
	f := newFixture(t)
	// Waktu dimajukan melewati deadline + tenggang, lalu expiry dijalankan.
	*f.clock = clockNow.Add(30 * time.Minute)
	if n, err := f.pay.ExpireDue(context.Background(), 10); err != nil || n != 1 {
		t.Fatalf("expire: n=%d err=%v", n, err)
	}

	body := notificationBody(f.merchantRef, "500000.00", "SUCCESS", (*f.clock).Format(time.RFC3339))
	if got := f.sendNotification(t, "req-late", body); got != payment.IngestAccepted {
		t.Fatalf("ingest: %s", got)
	}
	f.processInbox(t, "req-late")

	resStatus, payStatus := f.status(t)
	if resStatus != "payment_review" {
		t.Fatalf("pembayaran terlambat harus review, dapat %s (pay=%s)", resStatus, payStatus)
	}
	if payStatus == "paid" {
		t.Fatal("pembayaran terlambat tidak boleh paid")
	}
}

func TestKegagalanTidakMenimpaPembayaranSah(t *testing.T) {
	f := newFixture(t)
	f.confirm(t)

	body := notificationBody(f.merchantRef, "500000.00", "FAILED", (*f.clock).Format(time.RFC3339))
	if got := f.sendNotification(t, "req-fail", body); got != payment.IngestAccepted {
		t.Fatalf("ingest: %s", got)
	}
	f.processInbox(t, "req-fail")

	resStatus, payStatus := f.status(t)
	if resStatus != "confirmed" || payStatus != "paid" {
		t.Fatalf("kegagalan menimpa pembayaran sah: res=%s pay=%s", resStatus, payStatus)
	}
}

func TestRekonsiliasiMemulihkanCallbackHilang(t *testing.T) {
	f := newFixture(t)
	f.gateway.generateErr = fmt.Errorf("%w: timeout", qris.ErrAmbiguous)
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	// Beri referenceNo supaya rekonsiliasi bisa query.
	if _, err := f.pool.Exec(context.Background(),
		"UPDATE payment_attempts SET provider_reference = 'DOKU-REF-1', status = 'pending' WHERE id = $1::uuid",
		f.attempt); err != nil {
		t.Fatalf("siapkan: %v", err)
	}

	if err := f.pay.Reconcile(context.Background(), f.attempt); err != nil {
		t.Fatalf("reconcile: %v", err)
	}
	if f.gateway.queryCalls != 1 {
		t.Fatalf("query calls: %d", f.gateway.queryCalls)
	}
	resStatus, payStatus := f.status(t)
	if resStatus != "confirmed" || payStatus != "paid" {
		t.Fatalf("rekonsiliasi harus mengonfirmasi: res=%s pay=%s", resStatus, payStatus)
	}
}

func TestExpireMelepasKlaimDanAttempt(t *testing.T) {
	f := newFixture(t)
	*f.clock = clockNow.Add(30 * time.Minute)
	n, err := f.pay.ExpireDue(context.Background(), 10)
	if err != nil || n != 1 {
		t.Fatalf("expire: n=%d err=%v", n, err)
	}
	resStatus, payStatus := f.status(t)
	if resStatus != "expired" || payStatus != "expired" {
		t.Fatalf("res=%s pay=%s", resStatus, payStatus)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM resource_claims WHERE reservation_id = $1::uuid AND active", f.reservation); got != 0 {
		t.Fatalf("klaim harus dilepas, dapat %d", got)
	}
}

func TestQueueRefreshDikoaleskan(t *testing.T) {
	f := newFixture(t)
	var sessionID string
	if err := f.pool.QueryRow(context.Background(),
		"SELECT session_id::text FROM reservations WHERE id = $1::uuid", f.reservation).Scan(&sessionID); err != nil {
		t.Fatalf("sesi: %v", err)
	}
	queued, err := f.pay.QueueRefresh(context.Background(), f.reservation, sessionID)
	if err != nil || !queued {
		t.Fatalf("refresh pertama: %v %v", queued, err)
	}
	queued, err = f.pay.QueueRefresh(context.Background(), f.reservation, sessionID)
	if err != nil {
		t.Fatalf("refresh kedua: %v", err)
	}
	if queued {
		t.Fatal("klik kedua dalam bucket yang sama harus dikoaleskan")
	}
}
