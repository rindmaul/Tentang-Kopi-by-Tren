package dokunotify

import (
	"net/http"
	"testing"

	"github.com/tentang-kopi/backend/internal/model"
)

// TestDuplicatePaidIgnored memastikan notifikasi ulang tidak menimpa paid.
func TestDuplicatePaidIgnored(t *testing.T) {
	store := &fakeStore{exists: true, order: model.Order{ID: "INV-1", Status: model.StatusPaid}}
	h := &Handler{Verify: fakeVerify{}, Orders: store}
	post(h.Serve, paidPayload())
	if store.calls != 0 {
		t.Fatal("pesanan yang sudah paid tidak boleh ditulis ulang")
	}
}

// TestPendingDoesNotOverwrite memastikan status pending tidak menimpa paid.
func TestPendingDoesNotOverwrite(t *testing.T) {
	store := &fakeStore{exists: true, order: model.Order{ID: "INV-1", Status: model.StatusPaid}}
	h := &Handler{Verify: fakeVerify{}, Orders: store}
	body := `{"order":{"id":"INV-1","status":"Pending"},"payment":{"status":"Pending"}}`
	post(h.Serve, body)
	if store.calls != 0 {
		t.Fatal("notifikasi pending tidak boleh menimpa status paid")
	}
}

// TestUnknownFieldIgnored memastikan field tambahan DOKU tidak menggagalkan.
func TestUnknownFieldIgnored(t *testing.T) {
	store := &fakeStore{exists: true, order: model.Order{ID: "INV-1", Status: model.StatusPending}}
	h := &Handler{Verify: fakeVerify{}, Orders: store}
	body := `{"order":{"id":"INV-1","status":"Paid"},"fieldBaru":{"x":1}}`
	rec := post(h.Serve, body)
	if rec.Code != http.StatusOK {
		t.Fatalf("field baru harus diterima, dapat %d", rec.Code)
	}
	if store.status != model.StatusPaid {
		t.Fatalf("status harus paid, dapat %s", store.status)
	}
}

type errFake struct{}

func (errFake) Error() string { return "signature salah" }
