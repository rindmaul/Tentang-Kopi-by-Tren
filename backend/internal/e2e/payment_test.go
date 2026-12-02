// Package e2e menguji alur pembayaran dari depan ke belakang dengan DOKU tiruan.
//
// Test di package lain memeriksa satu lapisan. Test di sini memeriksa bahwa
// lapisan-lapisan itu benar-benarNyambung: order yang dibuat lewat HTTP,
// invoice yang dikirim ke DOKU, notifikasi yang kembali, sampai status order
// berubah. Kegagalan korelasi antar lapisan hanya terlihat di sini.
package e2e

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/dokunotify"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/order"
)

const notificationPath = "/v1/payments/doku/notification"

// fakeDoku adalah server tiruan DOKU yang mencatat path dan body terakhir.
// fakeDoku adalah server tiruan DOKU yang mencatat invoice terakhir yang
// diterimanya.
type fakeDoku struct {
	srv     *httptest.Server
	client  *doku.Client
	invoice string
	// reject membuat DOKU tiruan menolak pembuatan pembayaran.
	reject bool
}

func newFakeDoku(t *testing.T) *fakeDoku {
	t.Helper()
	f := &fakeDoku{}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.invoice = invoiceFromBody(r)
		if f.reject {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"message":["invoice number sudah dipakai"]}`))
			return
		}
		_, _ = w.Write([]byte(`{"redirect_url":"https://pay.example/va"}`))
	}))
	t.Cleanup(f.srv.Close)
	f.client = doku.New(&http.Client{}, f.srv.URL, "MCH-1", "secret", "newline")
	return f
}

// invoiceFromBody membaca invoice_number dari body create tanpa parse penuh.
func invoiceFromBody(r *http.Request) string {
	buf := new(bytes.Buffer)
	_, _ = buf.ReadFrom(r.Body)
	const key = `"invoice_number":"`
	i := bytes.Index(buf.Bytes(), []byte(key))
	if i < 0 {
		return ""
	}
	rest := buf.Bytes()[i+len(key):]
	j := bytes.Index(rest, []byte(`"`))
	if j < 0 {
		return ""
	}
	return string(rest[:j])
}

// stack menyatukan service order, handler HTTP, dan handler notifikasi dengan
// satu store, seperti yang dijalankan di cmd/api.
type stack struct {
	handler *httpapi.Handler
	service *order.Service
	store   order.Store
	doku    *fakeDoku
}

func newStack(t *testing.T) *stack {
	t.Helper()
	repo, err := catalog.NewMemory()
	if err != nil {
		t.Fatalf("catalog: %v", err)
	}
	f := newFakeDoku(t)
	store := order.NewMemoryStore()
	svc := &order.Service{Catalog: repo, Payments: doku.NewGateway(f.client, 0), Store: store}
	return &stack{
		handler: &httpapi.Handler{Catalog: repo, Orders: svc},
		service: svc,
		store:   store,
		doku:    f,
	}
}

func (s *stack) createOrder(t *testing.T) map[string]any {
	t.Helper()
	body := `{"items":[{"menuId":"kopi-dingin-americano","qty":2}],"channel":"va"}`
	rec := httptest.NewRecorder()
	s.handler.CreateOrder(rec, httptest.NewRequest(http.MethodPost, "/v1/orders", bytes.NewReader([]byte(body))))
	if rec.Code != http.StatusCreated {
		t.Fatalf("create order: %d %s", rec.Code, rec.Body.String())
	}
	var out map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("decode create response: %v", err)
	}
	return out
}

func (s *stack) notify(t *testing.T, invoice string, amount int64, dokuStatus string) *httptest.ResponseRecorder {
	t.Helper()
	payload := `{"order":{"invoice_number":"` + invoice + `","amount":` + strconv.FormatInt(amount, 10) + `},` +
		`"transaction":{"status":"` + dokuStatus + `","date":"2026-10-07T10:00:00Z"},` +
		`"service":{"id":"VIRTUAL_ACCOUNT"},"acquirer":{"id":"DOKU"},` +
		`"channel":{"id":"VIRTUAL_ACCOUNT_DOKU"},` +
		`"virtual_account_info":{"virtual_account_number":"8880000001"}}`
	req := httptest.NewRequest(http.MethodPost, notificationPath, bytes.NewReader([]byte(payload)))
	req.Header.Set("Request-Id", "rid-1")
	req.Header.Set("Request-Timestamp", "2026-10-07T10:00:00Z")
	req.Header.Set("Signature", s.doku.client.Sign("rid-1", "2026-10-07T10:00:00Z", notificationPath, doku.Digest([]byte(payload))))
	rec := httptest.NewRecorder()
	(&dokunotify.Handler{
		Verify: s.doku.client,
		Orders: s.store,
		Clock:  func() string { return "2026-10-07T10:00:01Z" },
		OnError: func(e error) {
			t.Logf("notifikasi ditolak: %v", e)
		},
	}).Serve(rec, req)
	return rec
}

// TestCreateThenWebhookMarksOrderPaid adalah alur utama: create → bayar →
// notifikasi → status paid.
//
// Test ini mengunci dua hal yang pernah rusak tanpa terdeteksi. Invoice harus
// sama persis dengan yang dikirim ke DOKU, karena notifikasi hanya membawa
// invoice number. Dan notifikasi harus mengubah status order, bukan hanya
// dijawab 200.
func TestCreateThenWebhookMarksOrderPaid(t *testing.T) {
	s := newStack(t)
	created := s.createOrder(t)

	order0 := created["order"].(map[string]any)
	invoice := order0["invoiceNumber"].(string)
	id := order0["id"].(string)
	total := int64(order0["total"].(float64))

	// Invoice yang dikirim ke DOKU harus sama persis dengan invoice order.
	// Kalau berbeda, notifikasi hanya membawa invoice number dan order tidak
	// akan pernah ditemukan.
	if s.doku.invoice != invoice {
		t.Fatalf("invoice ke DOKU harus sama dengan invoice order: doku=%q order=%q", s.doku.invoice, invoice)
	}

	rec := s.notify(t, invoice, total, doku.DokuStatusSuccess)
	if rec.Code != http.StatusOK {
		t.Fatalf("notifikasi sah harus 200, dapat %d: %s", rec.Code, rec.Body.String())
	}

	got, err := s.service.Get(t.Context(), id)
	if err != nil {
		t.Fatalf("get order: %v", err)
	}
	if got.Order.Status != model.StatusPaid {
		t.Fatalf("status order harus paid, dapat %s", got.Order.Status)
	}
	if got.Order.PaidAt == nil || *got.Order.PaidAt != "2026-10-07T10:00:01Z" {
		t.Fatalf("paidAt harus terisi dari notifikasi: %v", got.Order.PaidAt)
	}
}

// TestWebhookForOtherInvoiceIsNotAcknowledged memastikan pembayaran untuk
// invoice lain tidak menandai order ini sebagai paid.
func TestWebhookForOtherInvoiceIsNotAcknowledged(t *testing.T) {
	s := newStack(t)
	created := s.createOrder(t)
	order0 := created["order"].(map[string]any)
	total := int64(order0["total"].(float64))

	rec := s.notify(t, "20261007-000000000", total, doku.DokuStatusSuccess)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("invoice asing harus 503 supaya DOKU retry, dapat %d", rec.Code)
	}

	got, err := s.service.Get(t.Context(), order0["id"].(string))
	if err != nil {
		t.Fatalf("get order: %v", err)
	}
	if got.Order.Status != model.StatusPending {
		t.Fatalf("order harus tetap pending, dapat %s", got.Order.Status)
	}
}

// TestWebhookWrongAmountIsNotPaid memastikan nominal yang tidak sama tidak
// menandai pesanan paid.
func TestWebhookWrongAmountIsNotPaid(t *testing.T) {
	s := newStack(t)
	created := s.createOrder(t)
	order0 := created["order"].(map[string]any)
	invoice := order0["invoiceNumber"].(string)

	rec := s.notify(t, invoice, 1, doku.DokuStatusSuccess)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("nominal beda harus 503, dapat %d", rec.Code)
	}
	got, err := s.service.Get(t.Context(), order0["id"].(string))
	if err != nil {
		t.Fatalf("get order: %v", err)
	}
	if got.Order.Status != model.StatusPending {
		t.Fatalf("order harus tetap pending, dapat %s", got.Order.Status)
	}
}

// TestExpiredNotificationMarksOrderExpired memetakan EXPIRED ke status
// expired, bukan pending. Notifikasi dengan status tidak dikenal harus
// membiarkan order pending.
func TestExpiredNotificationMarksOrderExpired(t *testing.T) {
	cases := map[string]model.Status{
		doku.DokuStatusExpired:  model.StatusExpired,
		doku.DokuStatusFailed:   model.StatusFailed,
		doku.DokuStatusRefunded: model.StatusRefunded,
		doku.DokuStatusPending:  model.StatusPending,
		"STATUS-MENARIK":        model.StatusPending,
	}
	for dokuStatus, want := range cases {
		s := newStack(t)
		created := s.createOrder(t)
		order0 := created["order"].(map[string]any)
		invoice := order0["invoiceNumber"].(string)
		total := int64(order0["total"].(float64))

		s.notify(t, invoice, total, dokuStatus)
		got, err := s.service.Get(t.Context(), order0["id"].(string))
		if err != nil {
			t.Fatalf("get order: %v", err)
		}
		if got.Order.Status != want {
			t.Errorf("notifikasi %q harus jadi %s, dapat %s", dokuStatus, want, got.Order.Status)
		}
	}
}

// TestDuplicatePaidNotificationIgnored memastikan pengulangan notifikasi tidak
// mengubah apa pun.
func TestDuplicatePaidNotificationIgnored(t *testing.T) {
	s := newStack(t)
	created := s.createOrder(t)
	order0 := created["order"].(map[string]any)
	invoice := order0["invoiceNumber"].(string)
	total := int64(order0["total"].(float64))
	id := order0["id"].(string)

	s.notify(t, invoice, total, doku.DokuStatusSuccess)
	first, _ := s.service.Get(t.Context(), id)
	s.notify(t, invoice, total, doku.DokuStatusSuccess)
	second, _ := s.service.Get(t.Context(), id)

	if second.Order.Status != "paid" {
		t.Fatalf("status harus tetap paid, dapat %s", second.Order.Status)
	}
	if *first.Order.PaidAt != *second.Order.PaidAt {
		t.Fatalf("paidAt tidak boleh berubah: %s lalu %s", *first.Order.PaidAt, *second.Order.PaidAt)
	}
}

// TestInvalidSignatureRejected memastikan signature salah tidak mengubah
// status sama sekali.
func TestInvalidSignatureRejected(t *testing.T) {
	s := newStack(t)
	created := s.createOrder(t)
	order0 := created["order"].(map[string]any)
	invoice := order0["invoiceNumber"].(string)
	total := int64(order0["total"].(float64))

	payload := `{"order":{"invoice_number":"` + invoice + `","amount":` + strconv.FormatInt(total, 10) + `},` +
		`"transaction":{"status":"SUCCESS"}}`
	req := httptest.NewRequest(http.MethodPost, notificationPath, bytes.NewReader([]byte(payload)))
	req.Header.Set("Request-Id", "rid-1")
	req.Header.Set("Request-Timestamp", "2026-10-07T10:00:00Z")
	req.Header.Set("Signature", "HMACSHA256=palsu")
	rec := httptest.NewRecorder()
	(&dokunotify.Handler{Verify: s.doku.client, Orders: s.store}).Serve(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("signature palsu harus 401, dapat %d", rec.Code)
	}
	got, _ := s.service.Get(t.Context(), order0["id"].(string))
	if got.Order.Status != model.StatusPending {
		t.Fatalf("order harus tetap pending, dapat %s", got.Order.Status)
	}
}

// TestPaymentFailureKeepsOrder memastikan order tetap tercatat walau DOKU
// menolak. Kalau order hilang, pembayaran yang sebenarnya masuk-IP dannanti
// tidak akan menemukannya.
func TestPaymentFailureKeepsOrder(t *testing.T) {
	s := newStack(t)
	s.doku.reject = true
	body := `{"items":[{"menuId":"kopi-dingin-americano","qty":1}]}`
	rec := httptest.NewRecorder()
	s.handler.CreateOrder(rec, httptest.NewRequest(http.MethodPost, "/v1/orders", bytes.NewReader([]byte(body))))
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("gateway menolak harus 502, dapat %d: %s", rec.Code, rec.Body.String())
	}

	// Order harus ada supaya notifikasi berikutnya bisa dikorelasikan.
	if _, ok := s.store.GetByInvoice(s.doku.invoice); !ok {
		t.Fatal("order harus tetap tercatat agar notifikasi bisa mengorelasikannya")
	}
}
