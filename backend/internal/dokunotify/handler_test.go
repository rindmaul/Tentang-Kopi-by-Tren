package dokunotify

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/model"
)

// fakeVerify selalu mengembalikan error yang disetel test.
type fakeVerify struct{ err error }

func (f fakeVerify) VerifyNotification(string, string, string, []byte, string) error {
	return f.err
}

// fakeStore mencatat UpdateStatus yang dipanggil.
type fakeStore struct {
	order  model.Order
	exists bool
	status model.Status
	calls  int
}

func (f *fakeStore) GetByInvoice(string) (model.Order, bool) { return f.order, f.exists }

func (f *fakeStore) UpdateStatus(_ string, s model.Status, _ string) {
	f.status = s
	f.calls++
}

func paidPayload() string {
	return `{"order":{"invoice_number":"INV-1","amount":20000},` +
		`"transaction":{"status":"SUCCESS","date":"2026-10-07T10:00:00Z"}}`
}

func post(handler http.HandlerFunc, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/v1/payments/doku/notification", strings.NewReader(body))
	rec := httptest.NewRecorder()
	handler(rec, req)
	return rec
}

// fakeVerifier yang benar-benar menghitung signature, supaya test memeriksa
// nama header yang dipakai handler.
type realVerify struct{ client *doku.Client }

func (v realVerify) VerifyNotification(requestID, timestamp, target string, body []byte, got string) error {
	return v.client.VerifyNotification(requestID, timestamp, target, body, got)
}

// TestVerifyUsesDokuHeaderNames memastikan handler membaca header non-SNAP
// (Request-Id, Request-Timestamp) dan bukan X-Request-Id / X-Timestamp.
//
// Kalau handler salah baca nama header, signature selalu gagal dan tidak ada
// satu pun notifikasi yang pernah diterima.
func TestVerifyUsesDokuHeaderNames(t *testing.T) {
	c := doku.New(nil, "", "MCH-1", "secret", "newline")
	body := []byte(paidPayload())
	target := "/v1/payments/doku/notification"
	sig := c.Sign("rid-1", "2026-10-07T10:00:00Z", target, doku.Digest(body))

	store := &fakeStore{exists: true, order: model.Order{ID: "ord_INV-1", Status: model.StatusPending, Total: 20000}}
	h := &Handler{Verify: realVerify{client: c}, Orders: store}

	req := httptest.NewRequest(http.MethodPost, target, strings.NewReader(string(body)))
	req.Header.Set("Request-Id", "rid-1")
	req.Header.Set("Request-Timestamp", "2026-10-07T10:00:00Z")
	req.Header.Set("Signature", sig)
	rec := httptest.NewRecorder()
	h.Serve(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("signature dengan header DOKU harus diterima, dapat %d", rec.Code)
	}
	if store.status != model.StatusPaid {
		t.Fatalf("status harus paid, dapat %s", store.status)
	}
}

// TestRejectsBadSignature memastikan signature salah ditolak sebelum payload
// diproses.
func TestRejectsBadSignature(t *testing.T) {
	store := &fakeStore{exists: true, order: model.Order{ID: "ord_INV-1", Status: model.StatusPending, Total: 20000}}
	h := &Handler{Verify: fakeVerify{err: errFake{}}, Orders: store}
	rec := post(h.Serve, paidPayload())
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("signature salah harus 401, dapat %d", rec.Code)
	}
	if store.calls != 0 {
		t.Fatal("status order tidak boleh berubah saat signature ditolak")
	}
}

// TestAcceptsPaidNotification memastikan notifikasi sah mengubah status.
func TestAcceptsPaidNotification(t *testing.T) {
	store := &fakeStore{exists: true, order: model.Order{ID: "ord_INV-1", Status: model.StatusPending, Total: 20000}}
	h := &Handler{Verify: fakeVerify{}, Orders: store}
	rec := post(h.Serve, paidPayload())
	if rec.Code != http.StatusOK {
		t.Fatalf("harus 200, dapat %d", rec.Code)
	}
	if store.calls != 1 || store.status != model.StatusPaid {
		t.Fatalf("status harus jadi paid: calls=%d status=%s", store.calls, store.status)
	}
}

// TestUnknownOrderIsNotAcknowledged memastikan order yang tidak ada tidak
// dibalas 200. DOKU berhenti mencoba ulang setelah menerima 2xx, jadi 200 di
// sini membuang pembayaran tanpa jejak.
func TestUnknownOrderIsNotAcknowledged(t *testing.T) {
	store := &fakeStore{exists: false}
	h := &Handler{Verify: fakeVerify{}, Orders: store}
	rec := post(h.Serve, paidPayload())
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("order tak dikenal harus 503, dapat %d", rec.Code)
	}
	if store.calls != 0 {
		t.Fatal("tidak boleh ada perubahan status")
	}
}

// TestAmountMismatchIsNotPaid memastikan nominal yang tidak sama tidak
// menandai pesanan sebagai paid.
func TestAmountMismatchIsNotPaid(t *testing.T) {
	store := &fakeStore{exists: true, order: model.Order{ID: "ord_INV-1", Status: model.StatusPending, Total: 35000}}
	h := &Handler{Verify: fakeVerify{}, Orders: store}
	rec := post(h.Serve, paidPayload())
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("nominal beda harus 503, dapat %d", rec.Code)
	}
	if store.calls != 0 {
		t.Fatalf("pesanan tidak boleh jadi paid, dapat %s", store.status)
	}
}
