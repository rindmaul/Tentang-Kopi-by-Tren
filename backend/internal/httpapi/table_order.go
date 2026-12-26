package httpapi

import (
	"errors"
	"net/http"
	"time"

	"github.com/tentang-kopi/backend/internal/apierr"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/tableorder"
)

// --- bentuk respons sesuai openapi/openapi.yaml ---

type diningTableDTO struct {
	Number int    `json:"number"`
	Label  string `json:"label"`
	Area   string `json:"area"`
}

type tableHoursDTO struct {
	Open  string `json:"open"`
	Close string `json:"close"`
}

type tableLimitsDTO struct {
	MaxLines      int `json:"maxLines"`
	MaxQuantity   int `json:"maxQuantity"`
	MaxAddOns     int `json:"maxAddOns"`
	MaxNoteLength int `json:"maxNoteLength"`
	MaxNameLength int `json:"maxNameLength"`
}

type tablePaymentDTO struct {
	QRIS           bool `json:"qris"`
	Cashier        bool `json:"cashier"`
	PaymentMinutes int  `json:"paymentMinutes"`
}

type tableInfoResponse struct {
	Table           diningTableDTO      `json:"table"`
	OrderingEnabled bool                `json:"orderingEnabled"`
	IsOpen          bool                `json:"isOpen"`
	Hours           *tableHoursDTO      `json:"hours"`
	Payment         tablePaymentDTO     `json:"payment"`
	AddOns          map[string][]string `json:"addOns"`
	Limits          tableLimitsDTO      `json:"limits"`
	ServerTime      string              `json:"serverTime"`
}

type tableOrderLineInputDTO struct {
	ItemID   string   `json:"itemId"`
	Quantity int      `json:"quantity"`
	AddOns   []string `json:"addOns"`
	Note     string   `json:"note,omitempty"`
}

type createTableOrderRequest struct {
	TableToken    string                   `json:"tableToken"`
	CustomerName  string                   `json:"customerName"`
	PaymentMethod string                   `json:"paymentMethod"`
	ExpectedTotal int64                    `json:"expectedTotal"`
	Lines         []tableOrderLineInputDTO `json:"lines"`
}

type tableOrderAddOnDTO struct {
	ItemID string `json:"itemId"`
	Name   string `json:"name"`
	Price  int64  `json:"price"`
}

type tableOrderLineDTO struct {
	ItemID    string               `json:"itemId"`
	Name      string               `json:"name"`
	Serving   string               `json:"serving,omitempty"`
	Quantity  int                  `json:"quantity"`
	UnitPrice int64                `json:"unitPrice"`
	LineTotal int64                `json:"lineTotal"`
	AddOns    []tableOrderAddOnDTO `json:"addOns"`
	Note      string               `json:"note,omitempty"`
}

type tableOrderPaymentDTO struct {
	Provider     string `json:"provider"`
	State        string `json:"state"`
	CheckoutURL  string `json:"checkoutUrl,omitempty"`
	QRContent    string `json:"qrContent,omitempty"`
	MerchantName string `json:"merchantName,omitempty"`
	ExpiresAt    string `json:"expiresAt,omitempty"`
	ClaimedAt    string `json:"claimedAt,omitempty"`
	MissingAt    string `json:"missingAt,omitempty"`
	PaidAt       string `json:"paidAt,omitempty"`
}

type tableOrderTimelineDTO struct {
	PaidAt       string `json:"paidAt,omitempty"`
	QueuedAt     string `json:"queuedAt,omitempty"`
	PreparingAt  string `json:"preparingAt,omitempty"`
	DeliveringAt string `json:"deliveringAt,omitempty"`
	CompletedAt  string `json:"completedAt,omitempty"`
	CancelledAt  string `json:"cancelledAt,omitempty"`
}

type tableOrderResponse struct {
	ID            string                `json:"id"`
	OrderNo       int                   `json:"orderNo"`
	DisplayNo     string                `json:"displayNo"`
	BusinessDate  string                `json:"businessDate"`
	Table         diningTableDTO        `json:"table"`
	CustomerName  string                `json:"customerName"`
	PaymentMethod string                `json:"paymentMethod"`
	Status        string                `json:"status"`
	Total         int64                 `json:"total"`
	Currency      string                `json:"currency"`
	Lines         []tableOrderLineDTO   `json:"lines"`
	Payment       *tableOrderPaymentDTO `json:"payment"`
	Timeline      tableOrderTimelineDTO `json:"timeline"`
	CancelReason  string                `json:"cancelReason,omitempty"`
	Version       int                   `json:"version"`
	CreatedAt     string                `json:"createdAt"`
	ServerTime    string                `json:"serverTime"`
}

type tableOrderListResponse struct {
	Orders []tableOrderResponse `json:"orders"`
}

// TableInfo melayani GET /v1/tables/{token}.
func (h *Handler) TableInfo(w http.ResponseWriter, r *http.Request) {
	if h.TableOrders == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "pemesanan dari meja belum tersedia")
		return
	}
	info, err := h.TableOrders.Info(r.Context(), r.PathValue("token"))
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	resp := tableInfoResponse{
		Table:           tableDTO(info.Table.Number, info.Table.Area),
		OrderingEnabled: info.Enabled,
		IsOpen:          info.State.Open,
		Payment: tablePaymentDTO{
			QRIS: info.QRISEnabled, Cashier: true, PaymentMinutes: info.PaymentMinutes,
		},
		AddOns: info.AddOns,
		Limits: tableLimitsDTO{
			MaxLines: tableorder.MaxLines, MaxQuantity: tableorder.MaxQuantity,
			MaxAddOns: tableorder.MaxAddOns, MaxNoteLength: tableorder.MaxNoteLength,
			MaxNameLength: tableorder.MaxNameLength,
		},
		ServerTime: info.ServerTime.UTC().Format(time.RFC3339),
	}
	if info.State.Opens != "" {
		resp.Hours = &tableHoursDTO{Open: info.State.Opens, Close: info.State.Close}
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, resp)
}

// CreateTableOrder melayani POST /v1/table-orders.
func (h *Handler) CreateTableOrder(w http.ResponseWriter, r *http.Request) {
	if h.TableOrders == nil || h.Sessions == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "pemesanan dari meja belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	if !isCSRFValid(r, guest) {
		writeError(w, r, http.StatusForbidden, apierr.CodeCSRFFailed, "token CSRF tidak cocok")
		return
	}
	idem := r.Header.Get("Idempotency-Key")
	if !uuidPattern.MatchString(idem) {
		writeError(w, r, http.StatusBadRequest, apierr.CodeInvalidBody, "Idempotency-Key harus UUID")
		return
	}
	var dto createTableOrderRequest
	if !decodeBody(w, r, &dto) {
		return
	}
	input := tableorder.CreateInput{
		TableToken: dto.TableToken, CustomerName: dto.CustomerName,
		PaymentMethod: dto.PaymentMethod, ExpectedTotal: dto.ExpectedTotal,
		Lines: make([]tableorder.LineInput, 0, len(dto.Lines)),
	}
	for _, line := range dto.Lines {
		input.Lines = append(input.Lines, tableorder.LineInput{
			ItemID: line.ItemID, Quantity: line.Quantity, AddOns: line.AddOns, Note: line.Note,
		})
	}
	order, err := h.TableOrders.Create(r.Context(), guest.ID, idem, input)
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusCreated, tableOrderToDTO(order))
}

// ListTableOrders melayani GET /v1/table-orders?tableToken=.
func (h *Handler) ListTableOrders(w http.ResponseWriter, r *http.Request) {
	if h.TableOrders == nil || h.Sessions == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "pemesanan dari meja belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	orders, err := h.TableOrders.ListForSession(r.Context(), guest.ID, r.URL.Query().Get("tableToken"))
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	resp := tableOrderListResponse{Orders: make([]tableOrderResponse, 0, len(orders))}
	for _, o := range orders {
		resp.Orders = append(resp.Orders, tableOrderToDTO(o))
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, resp)
}

// GetTableOrder melayani GET /v1/table-orders/{id}.
func (h *Handler) GetTableOrder(w http.ResponseWriter, r *http.Request) {
	h.withOwnOrder(w, r, false, func(id, sessionID string) (tableorder.Order, error) {
		return h.TableOrders.Get(r.Context(), id, sessionID)
	})
}

// CancelTableOrder melayani POST /v1/table-orders/{id}/cancel.
func (h *Handler) CancelTableOrder(w http.ResponseWriter, r *http.Request) {
	h.withOwnOrder(w, r, true, func(id, sessionID string) (tableorder.Order, error) {
		return h.TableOrders.Cancel(r.Context(), id, sessionID)
	})
}

// ClaimTableOrderPayment melayani POST /v1/table-orders/{id}/payment-claim:
// pelanggan menekan "Saya sudah bayar". Pesanan pindah ke jalur cek kasir,
// tidak langsung lunas.
func (h *Handler) ClaimTableOrderPayment(w http.ResponseWriter, r *http.Request) {
	h.withOwnOrder(w, r, true, func(id, sessionID string) (tableorder.Order, error) {
		return h.TableOrders.ClaimPayment(r.Context(), id, sessionID)
	})
}

// RefreshTableOrderPayment melayani POST /v1/table-orders/{id}/payment-refresh:
// mengantrekan rekonsiliasi status pembayaran DOKU untuk pesanan milik sesi.
func (h *Handler) RefreshTableOrderPayment(w http.ResponseWriter, r *http.Request) {
	if h.TableOrders == nil || h.Sessions == nil || h.Payments == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "pembayaran QRIS belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	if !isCSRFValid(r, guest) {
		writeError(w, r, http.StatusForbidden, apierr.CodeCSRFFailed, "token CSRF tidak cocok")
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "pesanan tidak ditemukan")
		return
	}
	if _, err := h.Payments.QueueTableOrderRefresh(r.Context(), id, guest.ID); err != nil {
		if errors.Is(err, payment.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "pesanan tidak ditemukan")
			return
		}
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "gagal memeriksa status pembayaran")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusAccepted, map[string]any{
		"status": "queued", "retryAfterSeconds": 10,
	})
}

// withOwnOrder menjalankan aksi atas pesanan milik sesi tamu saat ini.
func (h *Handler) withOwnOrder(w http.ResponseWriter, r *http.Request, mutation bool,
	run func(id, sessionID string) (tableorder.Order, error)) {
	if h.TableOrders == nil || h.Sessions == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "pemesanan dari meja belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	if mutation && !isCSRFValid(r, guest) {
		writeError(w, r, http.StatusForbidden, apierr.CodeCSRFFailed, "token CSRF tidak cocok")
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "pesanan tidak ditemukan")
		return
	}
	order, err := run(id, guest.ID)
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, tableOrderToDTO(order))
}

// writeTableOrderError memetakan error domain ke status HTTP. Dipakai jalur
// pelanggan maupun staf.
func (h *Handler) writeTableOrderError(w http.ResponseWriter, r *http.Request, err error) {
	var (
		verr   *tableorder.ValidationError
		closed *tableorder.ClosedError
		priced *tableorder.PriceChangedError
	)
	switch {
	case errors.As(err, &verr):
		apiErr := apierr.Invalid("pesanan tidak valid")
		for _, f := range verr.Fields {
			apiErr.WithField(f.Field, f.Message)
		}
		writeAPIError(w, r, apiErr)
	case errors.As(err, &closed):
		writeError(w, r, http.StatusConflict, "store_closed", closed.Error())
	case errors.As(err, &priced):
		writeError(w, r, http.StatusConflict, "price_changed", "harga berubah, muat ulang menu sebelum memesan")
	case errors.Is(err, tableorder.ErrTableNotFound):
		writeError(w, r, http.StatusNotFound, "table_not_found", "QR meja ini tidak berlaku")
	case errors.Is(err, tableorder.ErrOrderNotFound):
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "pesanan tidak ditemukan")
	case errors.Is(err, tableorder.ErrOrderingDisabled):
		writeError(w, r, http.StatusServiceUnavailable, "ordering_disabled", "pemesanan dari meja sedang dinonaktifkan")
	case errors.Is(err, tableorder.ErrPaymentUnavailable):
		writeError(w, r, http.StatusConflict, apierr.CodePaymentDisabled, "QRIS belum tersedia, pilih bayar di kasir")
	case errors.Is(err, tableorder.ErrPendingPaymentExists):
		writeError(w, r, http.StatusConflict, "pending_payment_exists", "masih ada pesanan QRIS yang belum dibayar")
	case errors.Is(err, tableorder.ErrIdempotencyMismatch):
		writeError(w, r, http.StatusConflict, apierr.CodeIdempotencyMismatch, "idempotency key dipakai untuk isi yang berbeda")
	case errors.Is(err, tableorder.ErrIdempotencyKey):
		writeError(w, r, http.StatusBadRequest, apierr.CodeInvalidBody, "Idempotency-Key tidak valid")
	case errors.Is(err, tableorder.ErrRateLimited):
		writeError(w, r, http.StatusTooManyRequests, apierr.CodeRateLimited, "terlalu banyak pesanan, tunggu sebentar atau panggil staf")
	case errors.Is(err, tableorder.ErrStaleVersion):
		writeError(w, r, http.StatusConflict, apierr.CodeStaleVersion, "data sudah berubah, muat ulang")
	case errors.Is(err, tableorder.ErrInvalidState):
		writeError(w, r, http.StatusConflict, "invalid_state", "status pesanan tidak mengizinkan aksi ini")
	case errors.Is(err, tableorder.ErrTableNumberTaken):
		writeError(w, r, http.StatusConflict, "table_number_taken", "nomor meja sudah dipakai")
	case errors.Is(err, tableorder.ErrBadInput):
		writeError(w, r, http.StatusUnprocessableEntity, apierr.CodeValidation, "input tidak valid")
	default:
		h.log().Error("pesanan meja", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "pemesanan sedang tidak tersedia")
	}
}

func tableDTO(number int, area string) diningTableDTO {
	return diningTableDTO{Number: number, Label: tableorder.TableLabel(number), Area: area}
}

func rfc3339(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func tableOrderLinesDTO(lines []tableorder.Line) []tableOrderLineDTO {
	out := make([]tableOrderLineDTO, 0, len(lines))
	for _, l := range lines {
		addOns := make([]tableOrderAddOnDTO, 0, len(l.AddOns))
		for _, a := range l.AddOns {
			addOns = append(addOns, tableOrderAddOnDTO{ItemID: a.ItemID, Name: a.Name, Price: a.Price})
		}
		out = append(out, tableOrderLineDTO{
			ItemID: l.ItemID, Name: l.Name, Serving: l.Serving, Quantity: l.Quantity,
			UnitPrice: l.UnitPrice, LineTotal: l.LineTotal, AddOns: addOns, Note: l.Note,
		})
	}
	return out
}

func tableOrderToDTO(o tableorder.Order) tableOrderResponse {
	resp := tableOrderResponse{
		ID: o.ID, OrderNo: o.OrderNo, DisplayNo: o.DisplayNo(), BusinessDate: o.BusinessDate,
		Table: tableDTO(o.TableNumber, o.TableArea), CustomerName: o.CustomerName,
		PaymentMethod: o.PaymentMethod, Status: o.Status,
		Total: o.Total, Currency: o.Currency, Lines: tableOrderLinesDTO(o.Lines),
		Timeline: tableOrderTimelineDTO{
			PaidAt: rfc3339(o.PaidAt), QueuedAt: rfc3339(o.QueuedAt),
			PreparingAt: rfc3339(o.PreparingAt), DeliveringAt: rfc3339(o.DeliveringAt),
			CompletedAt: rfc3339(o.CompletedAt), CancelledAt: rfc3339(o.CancelledAt),
		},
		CancelReason: o.CancelReason, Version: o.Version,
		CreatedAt: o.CreatedAt.UTC().Format(time.RFC3339), ServerTime: o.ServerTime.UTC().Format(time.RFC3339),
	}
	if p := o.Payment; p != nil {
		resp.Payment = &tableOrderPaymentDTO{
			Provider: p.Provider, State: p.State, CheckoutURL: p.CheckoutURL,
			QRContent: p.QRContent, MerchantName: p.MerchantName,
			ExpiresAt: rfc3339(p.ExpiresAt), ClaimedAt: rfc3339(p.ClaimedAt),
			MissingAt: rfc3339(p.MissingAt), PaidAt: rfc3339(p.PaidAt),
		}
	}
	return resp
}
