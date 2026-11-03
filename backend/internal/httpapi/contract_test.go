package httpapi

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/order"
	"github.com/tentang-kopi/backend/internal/payments"
)

// notFoundService selalu mengembalikan order.ErrNotFound seperti store kosong.
type notFoundService struct{}

func (notFoundService) Create(context.Context, model.CreateOrderRequest) (model.CreateOrderResponse, error) {
	return model.CreateOrderResponse{}, errors.New("tidak dipakai")
}

func (notFoundService) Get(context.Context, string) (model.CreateOrderResponse, error) {
	return model.CreateOrderResponse{}, &order.ErrNotFound{Message: "pesanan tidak ditemukan"}
}

func handlerWithService(t *testing.T, svc *order.Service) *Handler {
	t.Helper()
	repo, err := catalog.NewMemory()
	if err != nil {
		t.Fatalf("catalog: %v", err)
	}
	return &Handler{Catalog: repo, Orders: svc}
}

func orderBody(channel string) string {
	b := `{"items":[{"menuId":"kopi-dingin-americano","qty":1}]`
	if channel != "" {
		b += `,"channel":"` + channel + `"`
	}
	return b + `}`
}

// TestUnknownOrderReturns404 memastikan order yang tidak ada dijawab 404
// order_not_found, bukan 400 invalid_order.
//
// 400 membuat client mengira permintaannya salah; 404_order_not_found yang
// benar supaya client tahu harus refresh.
func TestUnknownOrderReturns404(t *testing.T) {
	h := testHandler(t)
	h.Orders = notFoundService{}
	req := httptest.NewRequest(http.MethodGet, "/v1/orders/ord_tidak-ada", nil)
	req.SetPathValue("id", "ord_tidak-ada")
	rec := httptest.NewRecorder()
	h.GetOrder(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("order tak dikenal harus 404, dapat %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "order_not_found") {
		t.Fatalf("kode error harus order_not_found, dapat %s", rec.Body.String())
	}
}

// TestCreateOrderRejectsTwoJSONObjects memastikan dua JSON berurutan ditolak.
// Decoder hanya membaca nilai pertama tanpa cek, jadi body kedua diam-diam
// diabaikan.
func TestCreateOrderRejectsTwoJSONObjects(t *testing.T) {
	body := orderBody("") + `{"items":[]}`
	req := httptest.NewRequest(http.MethodPost, "/v1/orders", strings.NewReader(body))
	rec := httptest.NewRecorder()
	testHandler(t).CreateOrder(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("dua objek JSON harus 400, dapat %d", rec.Code)
	}
}

// TestCreateOrderRejectsUnsupportedChannel memastikan channel yang tidak punya
// adapter ditolak, bukan diteruskan sebagai VA.
//
// Client yang mengirim qris akan mendapat VA yang salah tanpa itu.
func TestCreateOrderRejectsUnsupportedChannel(t *testing.T) {
	for _, channel := range []string{"qris", "ewallet", "card"} {
		req := httptest.NewRequest(http.MethodPost, "/v1/orders", strings.NewReader(orderBody(channel)))
		rec := httptest.NewRecorder()
		testHandler(t).CreateOrder(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Errorf("channel %s harus 400, dapat %d", channel, rec.Code)
		}
	}
}

// TestCreateOrderAcceptsVA memastikan channel yang ada adapternya tetap
// diterima, supaya containment tidak kills seluruh API.
func TestCreateOrderAcceptsVA(t *testing.T) {
	svc := &order.Service{
		Catalog:  mustCatalog(t),
		Payments: &okGateway{},
		Store:    order.NewMemoryStore(),
	}
	h := handlerWithService(t, svc)
	req := httptest.NewRequest(http.MethodPost, "/v1/orders", strings.NewReader(orderBody("va")))
	rec := httptest.NewRecorder()
	h.CreateOrder(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("channel va harus 201, dapat %d: %s", rec.Code, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"paymentUrl"`) {
		t.Fatalf("respons harus berisi paymentUrl: %s", rec.Body.String())
	}
}

// TestConcurrentCreateOrder memastikan request paralel menghasilkan order
// berbeda. Ini end-to-end melalui HTTP, termasuk lewat mutex store.
func TestConcurrentCreateOrder(t *testing.T) {
	svc := &order.Service{
		Catalog:  mustCatalog(t),
		Payments: &okGateway{},
		Store:    order.NewMemoryStore(),
	}
	h := handlerWithService(t, svc)
	const n = 20
	ids := make(chan string, n)
	done := make(chan struct{})
	for i := 0; i < n; i++ {
		go func() {
			defer func() { done <- struct{}{} }()
			req := httptest.NewRequest(http.MethodPost, "/v1/orders", strings.NewReader(orderBody("")))
			rec := httptest.NewRecorder()
			h.CreateOrder(rec, req)
			if rec.Code != http.StatusCreated {
				t.Errorf("order paralel harus 201, dapat %d", rec.Code)
				return
			}
			ids <- rec.Body.String()
		}()
	}
	for i := 0; i < n; i++ {
		<-done
	}
	close(ids)
	seen := map[string]bool{}
	for body := range ids {
		id := extractID(body)
		if id == "" {
			t.Fatalf("tidak bisa ambil id dari %s", body)
		}
		if seen[id] {
			t.Fatalf("id order paralel berulang: %s", id)
		}
		seen[id] = true
	}
	if len(seen) != n {
		t.Fatalf("harap %d order unik, dapat %d", n, len(seen))
	}
}

// extractID mengambil nilai field pertama dari JSON tanpa parse penuh.
func extractID(body string) string {
	const key = `"id":"`
	i := strings.Index(body, key)
	if i < 0 {
		return ""
	}
	rest := body[i+len(key):]
	j := strings.Index(rest, `"`)
	if j < 0 {
		return ""
	}
	return rest[:j]
}

type okGateway struct{}

func (okGateway) Charge(context.Context, payments.Charge) (payments.Result, error) {
	return payments.Result{RedirectURL: "https://pay.example/x"}, nil
}

func (okGateway) Status(context.Context, string) (payments.Status, error) {
	return payments.StatusPending, nil
}

func mustCatalog(t *testing.T) *catalog.Memory {
	t.Helper()
	repo, err := catalog.NewMemory()
	if err != nil {
		t.Fatalf("catalog: %v", err)
	}
	return repo
}

var _ = time.Second
