package dokunotify

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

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

func (f *fakeStore) Get(string) (model.Order, bool) { return f.order, f.exists }
func (f *fakeStore) UpdateStatus(_ string, s model.Status, _ string) {
	f.status = s
	f.calls++
}

func paidPayload() string {
	return `{"order":{"id":"INV-1","amount":"20000.00","status":"Paid"},` +
		`"payment":{"type":"Bank Transfer","status":"Settled","date":"2026-10-07T10:00:00+07:00"}}`
}

func post(handler http.HandlerFunc, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/v1/payments/doku/notification", strings.NewReader(body))
	rec := httptest.NewRecorder()
	handler(rec, req)
	return rec
}

// TestRejectsBadSignature memastikan signature salah ditolak sebelum payload
// diproses.
func TestRejectsBadSignature(t *testing.T) {
	store := &fakeStore{exists: true, order: model.Order{ID: "INV-1", Status: model.StatusPending}}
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
	store := &fakeStore{exists: true, order: model.Order{ID: "INV-1", Status: model.StatusPending}}
	h := &Handler{Verify: fakeVerify{}, Orders: store}
	rec := post(h.Serve, paidPayload())
	if rec.Code != http.StatusOK {
		t.Fatalf("harus 200, dapat %d", rec.Code)
	}
	if store.calls != 1 || store.status != model.StatusPaid {
		t.Fatalf("status harus jadi paid: calls=%d status=%s", store.calls, store.status)
	}
}
