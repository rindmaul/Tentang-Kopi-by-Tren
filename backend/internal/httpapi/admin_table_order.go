package httpapi

import (
	"net/http"
	"time"

	"github.com/tentang-kopi/backend/internal/apierr"
	"github.com/tentang-kopi/backend/internal/tableorder"
)

type adminTableOrderDTO struct {
	tableOrderResponse
	RefundRequired  bool   `json:"refundRequired"`
	RefundedAt      string `json:"refundedAt,omitempty"`
	RefundReference string `json:"refundReference,omitempty"`
	PaidBy          string `json:"paidBy,omitempty"`
}

type adminTableOrderListResponse struct {
	Orders     []adminTableOrderDTO `json:"orders"`
	ServerTime string               `json:"serverTime"`
}

type adminTableOrderVersionRequest struct {
	Version int `json:"version"`
}

type adminTableOrderStatusRequest struct {
	Status  string `json:"status"`
	Version int    `json:"version"`
}

type adminTableOrderCancelRequest struct {
	Reason  string `json:"reason"`
	Version int    `json:"version"`
}

type adminTableOrderRefundRequest struct {
	Reference string `json:"reference"`
	Version   int    `json:"version"`
}

type adminDiningTableDTO struct {
	ID        string `json:"id"`
	Number    int    `json:"number"`
	Label     string `json:"label"`
	Area      string `json:"area"`
	Active    bool   `json:"active"`
	Token     string `json:"token"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type adminDiningTableListResponse struct {
	Tables []adminDiningTableDTO `json:"tables"`
}

type adminCreateTablesRequest struct {
	From int    `json:"from"`
	To   int    `json:"to"`
	Area string `json:"area,omitempty"`
}

type adminUpdateTableRequest struct {
	Area   *string `json:"area,omitempty"`
	Active *bool   `json:"active,omitempty"`
}

// AdminListTableOrders melayani GET /v1/admin/table-orders.
//
// scope=active (bawaan) untuk layar kasir dan barista; scope=history untuk
// pesanan yang sudah berakhir pada satu hari bisnis.
func (h *Handler) AdminListTableOrders(w http.ResponseWriter, r *http.Request) {
	if !h.requireTableOrders(w, r) {
		return
	}
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	var (
		orders []tableorder.Order
		err    error
	)
	switch scope := r.URL.Query().Get("scope"); scope {
	case "", "active":
		orders, err = h.TableOrders.Board(r.Context())
	case "history":
		orders, err = h.TableOrders.History(r.Context(), r.URL.Query().Get("date"))
	default:
		writeError(w, r, http.StatusUnprocessableEntity, apierr.CodeValidation, "scope harus active atau history")
		return
	}
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	resp := adminTableOrderListResponse{
		Orders:     make([]adminTableOrderDTO, 0, len(orders)),
		ServerTime: h.TableOrders.Clock().UTC().Format(time.RFC3339),
	}
	for _, o := range orders {
		resp.Orders = append(resp.Orders, adminTableOrderToDTO(o))
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, resp)
}

// AdminGetTableOrder melayani GET /v1/admin/table-orders/{id}.
func (h *Handler) AdminGetTableOrder(w http.ResponseWriter, r *http.Request) {
	if !h.requireTableOrders(w, r) {
		return
	}
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "pesanan tidak ditemukan")
		return
	}
	order, err := h.TableOrders.GetForStaff(r.Context(), id)
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, adminTableOrderToDTO(order))
}

// AdminConfirmTableOrderPayment melayani POST .../confirm-payment.
func (h *Handler) AdminConfirmTableOrderPayment(w http.ResponseWriter, r *http.Request) {
	var req adminTableOrderVersionRequest
	h.adminOrderMutation(w, r, &req, func(actor, id string) (tableorder.Order, error) {
		return h.TableOrders.ConfirmPayment(r.Context(), actor, id, req.Version)
	})
}

// AdminMarkTableOrderPaymentMissing melayani POST .../payment-missing: kasir
// tidak menemukan uang QRIS yang diklaim pelanggan.
func (h *Handler) AdminMarkTableOrderPaymentMissing(w http.ResponseWriter, r *http.Request) {
	var req adminTableOrderVersionRequest
	h.adminOrderMutation(w, r, &req, func(actor, id string) (tableorder.Order, error) {
		return h.TableOrders.MarkPaymentMissing(r.Context(), actor, id, req.Version)
	})
}

// AdminSetTableOrderStatus melayani POST .../status.
func (h *Handler) AdminSetTableOrderStatus(w http.ResponseWriter, r *http.Request) {
	var req adminTableOrderStatusRequest
	h.adminOrderMutation(w, r, &req, func(actor, id string) (tableorder.Order, error) {
		return h.TableOrders.Advance(r.Context(), actor, id, req.Status, req.Version)
	})
}

// AdminCancelTableOrder melayani POST .../cancel.
func (h *Handler) AdminCancelTableOrder(w http.ResponseWriter, r *http.Request) {
	var req adminTableOrderCancelRequest
	h.adminOrderMutation(w, r, &req, func(actor, id string) (tableorder.Order, error) {
		return h.TableOrders.CancelByStaff(r.Context(), actor, id, req.Reason, req.Version)
	})
}

// AdminRefundTableOrder melayani POST .../refund.
func (h *Handler) AdminRefundTableOrder(w http.ResponseWriter, r *http.Request) {
	var req adminTableOrderRefundRequest
	h.adminOrderMutation(w, r, &req, func(actor, id string) (tableorder.Order, error) {
		return h.TableOrders.MarkRefunded(r.Context(), actor, id, req.Reference, req.Version)
	})
}

// AdminListTables melayani GET /v1/admin/tables.
func (h *Handler) AdminListTables(w http.ResponseWriter, r *http.Request) {
	if !h.requireTableOrders(w, r) {
		return
	}
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	tables, err := h.TableOrders.ListTables(r.Context())
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	h.writeTables(w, http.StatusOK, tables)
}

// AdminCreateTables melayani POST /v1/admin/tables: membuat meja from..to yang
// belum ada dan mengembalikan seluruh daftar.
func (h *Handler) AdminCreateTables(w http.ResponseWriter, r *http.Request) {
	if !h.requireTableOrders(w, r) {
		return
	}
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	var req adminCreateTablesRequest
	if !decodeBody(w, r, &req) {
		return
	}
	if req.To == 0 {
		req.To = req.From
	}
	tables, err := h.TableOrders.CreateTables(r.Context(), sess.Email, req.From, req.To, req.Area)
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	h.writeTables(w, http.StatusCreated, tables)
}

// AdminUpdateTable melayani PATCH /v1/admin/tables/{id}.
func (h *Handler) AdminUpdateTable(w http.ResponseWriter, r *http.Request) {
	var req adminUpdateTableRequest
	h.adminTableMutation(w, r, &req, func(actor, id string) (tableorder.Table, error) {
		return h.TableOrders.UpdateTable(r.Context(), actor, id, tableorder.TableUpdate{
			Area: req.Area, Active: req.Active,
		})
	})
}

// AdminRotateTableToken melayani POST /v1/admin/tables/{id}/rotate-token.
func (h *Handler) AdminRotateTableToken(w http.ResponseWriter, r *http.Request) {
	h.adminTableMutation(w, r, nil, func(actor, id string) (tableorder.Table, error) {
		return h.TableOrders.RotateToken(r.Context(), actor, id)
	})
}

// --- helper ---

func (h *Handler) requireTableOrders(w http.ResponseWriter, r *http.Request) bool {
	if h.TableOrders == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "pemesanan dari meja belum tersedia")
		return false
	}
	return true
}

// adminOrderMutation memeriksa sesi, CSRF, id, dan body sebelum menjalankan
// aksi staf atas satu pesanan.
func (h *Handler) adminOrderMutation(w http.ResponseWriter, r *http.Request, req any,
	run func(actor, id string) (tableorder.Order, error)) {
	if !h.requireTableOrders(w, r) {
		return
	}
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "pesanan tidak ditemukan")
		return
	}
	if !decodeBody(w, r, req) {
		return
	}
	order, err := run(sess.Email, id)
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, adminTableOrderToDTO(order))
}

// adminTableMutation sama seperti adminOrderMutation untuk data meja. req nil
// berarti aksi tanpa body.
func (h *Handler) adminTableMutation(w http.ResponseWriter, r *http.Request, req any,
	run func(actor, id string) (tableorder.Table, error)) {
	if !h.requireTableOrders(w, r) {
		return
	}
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, "table_not_found", "meja tidak ditemukan")
		return
	}
	if req != nil && !decodeBody(w, r, req) {
		return
	}
	table, err := run(sess.Email, id)
	if err != nil {
		h.writeTableOrderError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, adminDiningTableToDTO(table))
}

func (h *Handler) writeTables(w http.ResponseWriter, status int, tables []tableorder.Table) {
	resp := adminDiningTableListResponse{Tables: make([]adminDiningTableDTO, 0, len(tables))}
	for _, t := range tables {
		resp.Tables = append(resp.Tables, adminDiningTableToDTO(t))
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, status, resp)
}

func adminDiningTableToDTO(t tableorder.Table) adminDiningTableDTO {
	return adminDiningTableDTO{
		ID: t.ID, Number: t.Number, Label: t.Label(), Area: t.Area, Active: t.Active, Token: t.Token,
		CreatedAt: t.CreatedAt.UTC().Format(time.RFC3339), UpdatedAt: t.UpdatedAt.UTC().Format(time.RFC3339),
	}
}

func adminTableOrderToDTO(o tableorder.Order) adminTableOrderDTO {
	return adminTableOrderDTO{
		tableOrderResponse: tableOrderToDTO(o),
		RefundRequired:     o.RefundRequired, RefundedAt: rfc3339(o.RefundedAt),
		RefundReference: o.RefundReference, PaidBy: o.PaidBy,
	}
}
