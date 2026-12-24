package payment_test

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

const (
	clientID  = "MCH-0001-TEST"
	secretKey = "SK-test"
	notifPath = "/v1/payments/doku/notification"
)

var (
	wib      = time.FixedZone("WIB", 7*3600)
	clockNow = time.Date(2026, 11, 3, 16, 30, 0, 0, wib)
)

const (
	testReturnURL       = "https://kopi.test/meeting-room/reservasi"
	testNotificationURL = "https://kopi.test/v1/payments/doku/notification"
	testCheckoutURL     = "https://staging.doku.com/checkout-link-v2/test-token"
)

type fakeGateway struct {
	createResult    *doku.CheckoutResult
	createErr       error
	createCalls     int
	createRequestID string
	createBody      []byte
	statusResult    *doku.StatusResponse
	statusErr       error
	statusCalls     int
	statusInvoice   string
}

func (f *fakeGateway) CreateCheckout(ctx context.Context, requestID string, body []byte) (*doku.CheckoutResult, error) {
	f.createCalls++
	f.createRequestID = requestID
	f.createBody = append([]byte(nil), body...)
	if f.createErr != nil {
		return nil, f.createErr
	}
	return f.createResult, nil
}

func (f *fakeGateway) CheckStatus(ctx context.Context, invoiceNo string) (*doku.StatusResponse, error) {
	f.statusCalls++
	f.statusInvoice = invoiceNo
	if f.statusErr != nil {
		return nil, f.statusErr
	}
	return f.statusResult, nil
}

type fixture struct {
	pool        *pgxpool.Pool
	res         *reservation.Service
	pay         *payment.Service
	gateway     *fakeGateway
	doku        *doku.Client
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

	client := doku.New(http.DefaultClient, "https://api-sandbox.doku.com", clientID, secretKey, "newline")
	verifier, err := payment.NewNotificationVerifier(client, notifPath)
	if err != nil {
		t.Fatalf("verifier: %v", err)
	}
	verifier.Clock = clockFn

	gateway := &fakeGateway{
		createResult: &doku.CheckoutResult{
			Payment: doku.CheckoutPayment{
				URL:         testCheckoutURL,
				ExpiredDate: clock.Add(20 * time.Minute).Format("20060102150405"),
				TokenID:     "TOKEN-1",
			},
		},
	}
	paySvc := &payment.Service{
		Pool:            pool,
		Gateway:         gateway,
		Verifier:        verifier,
		ClientID:        clientID,
		Clock:           clockFn,
		GraceMinutes:    2,
		PaymentMinutes:  15,
		ReturnURL:       testReturnURL,
		NotificationURL: testNotificationURL,
	}

	f := &fixture{pool: pool, res: resSvc, pay: paySvc, gateway: gateway, doku: client, clock: &clock}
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
	orderStatus := "ORDER_GENERATED"
	switch status {
	case "EXPIRED":
		orderStatus = "ORDER_EXPIRED"
	case "FAILED":
		orderStatus = "ORDER_GENERATED"
	}
	return []byte(fmt.Sprintf(`{
  "service": {"id": "SCAN_CODE", "name": "SCAN_CODE"},
  "channel": {"id": "QRIS"},
  "order": {"invoice_number": %q, "amount": %s, "status": %q},
  "transaction": {"status": %q, "date": %q}
}`, invoice, amount, orderStatus, status, date))
}

func (f *fixture) sendNotification(t *testing.T, requestID string, body []byte) payment.IngestStatus {
	t.Helper()
	header := http.Header{}
	ts := (*f.clock).Format(time.RFC3339)
	header.Set("Client-Id", clientID)
	header.Set("Request-Id", requestID)
	header.Set("Request-Timestamp", ts)
	header.Set("Signature", f.doku.Sign(requestID, ts, notifPath, doku.Digest(body)))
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

func (f *fixture) successStatus() *doku.StatusResponse {
	paidAt := (*f.clock).Add(2 * time.Minute)
	return &doku.StatusResponse{
		Order: doku.OrderStatus{
			InvoiceNumber: f.merchantRef,
			Amount:        doku.Amount(500_000),
			Status:        "ORDER_GENERATED",
		},
		Transaction: doku.Transaction{
			Status: doku.DokuStatusSuccess,
			Date:   paidAt.Format(time.RFC3339),
		},
	}
}

func TestGenerateMenyimpanCheckout(t *testing.T) {
	f := newFixture(t)
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	var (
		status, product, checkoutURL, qr, providerRef, externalID string
		bodyStored                                                bool
		expiresAt                                                 time.Time
	)
	if err := f.pool.QueryRow(context.Background(), `
		SELECT status, payment_product, COALESCE(checkout_url, ''), COALESCE(qr_content, ''),
		       COALESCE(provider_reference, ''), request_body IS NOT NULL, COALESCE(external_request_id, ''),
		       expires_at
		FROM payment_attempts WHERE id = $1::uuid`, f.attempt).
		Scan(&status, &product, &checkoutURL, &qr, &providerRef, &bodyStored, &externalID, &expiresAt); err != nil {
		t.Fatalf("baca attempt: %v", err)
	}
	if status != "pending" || product != "doku_checkout_qris" {
		t.Fatalf("status=%q product=%q", status, product)
	}
	if checkoutURL != testCheckoutURL || qr != "" || providerRef != "TOKEN-1" {
		t.Fatalf("checkout=%q qr=%q ref=%q", checkoutURL, qr, providerRef)
	}
	if !bodyStored || externalID == "" || f.gateway.createRequestID != externalID {
		t.Fatalf("body=%v ext=%q gatewayExt=%q", bodyStored, externalID, f.gateway.createRequestID)
	}
	if f.gateway.createCalls != 1 {
		t.Fatalf("create calls: %d", f.gateway.createCalls)
	}
	if !expiresAt.Equal(clockNow.Add(15 * time.Minute)) {
		t.Fatalf("expires_at harus di-clamp ke deadline reservasi, dapat %s", expiresAt)
	}

	var req doku.CheckoutRequest
	if err := json.Unmarshal(f.gateway.createBody, &req); err != nil {
		t.Fatalf("body bukan JSON valid: %v", err)
	}
	if req.Order.InvoiceNumber != f.merchantRef || req.Order.Amount != 500_000 || req.Order.Currency != "IDR" {
		t.Fatalf("order body salah: %+v", req.Order)
	}
	if len(req.Payment.Methods) != 1 || req.Payment.Methods[0] != "QRIS" {
		t.Fatalf("metode harus QRIS-only: %v", req.Payment.Methods)
	}
	if req.Payment.DueDate != 15 {
		t.Fatalf("payment_due_date: %d", req.Payment.DueDate)
	}
	if req.Order.CallbackURL != testReturnURL || req.Order.CallbackURLResult != testReturnURL ||
		req.Order.CallbackURLCancel != testReturnURL {
		t.Fatalf("callback body salah: %+v", req.Order)
	}
	if req.AdditionalInfo.OverrideNotificationURL != testNotificationURL {
		t.Fatalf("override_notification_url: %q", req.AdditionalInfo.OverrideNotificationURL)
	}
	if req.Customer == nil || req.Customer.Name != "Rani Putri" || req.Customer.Email != "rani@example.com" ||
		req.Customer.Phone != "+6281234567890" {
		t.Fatalf("customer body salah: %+v", req.Customer)
	}
}

func TestGenerateResponsKosongMenjadiUnknown(t *testing.T) {
	f := newFixture(t)
	f.gateway.createResult = &doku.CheckoutResult{}

	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	_, payStatus := f.status(t)
	if payStatus != "unknown" {
		t.Fatalf("status: %s", payStatus)
	}
	if f.gateway.createCalls != 1 {
		t.Fatalf("create calls: %d", f.gateway.createCalls)
	}
}

func TestGenerateAmbiguMenjadiUnknownTanpaMengulang(t *testing.T) {
	f := newFixture(t)
	f.gateway.createErr = errors.New("call doku: timeout")

	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	if f.gateway.createCalls != 1 {
		t.Fatalf("panggilan gateway: %d", f.gateway.createCalls)
	}
	_, payStatus := f.status(t)
	if payStatus != "unknown" {
		t.Fatalf("status: %s", payStatus)
	}
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate kedua: %v", err)
	}
	if f.gateway.createCalls != 1 {
		t.Fatalf("tidak boleh ada panggilan kedua, dapat %d", f.gateway.createCalls)
	}
}

func TestGenerateDitolakMelepasKlaim(t *testing.T) {
	f := newFixture(t)
	f.gateway.createErr = &doku.Error{StatusCode: 400, Message: "invoice tidak valid"}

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
	if got := count(t, f.pool, "SELECT count(*) FROM audit_log WHERE entity_type = 'payment_attempt' AND action = 'payment_generation_failed'"); got != 1 {
		t.Fatalf("audit gagal bayar: %d", got)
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

func TestStatusNonSuksesTidakMengubahState(t *testing.T) {
	f := newFixture(t)
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	for i, status := range []string{"PENDING", "EXPIRED", "FAILED"} {
		body := notificationBody(f.merchantRef, "500000.00", status, (*f.clock).Format(time.RFC3339))
		reqID := fmt.Sprintf("req-%s", strings.ToLower(status))
		if got := f.sendNotification(t, reqID, body); got != payment.IngestAccepted {
			t.Fatalf("ingest %s: %s", status, got)
		}
		f.processInbox(t, reqID)
		_ = i
	}
	resStatus, payStatus := f.status(t)
	if resStatus != "awaiting_payment" || payStatus != "pending" {
		t.Fatalf("status non-sukses tidak boleh mengubah state: res=%s pay=%s", resStatus, payStatus)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM payment_events WHERE payment_attempt_id = $1::uuid", f.attempt); got != 3 {
		t.Fatalf("event non-sukses harus tercatat 3, dapat %d", got)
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
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	f.gateway.statusResult = f.successStatus()

	if err := f.pay.Reconcile(context.Background(), f.attempt); err != nil {
		t.Fatalf("reconcile: %v", err)
	}
	if f.gateway.statusCalls != 1 || f.gateway.statusInvoice != f.merchantRef {
		t.Fatalf("status calls=%d invoice=%q", f.gateway.statusCalls, f.gateway.statusInvoice)
	}
	resStatus, payStatus := f.status(t)
	if resStatus != "confirmed" || payStatus != "paid" {
		t.Fatalf("rekonsiliasi harus mengonfirmasi: res=%s pay=%s", resStatus, payStatus)
	}
}

func TestRekonsiliasiOrderBelumAdaTidakError(t *testing.T) {
	f := newFixture(t)
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	f.gateway.statusErr = &doku.Error{StatusCode: 404, Message: "order belum ada"}
	if err := f.pay.Reconcile(context.Background(), f.attempt); err != nil {
		t.Fatalf("reconcile 404 tidak boleh error: %v", err)
	}
	resStatus, payStatus := f.status(t)
	if resStatus != "awaiting_payment" || payStatus != "pending" {
		t.Fatalf("state berubah: res=%s pay=%s", resStatus, payStatus)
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
