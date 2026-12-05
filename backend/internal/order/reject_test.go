package order

import (
	"context"
	"testing"

	"github.com/tentang-kopi/backend/internal/model"
)

// TestCreateRejectsUnknownMenu memastikan id tak dikenal ditolak sebelum
// menyentuh gateway.
func TestCreateRejectsUnknownMenu(t *testing.T) {
	repo := &fakeCatalog{price: 10000}
	gw := &stubGateway{}
	svc := &Service{Catalog: repo, Payments: gw, Store: NewMemoryStore(), Clock: fixedClock}
	_, err := svc.Create(context.Background(), model.CreateOrderRequest{
		Items: []model.OrderItem{{MenuID: "tidak-ada", Qty: 1}},
	})
	if err == nil {
		t.Fatal("menu tak dikenal harus ditolak")
	}
	if gw.amount != 0 {
		t.Fatal("gateway tidak boleh dipanggil untuk input tidak valid")
	}
}

// TestPaymentFailureMapped memastikan kegagalan gateway dibungkus ErrPayment.
func TestPaymentFailureMapped(t *testing.T) {
	repo := &fakeCatalog{price: 10000}
	gw := &stubGateway{err: context.DeadlineExceeded}
	svc := &Service{Catalog: repo, Payments: gw, Store: NewMemoryStore(), Clock: fixedClock}
	_, err := svc.Create(context.Background(), model.CreateOrderRequest{
		Items: []model.OrderItem{{MenuID: "a", Qty: 1}},
	})
	var pay *ErrPayment
	if !errorsAs(err, &pay) {
		t.Fatalf("harus ErrPayment, dapat %T", err)
	}
}
