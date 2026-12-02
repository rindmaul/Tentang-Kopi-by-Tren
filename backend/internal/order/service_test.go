package order

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payments"
)

// stubGateway mengembalikan hasil yang sudah ditentukan supaya test tidak
// menyentuh jaringan.
type stubGateway struct {
	mu     sync.Mutex
	result payments.Result
	status payments.Status
	err    error
	amount int64
}

func (s *stubGateway) Charge(_ context.Context, c payments.Charge) (payments.Result, error) {
	s.mu.Lock()
	s.amount = c.Amount
	s.mu.Unlock()
	return s.result, s.err
}

func (s *stubGateway) Status(context.Context, string) (payments.Status, error) {
	return s.status, s.err
}

func fixedClock() time.Time {
	return time.Date(2026, 10, 7, 12, 0, 0, 0, time.UTC)
}

// TestValidate menolak input yang tidak masuk akal.
func TestValidate(t *testing.T) {
	cases := []struct {
		name string
		req  model.CreateOrderRequest
		ok   bool
	}{
		{"kosong", model.CreateOrderRequest{}, false},
		{"tanpa menuId", model.CreateOrderRequest{Items: []model.OrderItem{{Qty: 1}}}, false},
		{"qty nol", model.CreateOrderRequest{Items: []model.OrderItem{{MenuID: "a", Qty: 0}}}, false},
		{"duplikat", model.CreateOrderRequest{Items: []model.OrderItem{
			{MenuID: "a", Qty: 1}, {MenuID: "a", Qty: 2},
		}}, false},
		{"channel aneh", model.CreateOrderRequest{
			Items: []model.OrderItem{{MenuID: "a", Qty: 1}}, Channel: "tunai",
		}, false},
		{"valid", model.CreateOrderRequest{
			Items: []model.OrderItem{{MenuID: "a", Qty: 2}}, Channel: "va",
		}, true},
	}
	for _, c := range cases {
		err := c.req.Validate()
		if c.ok && err != nil {
			t.Errorf("%s: harus valid, dapat %v", c.name, err)
		}
		if !c.ok && err == nil {
			t.Errorf("%s: harus ditolak", c.name)
		}
	}
}

// TestCreateComputesTotal memastikan harga dihitung dari katalog, bukan dari
// nilai yang dikirim client.
func TestCreateComputesTotal(t *testing.T) {
	repo := &fakeCatalog{price: 17500}
	gw := &stubGateway{result: payments.Result{RedirectURL: "https://pay.example/x"}}
	svc := &Service{Catalog: repo, Payments: gw, Store: NewMemoryStore(), Clock: fixedClock}
	req := model.CreateOrderRequest{Items: []model.OrderItem{
		{MenuID: "kopi-dingin-americana", Qty: 2, UnitPrice: 1},
		{MenuID: "kopi-dingin-americano", Qty: 1, UnitPrice: 999999},
	}}
	req.Items[1].MenuID = "kopi-dingin-cafe-latte"
	res, err := svc.Create(context.Background(), req)
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	// Dua item chilly: qty 2 dan qty 1. Harga dihitung dari katalog (17500),
	// bukan dari UnitPrice yang dikirim client (1 dan 999999).
	if want := int64(3 * 17500); res.Order.Total != want {
		t.Fatalf("total harus dari katalog: harap %d, dapat %d", want, res.Order.Total)
	}
	if gw.amount != res.Order.Total {
		t.Fatalf("jumlah(tagihan) harus sama dengan total order")
	}
	if res.PaymentURL != "https://pay.example/x" {
		t.Fatalf("payment url tidak diteruskan: %q", res.PaymentURL)
	}
	if res.Order.Status != model.StatusPending {
		t.Fatalf("status awal harus pending, dapat %s", res.Order.Status)
	}
}
