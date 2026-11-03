package httpapi

import (
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/apierr"
)

type adminSummaryDTO struct {
	ID            string `json:"id"`
	Code          string `json:"code"`
	Status        string `json:"status"`
	StartAt       string `json:"startAt"`
	EndAt         string `json:"endAt"`
	Total         int64  `json:"total"`
	Currency      string `json:"currency"`
	PaymentStatus string `json:"paymentStatus"`
	CustomerName  string `json:"customerName"`
	CustomerEmail string `json:"customerEmail"`
}

type adminReservationListResponse struct {
	Items      []adminSummaryDTO `json:"items"`
	NextCursor string            `json:"nextCursor,omitempty"`
}

type adminEventDTO struct {
	ID                string `json:"id"`
	Source            string `json:"source"`
	Status            string `json:"status"`
	Amount            int64  `json:"amount"`
	ProviderReference string `json:"providerReference,omitempty"`
	ObservedAt        string `json:"observedAt"`
}

type adminAuditDTO struct {
	Actor  string `json:"actor"`
	Action string `json:"action"`
	Reason string `json:"reason,omitempty"`
	At     string `json:"at"`
	After  any    `json:"after,omitempty"`
}

type adminDetailResponse struct {
	Reservation   reservationResponse `json:"reservation"`
	PaymentEvents []adminEventDTO     `json:"paymentEvents"`
	Audit         []adminAuditDTO     `json:"audit"`
}

type adminCancelRequest struct {
	Reason  string `json:"reason"`
	Version int    `json:"version"`
}

type adminBlockDTO struct {
	ID        string `json:"id"`
	StartAt   string `json:"startAt"`
	EndAt     string `json:"endAt"`
	Reason    string `json:"reason"`
	CreatedAt string `json:"createdAt"`
}

type adminBlockListResponse struct {
	Blocks []adminBlockDTO `json:"blocks"`
}

type adminBlockRequest struct {
	StartAt string `json:"startAt"`
	EndAt   string `json:"endAt"`
	Reason  string `json:"reason"`
}

type adminReviewDTO struct {
	ID              string `json:"id"`
	ReservationID   string `json:"reservationId"`
	ReservationCode string `json:"reservationCode"`
	Amount          int64  `json:"amount"`
	Reason          string `json:"reason"`
	Status          string `json:"status"`
	CreatedAt       string `json:"createdAt"`
}

type adminReviewListResponse struct {
	Items []adminReviewDTO `json:"items"`
}

type adminEmailFailureDTO struct {
	ID              string `json:"id"`
	ReservationID   string `json:"reservationId"`
	RecipientKind   string `json:"recipientKind"`
	TemplateVersion string `json:"templateVersion"`
	Attempts        int    `json:"attempts"`
	LastError       string `json:"lastError,omitempty"`
	Status          string `json:"status"`
}

type adminEmailFailureList struct {
	Items []adminEmailFailureDTO `json:"items"`
}

type adminRefundRequest struct {
	Amount            int64  `json:"amount"`
	ExternalReference string `json:"externalReference"`
	Reason            string `json:"reason"`
}

type adminRefundDTO struct {
	ID                string `json:"id"`
	PaymentID         string `json:"paymentId"`
	Amount            int64  `json:"amount"`
	ExternalReference string `json:"externalReference"`
	Reason            string `json:"reason"`
	RecordedAt        string `json:"recordedAt"`
}

// AdminListReservations melayani GET /v1/admin/reservations.
func (h *Handler) AdminListReservations(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	limit := queryInt(r, "limit", 25)
	items, next, err := h.Admin.ListReservations(r.Context(), admin.ListFilter{
		Date:   r.URL.Query().Get("date"),
		Status: r.URL.Query().Get("status"),
		Cursor: r.URL.Query().Get("cursor"),
		Limit:  limit,
	})
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	out := adminReservationListResponse{Items: make([]adminSummaryDTO, 0, len(items)), NextCursor: next}
	for _, it := range items {
		out.Items = append(out.Items, adminSummaryDTO{
			ID: it.ID, Code: it.Code, Status: it.Status,
			StartAt: it.StartAt.UTC().Format(time.RFC3339), EndAt: it.EndAt.UTC().Format(time.RFC3339),
			Total: it.Total, Currency: it.Currency, PaymentStatus: it.PaymentStatus,
			CustomerName: it.CustomerName, CustomerEmail: it.CustomerEmail,
		})
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, out)
}

// AdminGetReservation melayani GET /v1/admin/reservations/{id}.
func (h *Handler) AdminGetReservation(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "reservasi tidak ditemukan")
		return
	}
	detail, err := h.Admin.GetReservationDetail(r.Context(), id)
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, adminDetailToDTO(detail))
}

// AdminCancelReservation melayani POST /v1/admin/reservations/{id}/cancel.
func (h *Handler) AdminCancelReservation(w http.ResponseWriter, r *http.Request) {
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "reservasi tidak ditemukan")
		return
	}
	var req adminCancelRequest
	if !decodeBody(w, r, &req) {
		return
	}
	if err := h.Admin.CancelReservation(r.Context(), sess.Email, id, req.Reason, req.Version); err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	h.respondDetail(w, r, id)
}

// AdminConfirmReservation melayani POST /v1/admin/reservations/{id}/confirm.
func (h *Handler) AdminConfirmReservation(w http.ResponseWriter, r *http.Request) {
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "reservasi tidak ditemukan")
		return
	}
	var req adminCancelRequest
	if !decodeBody(w, r, &req) {
		return
	}
	if err := h.Admin.ConfirmReviewed(r.Context(), sess.Email, id, req.Reason, req.Version); err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	h.respondDetail(w, r, id)
}

// AdminReconcile melayani POST /v1/admin/reservations/{id}/reconcile.
func (h *Handler) AdminReconcile(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdminMutation(w, r); !ok {
		return
	}
	id := r.PathValue("id")
	if err := h.Admin.RequestReconcile(r.Context(), id); err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]any{"status": "queued", "retryAfterSeconds": 10})
}

// AdminListBlocks melayani GET /v1/admin/blocks.
func (h *Handler) AdminListBlocks(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	blocks, err := h.Admin.ListBlocks(r.Context(), r.URL.Query().Get("from"), r.URL.Query().Get("to"))
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	out := adminBlockListResponse{Blocks: make([]adminBlockDTO, 0, len(blocks))}
	for _, b := range blocks {
		out.Blocks = append(out.Blocks, adminBlockDTO{
			ID: b.ID, StartAt: b.StartAt.UTC().Format(time.RFC3339),
			EndAt: b.EndAt.UTC().Format(time.RFC3339), Reason: b.Reason,
			CreatedAt: b.CreatedAt.UTC().Format(time.RFC3339),
		})
	}
	writeJSON(w, http.StatusOK, out)
}

// AdminCreateBlock melayani POST /v1/admin/blocks.
func (h *Handler) AdminCreateBlock(w http.ResponseWriter, r *http.Request) {
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	var req adminBlockRequest
	if !decodeBody(w, r, &req) {
		return
	}
	start, err1 := time.Parse(time.RFC3339, req.StartAt)
	end, err2 := time.Parse(time.RFC3339, req.EndAt)
	if err1 != nil || err2 != nil {
		writeError(w, r, http.StatusUnprocessableEntity, apierr.CodeValidation, "startAt/endAt harus RFC3339")
		return
	}
	block, err := h.Admin.CreateBlock(r.Context(), sess.Email, start, end, req.Reason)
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, adminBlockDTO{
		ID: block.ID, StartAt: block.StartAt.UTC().Format(time.RFC3339),
		EndAt: block.EndAt.UTC().Format(time.RFC3339), Reason: block.Reason,
		CreatedAt: block.CreatedAt.UTC().Format(time.RFC3339),
	})
}

// AdminDeleteBlock melayani DELETE /v1/admin/blocks/{id}.
func (h *Handler) AdminDeleteBlock(w http.ResponseWriter, r *http.Request) {
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	if err := h.Admin.DeleteBlock(r.Context(), sess.Email, r.PathValue("id")); err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// AdminListReviews melayani GET /v1/admin/payment-reviews.
func (h *Handler) AdminListReviews(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	items, err := h.Admin.ListReviews(r.Context(), queryInt(r, "limit", 25))
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	out := adminReviewListResponse{Items: make([]adminReviewDTO, 0, len(items))}
	for _, it := range items {
		out.Items = append(out.Items, adminReviewDTO{
			ID: it.ID, ReservationID: it.ReservationID, ReservationCode: it.ReservationCode,
			Amount: it.Amount, Reason: it.Reason, Status: it.Status,
			CreatedAt: it.CreatedAt.UTC().Format(time.RFC3339),
		})
	}
	writeJSON(w, http.StatusOK, out)
}

// AdminListEmailFailures melayani GET /v1/admin/email-failures.
func (h *Handler) AdminListEmailFailures(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdminOnly(w, r); !ok {
		return
	}
	items, err := h.Admin.ListEmailFailures(r.Context(), queryInt(r, "limit", 25))
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	out := adminEmailFailureList{Items: make([]adminEmailFailureDTO, 0, len(items))}
	for _, it := range items {
		out.Items = append(out.Items, adminEmailFailureDTO{
			ID: it.ID, ReservationID: it.ReservationID, RecipientKind: it.RecipientKind,
			TemplateVersion: it.TemplateVersion, Attempts: it.Attempts,
			LastError: it.LastError, Status: it.Status,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

// AdminRetryNotification melayani POST /v1/admin/notifications/{id}/retry.
func (h *Handler) AdminRetryNotification(w http.ResponseWriter, r *http.Request) {
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	id := r.PathValue("notificationId")
	if err := h.Admin.RetryNotification(r.Context(), sess.Email, id); err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	writeJSON(w, http.StatusAccepted, map[string]any{"notificationId": id, "status": "queued"})
}

// AdminRecordRefund melayani POST /v1/admin/payments/{paymentId}/refunds.
func (h *Handler) AdminRecordRefund(w http.ResponseWriter, r *http.Request) {
	sess, ok := h.requireAdminMutation(w, r)
	if !ok {
		return
	}
	paymentID := r.PathValue("paymentId")
	var req adminRefundRequest
	if !decodeBody(w, r, &req) {
		return
	}
	id, err := h.Admin.RecordRefund(r.Context(), sess.Email, paymentID, req.Amount, req.ExternalReference, req.Reason)
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, adminRefundDTO{
		ID: id, PaymentID: paymentID, Amount: req.Amount,
		ExternalReference: req.ExternalReference, Reason: req.Reason,
		RecordedAt: time.Now().UTC().Format(time.RFC3339),
	})
}

// --- helper ---

func (h *Handler) requireAdminOnly(w http.ResponseWriter, r *http.Request) (admin.Session, bool) {
	sess, apiErr := h.requireAdmin(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return admin.Session{}, false
	}
	return sess, true
}

func (h *Handler) respondDetail(w http.ResponseWriter, r *http.Request, id string) {
	detail, err := h.Admin.GetReservationDetail(r.Context(), id)
	if err != nil {
		h.writeAdminError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, adminDetailToDTO(detail))
}

func adminDetailToDTO(detail admin.Detail) adminDetailResponse {
	out := adminDetailResponse{
		Reservation:   reservationToDTO(detail.Reservation),
		PaymentEvents: make([]adminEventDTO, 0, len(detail.PaymentEvents)),
		Audit:         make([]adminAuditDTO, 0, len(detail.Audit)),
	}
	for _, e := range detail.PaymentEvents {
		out.PaymentEvents = append(out.PaymentEvents, adminEventDTO{
			ID: e.ID, Source: e.Source, Status: e.Status, Amount: e.Amount,
			ProviderReference: e.ProviderReference,
			ObservedAt:        e.ObservedAt.UTC().Format(time.RFC3339),
		})
	}
	for _, a := range detail.Audit {
		out.Audit = append(out.Audit, adminAuditDTO{
			Actor: a.Actor, Action: a.Action, Reason: a.Reason,
			At: a.At.UTC().Format(time.RFC3339), After: a.After,
		})
	}
	return out
}

func (h *Handler) writeAdminError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, admin.ErrNotFound):
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "data tidak ditemukan")
	case errors.Is(err, admin.ErrStaleVersion):
		writeError(w, r, http.StatusConflict, apierr.CodeStaleVersion, "data sudah berubah, muat ulang")
	case errors.Is(err, admin.ErrSlotConflict):
		writeError(w, r, http.StatusConflict, apierr.CodeSlotUnavailable, "slot bertabrakan dengan reservasi atau blokir lain")
	case errors.Is(err, admin.ErrInvalidState):
		writeError(w, r, http.StatusConflict, "invalid_state", "status data tidak mengizinkan aksi ini")
	case errors.Is(err, admin.ErrNotVerified):
		writeAPIError(w, r, apierr.New(http.StatusUnprocessableEntity, "payment_not_verified", "pembayaran belum terverifikasi"))
	case errors.Is(err, admin.ErrRefundTooLarge):
		writeError(w, r, http.StatusConflict, "refund_exceeds_payment", "nominal refund melebihi pembayaran")
	case errors.Is(err, admin.ErrBadInput):
		writeError(w, r, http.StatusUnprocessableEntity, apierr.CodeValidation, "input tidak valid")
	default:
		h.log().Error("aksi staf", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "aksi staf belum bisa diproses")
	}
}

func queryInt(r *http.Request, key string, fallback int) int {
	value := r.URL.Query().Get(key)
	if value == "" {
		return fallback
	}
	var out int
	if _, err := fmt.Sscanf(value, "%d", &out); err != nil || out <= 0 {
		return fallback
	}
	return out
}
