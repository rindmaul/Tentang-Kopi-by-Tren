package order

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payments"
)

func newTestService() (*Service, *memoryStore, *stubGateway) {
	store := newStore()
	gw := &stubGateway{result: payments.Result{RedirectURL: "https://pay.example/x"}}
	return &Service{
		Catalog:  &fakeCatalog{price: 17500},
		Payments: gw,
		Store:    store,
	}, store, gw
}

// TestConcurrentOrdersHaveUniqueInvoices adalah regression test untuk order
// yang saling menimpa.
//
// Nomor invoice dengan presisi detik saja membuat semua order paralel berbagi
// ID dan invoice yang sama, sehingga map store menimpa order sebelumnya.
func TestConcurrentOrdersHaveUniqueInvoices(t *testing.T) {
	svc, store, _ := newTestService()
	const n = 25
	ids := make(chan string, n)
	invoices := make(chan string, n)
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			res, err := svc.Create(context.Background(), model.CreateOrderRequest{
				Items: []model.OrderItem{{MenuID: "kopi-dingin-americana", Qty: 1}},
			})
			if err != nil {
				t.Errorf("create: %v", err)
				return
			}
			ids <- res.Order.ID
			invoices <- res.Order.InvoiceNo
		}()
	}
	wg.Wait()
	close(ids)
	close(invoices)

	seenID := map[string]bool{}
	for id := range ids {
		if seenID[id] {
			t.Fatalf("id order berulang: %s", id)
		}
		seenID[id] = true
	}
	seenInvoice := map[string]bool{}
	for inv := range invoices {
		if seenInvoice[inv] {
			t.Fatalf("nomor invoice berulang: %s", inv)
		}
		seenInvoice[inv] = true
		if len(inv) > 24 {
			t.Fatalf("nomor invoice melebihi batas DOKU 24 karakter (%d): %s", len(inv), inv)
		}
	}
	if len(seenID) != n || len(seenInvoice) != n {
		t.Fatalf("harap %d order unik, dapat %d id dan %d invoice", n, len(seenID), len(seenInvoice))
	}
	// Store harus menyimpan semua order, bukan cuma yang terakhir.
	for id := range seenID {
		if _, ok := store.Get(id); !ok {
			t.Fatalf("order %s hilang dari store", id)
		}
	}
}

// TestStorePutIfAbsent menolak invoice yang sudah dipakai.
//
// Ini yang mencegah overwrite diam-diam. Kalau PutIfAbsent tidak menolak, dua
// order dengan invoice sama akan saling menimpa dan satu pembayaran hilang.
func TestStorePutIfAbsent(t *testing.T) {
	s := newStore()
	first := model.Order{ID: "ord_1", InvoiceNo: "INV-1", Total: 100}
	if err := s.PutIfAbsent(first); err != nil {
		t.Fatalf("put pertama: %v", err)
	}
	dup := model.Order{ID: "ord_2", InvoiceNo: "INV-1", Total: 999}
	if err := s.PutIfAbsent(dup); err == nil {
		t.Fatal("invoice duplikat harus ditolak")
	}
	got, ok := s.Get("ord_1")
	if !ok || got.Total != 100 {
		t.Fatalf("order asli harus utuh: %+v", got)
	}
	if _, ok := s.Get("ord_2"); ok {
		t.Fatal("order duplikat tidak boleh tersimpan")
	}
}

// TestGetByInvoice mencari order lewat invoice number DOKU.
//
// Notifikasi DOKU hanya membawa invoice_number. Tanpa pencarian ini, webhook
// tidak pernah menemukan ordernya.
func TestGetByInvoice(t *testing.T) {
	s := newStore()
	if err := s.PutIfAbsent(model.Order{ID: "ord_20261007-abcdef1234", InvoiceNo: "20261007-abcdef1234", Total: 35000}); err != nil {
		t.Fatalf("put: %v", err)
	}
	got, ok := s.GetByInvoice("20261007-abcdef1234")
	if !ok {
		t.Fatal("order harus ditemukan lewat invoice number")
	}
	if got.ID != "ord_20261007-abcdef1234" || got.Total != 35000 {
		t.Fatalf("order salah: %+v", got)
	}
	if _, ok := s.GetByInvoice("tidak-ada"); ok {
		t.Fatal("invoice asing harus tidak ditemukan")
	}
}

// TestExpiryDipakai memastikan masa berlaku pesanan mengikuti konfigurasi,
// bukan default 24 jam yang selalu dipakai sebelumnya.
func TestExpiryDipakai(t *testing.T) {
	svc, _, _ := newTestService()
	svc.Clock = fixedClock
	svc.Expiry = time.Hour
	res, err := svc.Create(context.Background(), model.CreateOrderRequest{
		Items: []model.OrderItem{{MenuID: "kopi-dingin-americana", Qty: 1}},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if want := "2026-10-07T13:00:00Z"; res.ExpiresAt != want {
		t.Fatalf("expiry harus 1 jam dari clock: harap %s, dapat %s", want, res.ExpiresAt)
	}
}

// TestGatewayExpiryMenang memastikan masa berlaku dari gateway lebih
// dipercaya daripada perhitungan lokal.
func TestGatewayExpiryMenang(t *testing.T) {
	svc, _, gw := newTestService()
	svc.Clock = fixedClock
	gw.result = payments.Result{
		RedirectURL: "https://pay.example/x",
		ExpiresAt:   "2026-10-07T12:30:00Z",
	}
	res, err := svc.Create(context.Background(), model.CreateOrderRequest{
		Items: []model.OrderItem{{MenuID: "kopi-dingin-americana", Qty: 1}},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if res.ExpiresAt != "2026-10-07T12:30:00Z" {
		t.Fatalf("expiry dari gateway harus menang, dapat %s", res.ExpiresAt)
	}
}

// TestOrderExistsAfterPaymentFailure memastikan order tetap tercatat walau
// gateway menolak.
//
// Kalau order dihapus saat Charge gagal, pembayaran yang sebenarnya masuk
// kemudian tidak akan menemukan ordernya.
func TestOrderExistsAfterPaymentFailure(t *testing.T) {
	svc, store, gw := newTestService()
	gw.err = errGatewayDown{}
	_, err := svc.Create(context.Background(), model.CreateOrderRequest{
		Items: []model.OrderItem{{MenuID: "kopi-dingin-americana", Qty: 1}},
	})
	if err == nil {
		t.Fatal("gateway gagal harus jadi error")
	}
	if len(store.data) != 1 {
		t.Fatalf("order harus tetap tercatat, dapat %d entry", len(store.data))
	}
}

// TestRefreshStatusUpdatesOrder memastikan polling status benar-benar menyimpan
// hasil ke store.
func TestRefreshStatusUpdatesOrder(t *testing.T) {
	svc, store, gw := newTestService()
	gw.status = payments.StatusPaid
	res, err := svc.Create(context.Background(), model.CreateOrderRequest{
		Items: []model.OrderItem{{MenuID: "kopi-dingin-americana", Qty: 1}},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	got, err := svc.Get(context.Background(), res.Order.ID)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if got.Order.Status != model.StatusPaid {
		t.Fatalf("status harus paid, dapat %s", got.Order.Status)
	}
	stored, ok := store.Get(res.Order.ID)
	if !ok || stored.Status != model.StatusPaid {
		t.Fatalf("status harus tersimpan di store: %+v", stored)
	}
}

type errGatewayDown struct{}

func (errGatewayDown) Error() string { return "gateway tidak tersedia" }
