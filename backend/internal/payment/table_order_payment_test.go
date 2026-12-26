package payment_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/tableorder"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

type mejaPayFixture struct {
	pool        *pgxpool.Pool
	orders      *tableorder.Service
	pay         *payment.Service
	gateway     *fakeGateway
	doku        *doku.Client
	clock       *time.Time
	token       string
	session     string
	orderID     string
	attemptID   string
	merchantRef string
}

func newMejaPayFixture(t *testing.T) *mejaPayFixture {
	t.Helper()
	pool := testsupport.New(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}
	clock := time.Date(2026, 11, 28, 14, 0, 0, 0, wib)
	clockFn := func() time.Time { return clock }
	orders, err := tableorder.New(pool, clockFn)
	if err != nil {
		t.Fatalf("tableorder service: %v", err)
	}
	orders.QRISEnabled = true
	orders.PaymentMinutes = 30
	orders.CashierTTL = 3 * time.Hour

	tables, err := orders.CreateTables(ctx, "staf@uji.id", 1, 1, "")
	if err != nil {
		t.Fatalf("meja: %v", err)
	}
	token := make([]byte, 32)
	if _, err := randRead(token); err != nil {
		t.Fatalf("token sesi: %v", err)
	}
	var session string
	if err := pool.QueryRow(ctx, `
		INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at)
		VALUES ($1, $2, now() + interval '1 day') RETURNING id::text`, token, token).Scan(&session); err != nil {
		t.Fatalf("sesi: %v", err)
	}
	order, err := orders.Create(ctx, session, "kunci-meja-1", tableorder.CreateInput{
		TableToken: tables[0].Token, CustomerName: "Rina", PaymentMethod: tableorder.MethodQRIS,
		ExpectedTotal: 55_000,
		Lines: []tableorder.LineInput{{
			ItemID: "kopi-dingin-cafe-latte", Quantity: 2,
			AddOns: []string{"tambahan-extra-shoot-espresso"}, Note: "es sedikit",
		}},
	})
	if err != nil {
		t.Fatalf("pesan qris: %v", err)
	}
	var attemptID, merchantRef string
	if err := pool.QueryRow(ctx, `
		SELECT id::text, merchant_reference FROM payment_attempts
		WHERE table_order_id = $1::uuid`, order.ID).Scan(&attemptID, &merchantRef); err != nil {
		t.Fatalf("payment attempt: %v", err)
	}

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
				TokenID:     "TOKEN-MEJA",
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
		PaymentMinutes:  30,
		ReturnURL:       testReturnURL,
		PublicBaseURL:   "https://kopi.test",
		NotificationURL: testNotificationURL,
	}
	return &mejaPayFixture{
		pool: pool, orders: orders, pay: paySvc, gateway: gateway, doku: client,
		clock: &clock, token: tables[0].Token, session: session,
		orderID: order.ID, attemptID: attemptID, merchantRef: merchantRef,
	}
}

// randRead kecil supaya file ini tidak menambah impor crypto/rand di fixture.
func randRead(b []byte) (int, error) {
	for i := range b {
		b[i] = byte(i*31 + 7)
	}
	return len(b), nil
}

func (f *mejaPayFixture) order(t *testing.T) tableorder.Order {
	t.Helper()
	o, err := f.orders.GetForStaff(context.Background(), f.orderID)
	if err != nil {
		t.Fatalf("baca pesanan: %v", err)
	}
	return o
}

func (f *mejaPayFixture) attemptStatus(t *testing.T) string {
	t.Helper()
	var status string
	if err := f.pool.QueryRow(context.Background(), `
		SELECT status FROM payment_attempts WHERE id = $1::uuid`, f.attemptID).Scan(&status); err != nil {
		t.Fatalf("status attempt: %v", err)
	}
	return status
}

func (f *mejaPayFixture) generate(t *testing.T) {
	t.Helper()
	if err := f.pay.Generate(context.Background(), f.attemptID); err != nil {
		t.Fatalf("generate Checkout: %v", err)
	}
}

func (f *mejaPayFixture) sendNotification(t *testing.T, requestID, status, amount, date string) {
	t.Helper()
	body := notificationBody(f.merchantRef, amount, status, date)
	header := http.Header{}
	ts := (*f.clock).Format(time.RFC3339)
	header.Set("Client-Id", clientID)
	header.Set("Request-Id", requestID)
	header.Set("Request-Timestamp", ts)
	header.Set("Signature", f.doku.Sign(requestID, ts, notifPath, doku.Digest(body)))
	got, err := f.pay.Ingest(context.Background(), header, body)
	if err != nil {
		t.Fatalf("ingest: %v", err)
	}
	if got != payment.IngestAccepted {
		t.Fatalf("ingest ditolak: %s", got)
	}
	var inboxID string
	if err := f.pool.QueryRow(context.Background(), `
		SELECT id::text FROM webhook_inbox WHERE request_id = $1`, requestID).Scan(&inboxID); err != nil {
		t.Fatalf("inbox: %v", err)
	}
	if err := f.pay.ProcessWebhook(context.Background(), inboxID); err != nil {
		t.Fatalf("process webhook: %v", err)
	}
}

func TestPesananMejaQRISGenerateDanWebhook(t *testing.T) {
	f := newMejaPayFixture(t)
	ctx := context.Background()

	// Sebelum worker jalan: pesanan menunggu bayar dan state preparing.
	awal := f.order(t)
	if awal.Payment == nil || awal.Payment.Provider != tableorder.ProviderDoku ||
		awal.Payment.State != tableorder.DokuPreparing || awal.Payment.CheckoutURL != "" {
		t.Fatalf("state awal salah: %+v", awal.Payment)
	}
	if f.attemptStatus(t) != "queued" {
		t.Fatalf("attempt awal harus queued")
	}
	if got := count(t, f.pool, "SELECT count(*) FROM jobs WHERE kind = 'payment_generate' AND entity_id = $1::uuid", f.attemptID); got != 1 {
		t.Fatalf("job generate = %d, mau 1", got)
	}

	f.generate(t)

	var body struct {
		Order struct {
			InvoiceNumber string `json:"invoice_number"`
			Amount        int64  `json:"amount"`
			Currency      string `json:"currency"`
			CallbackURL   string `json:"callback_url"`
		} `json:"order"`
		Payment struct {
			DueDate int      `json:"payment_due_date"`
			Methods []string `json:"payment_method_types"`
		} `json:"payment"`
		Customer struct {
			Name  string `json:"name"`
			Email string `json:"email"`
			Phone string `json:"phone"`
		} `json:"customer"`
		AdditionalInfo struct {
			OverrideNotificationURL string `json:"override_notification_url"`
		} `json:"additional_info"`
	}
	if err := json.Unmarshal(f.gateway.createBody, &body); err != nil {
		t.Fatalf("body Checkout: %v", err)
	}
	if body.Order.InvoiceNumber != f.merchantRef || body.Order.Amount != 55_000 ||
		body.Order.Currency != "IDR" || body.Customer.Name != "Rina" ||
		body.Customer.Email != "" || body.Customer.Phone != "" {
		t.Fatalf("permintaan Checkout salah: %+v", body)
	}
	wantReturn := "https://kopi.test/meja/" + f.token + "?v=status"
	if body.Order.CallbackURL != wantReturn {
		t.Fatalf("callback = %q, mau %q", body.Order.CallbackURL, wantReturn)
	}
	if len(body.Payment.Methods) != 1 || body.Payment.Methods[0] != "QRIS" {
		t.Fatalf("metode pembayaran = %v", body.Payment.Methods)
	}
	if body.AdditionalInfo.OverrideNotificationURL != testNotificationURL {
		t.Fatalf("notification URL = %q", body.AdditionalInfo.OverrideNotificationURL)
	}
	if f.attemptStatus(t) != "pending" {
		t.Fatalf("attempt setelah generate = %s", f.attemptStatus(t))
	}
	if _, err := f.pool.Exec(ctx, `
		UPDATE table_orders SET payment_deadline = $2 WHERE id = $1::uuid`,
		f.orderID, (*f.clock).Add(20*time.Minute)); err != nil {
		// Deadline boleh tidak diubah; ini hanya menyamakan fixture dengan expiry DOKU.
		_ = err
	}

	pending := f.order(t)
	if pending.Payment == nil || pending.Payment.State != tableorder.DokuPending ||
		pending.Payment.CheckoutURL != testCheckoutURL || pending.Payment.ExpiresAt == nil {
		t.Fatalf("state pending salah: %+v", pending.Payment)
	}

	f.sendNotification(t, "req-meja-1", "SUCCESS", "55000.00", (*f.clock).Add(time.Minute).Format(time.RFC3339))
	paid := f.order(t)
	if paid.Status != tableorder.StatusQueued || paid.PaidAt == nil || paid.PaidBy != "doku" {
		t.Fatalf("pesanan tidak masuk antrean setelah webhook: %+v", paid)
	}
	if paid.Payment == nil || paid.Payment.Provider != tableorder.ProviderDoku ||
		paid.Payment.State != tableorder.QRISPaid || paid.Payment.CheckoutURL != "" {
		t.Fatalf("state lunas salah: %+v", paid.Payment)
	}
	if f.attemptStatus(t) != "paid" {
		t.Fatalf("attempt tidak paid: %s", f.attemptStatus(t))
	}
	if got := count(t, f.pool, "SELECT count(*) FROM audit_log WHERE action = 'table_order_qris_confirmed' AND entity_id = $1", f.orderID); got != 1 {
		t.Fatalf("audit konfirmasi = %d, mau 1", got)
	}
	version := paid.Version

	// Webhook ganda tidak boleh mengubah versi atau mengirim ulang apa pun.
	f.sendNotification(t, "req-meja-2", "SUCCESS", "55000.00", (*f.clock).Add(time.Minute).Format(time.RFC3339))
	again := f.order(t)
	if again.Version != version || again.Status != tableorder.StatusQueued {
		t.Fatalf("webhook ganda mengubah pesanan: versi %d -> %d, status %s", version, again.Version, again.Status)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM audit_log WHERE action = 'table_order_qris_confirmed' AND entity_id = $1", f.orderID); got != 1 {
		t.Fatalf("audit ganda = %d, mau 1", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM payment_events WHERE payment_attempt_id = $1::uuid", f.attemptID); got < 2 {
		t.Fatalf("event pembayaran = %d, mau minimal 2", got)
	}
}

func TestPesananMejaQRISRekonsiliasi(t *testing.T) {
	f := newMejaPayFixture(t)
	f.generate(t)

	f.gateway.statusResult = &doku.StatusResponse{
		Order: doku.OrderStatus{
			InvoiceNumber: f.merchantRef,
			Amount:        doku.Amount(55_000),
			Status:        "ORDER_GENERATED",
		},
		Transaction: doku.Transaction{
			Status: doku.DokuStatusSuccess,
			Date:   (*f.clock).Add(2 * time.Minute).Format(time.RFC3339),
		},
	}
	if err := f.pay.Reconcile(context.Background(), f.attemptID); err != nil {
		t.Fatalf("rekonsiliasi: %v", err)
	}
	paid := f.order(t)
	if paid.Status != tableorder.StatusQueued || paid.PaidAt == nil || f.attemptStatus(t) != "paid" {
		t.Fatalf("rekonsiliasi tidak mengonfirmasi pesanan: %+v (attempt %s)", paid, f.attemptStatus(t))
	}
}

func TestPesananMejaQRISExpiryDanPembayaranTelat(t *testing.T) {
	f := newMejaPayFixture(t)
	f.generate(t)
	ctx := context.Background()

	// Paksa batas bayar lewat relatif terhadap now() database, karena sweeper
	// pesanan memakai now() database (bukan jam service).
	if _, err := f.pool.Exec(ctx, `
		UPDATE table_orders SET payment_deadline = now() - interval '1 minute' WHERE id = $1::uuid`, f.orderID); err != nil {
		t.Fatalf("paksa deadline: %v", err)
	}
	n, err := f.orders.ExpireUnpaid(ctx, 10)
	if err != nil {
		t.Fatalf("ExpireUnpaid: %v", err)
	}
	if n < 1 {
		t.Fatalf("ExpireUnpaid tidak mengakhiri pesanan")
	}
	expired := f.order(t)
	if expired.Status != tableorder.StatusExpired || f.attemptStatus(t) != "expired" {
		t.Fatalf("pesanan/attempt tidak expired: %s / %s", expired.Status, f.attemptStatus(t))
	}
	if expired.Payment == nil || expired.Payment.State != tableorder.DokuExpired {
		t.Fatalf("state expired salah: %+v", expired.Payment)
	}

	// Pembayaran yang telat masuk harus menjadi telaah kasir, bukan hilang.
	f.sendNotification(t, "req-meja-telat", "SUCCESS", "55000.00", (*f.clock).Add(3*time.Minute).Format(time.RFC3339))
	review := f.order(t)
	if review.Status != tableorder.StatusPaymentReview || review.PaidAt == nil || review.Payment == nil ||
		review.Payment.State != tableorder.QRISPaid || review.Payment.ClaimedAt == nil {
		t.Fatalf("pembayaran telat tidak masuk review: %+v / %+v", review, review.Payment)
	}
	if f.attemptStatus(t) != "paid" {
		t.Fatalf("attempt telat bukan paid: %s", f.attemptStatus(t))
	}
	// Kasir tidak boleh mengembalikan pembayaran DOKU ke "belum masuk".
	if _, err := f.orders.MarkPaymentMissing(ctx, "staf@uji.id", f.orderID, review.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("MarkPaymentMissing untuk DOKU: %v", err)
	}
	confirmed, err := f.orders.ConfirmPayment(ctx, "staf@uji.id", f.orderID, review.Version)
	if err != nil || confirmed.Status != tableorder.StatusQueued {
		t.Fatalf("konfirmasi manual pembayaran telat: %+v %v", confirmed, err)
	}
}

func TestPesananMejaQRISKegagalanTerminal(t *testing.T) {
	f := newMejaPayFixture(t)
	f.gateway.createErr = &doku.Error{StatusCode: 400, Message: "PAYMENT CHANNEL IS INACTIVE"}
	if err := f.pay.Generate(context.Background(), f.attemptID); err != nil {
		t.Fatalf("kegagalan terminal tidak boleh mengulang terus: %v", err)
	}
	o := f.order(t)
	if o.Status != tableorder.StatusAwaitingPayment || f.attemptStatus(t) != "failed" {
		t.Fatalf("terminal: pesanan %s, attempt %s", o.Status, f.attemptStatus(t))
	}
	if o.Payment == nil || o.Payment.State != tableorder.DokuFailed {
		t.Fatalf("state gagal salah: %+v", o.Payment)
	}
	if _, err := f.orders.ClaimPayment(context.Background(), f.orderID, f.session); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("klaim manual untuk DOKU harus ditolak: %v", err)
	}
	// Kasir tetap bisa menolong pelanggan dengan mencatat pembayaran manual.
	paid, err := f.orders.ConfirmPayment(context.Background(), "staf@uji.id", f.orderID, o.Version)
	if err != nil || paid.Status != tableorder.StatusQueued {
		t.Fatalf("fallback kasir: %+v %v", paid, err)
	}
}
