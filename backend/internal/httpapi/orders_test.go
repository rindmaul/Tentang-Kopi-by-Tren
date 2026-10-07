package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOrderWithoutGatewayRejected(t *testing.T) {
	body := `{"items":[{"menuId":"kopi-dingin-americano","qty":1}]}`
	req := httptest.NewRequest(http.MethodPost, "/v1/orders", strings.NewReader(body))
	rec := httptest.NewRecorder()
	testHandler(t).CreateOrder(rec, req)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("tanpa gateway harus 503, dapat %d", rec.Code)
	}
}

func TestOrderRejectsUnknownField(t *testing.T) {
	body := `{"items":[{"menuId":"a","qty":1}],"harga":1000}`
	req := httptest.NewRequest(http.MethodPost, "/v1/orders", strings.NewReader(body))
	rec := httptest.NewRecorder()
	testHandler(t).CreateOrder(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("field tak dikenal harus 400, dapat %d", rec.Code)
	}
}
