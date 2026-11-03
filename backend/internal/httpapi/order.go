package httpapi

import (
	"errors"
	"net/http"

	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/order"
)

// CreateOrder melayani POST /v1/orders.
//
// Client hanya mengirim id menu dan jumlah. Harga dan total dihitung server.
func (h *Handler) CreateOrder(w http.ResponseWriter, r *http.Request) {
	var req model.CreateOrderRequest
	if !decodeBody(w, r, &req) {
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, r, http.StatusBadRequest, "invalid_order", err.Error())
		return
	}
	if h.Orders == nil {
		writeError(w, r, http.StatusServiceUnavailable, "orders_disabled", "pemesanan belum tersedia")
		return
	}
	res, err := h.Orders.Create(r.Context(), req)
	if err != nil {
		h.writeOrderError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, res)
}

// writeOrderError memetakan error domain ke status HTTP.
func (h *Handler) writeOrderError(w http.ResponseWriter, r *http.Request, err error) {
	var notFound *order.ErrNotFound
	var invalid *order.ErrInvalid
	var payment *order.ErrPayment
	switch {
	case errors.As(err, &notFound):
		writeError(w, r, http.StatusNotFound, "order_not_found", notFound.Message)
	case errors.As(err, &invalid):
		writeError(w, r, http.StatusBadRequest, "invalid_order", invalid.Message)
	case errors.As(err, &payment):
		h.log().Error("pembayaran gagal", "error", payment.Err)
		writeError(w, r, http.StatusBadGateway, "payment_failed", "pembayaran sedang tidak tersedia")
	default:
		h.log().Error("buat order", "error", err)
		writeError(w, r, http.StatusInternalServerError, "internal", "terjadi kesalahan")
	}
}

// GetOrder melayani GET /v1/orders/{id}.
func (h *Handler) GetOrder(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if h.Orders == nil || id == "" {
		writeError(w, r, http.StatusNotFound, "order_not_found", "pesanan tidak ditemukan")
		return
	}
	res, err := h.Orders.Get(r.Context(), id)
	if err != nil {
		h.writeOrderError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}
