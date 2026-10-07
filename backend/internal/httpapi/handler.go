// Package httpapi berisi handler HTTP. Setiap file satu handler, SHORT.
package httpapi

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/model"
)

// Handler adalah kumpulan handler yang dipakai router.
type Handler struct {
	Catalog catalog.Repository
	Orders  OrderCreator
	Log     *slog.Logger
}

// OrderCreator membuat pesanan. Dipisah sebagai interface supaya handler
// tidak menguji logika pembayaran secara langsung.
type OrderCreator interface {
	Create(ctx context.Context, req model.CreateOrderRequest) (model.CreateOrderResponse, error)
	Get(ctx context.Context, id string) (model.CreateOrderResponse, error)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if body == nil {
		return
	}
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Error("encode response", "error", err)
	}
}

func writeError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, model.ErrorBody{Error: code, Message: message})
}

// decodeBody membaca JSON dengan batas ukuran dan prohibits unknown field
// supaya salah kirim field langsung ketahuan.
func decodeBody(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_body", "body tidak valid: "+err.Error())
		return false
	}
	return true
}
