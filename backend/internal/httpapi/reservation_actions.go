package httpapi

import (
	"errors"
	"net/http"
	"regexp"
	"time"

	"github.com/tentang-kopi/backend/internal/apierr"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/session"
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// --- DTO ---

type availabilitySlotDTO struct {
	StartHour int    `json:"startHour"`
	StartAt   string `json:"startAt"`
	EndAt     string `json:"endAt"`
	Available bool   `json:"available"`
}

type availabilityResponse struct {
	Date     string                `json:"date"`
	Timezone string                `json:"timezone"`
	Slots    []availabilitySlotDTO `json:"slots"`
}

type createReservationRequest struct {
	QuoteID string `json:"quoteId"`
}

type paymentDTO struct {
	Status    string `json:"status"`
	AttemptID string `json:"attemptId,omitempty"`
	QRContent string `json:"qrContent,omitempty"`
	ExpiresAt string `json:"expiresAt"`
	PaidAt    string `json:"paidAt,omitempty"`
}

type notificationsDTO struct {
	EmailStatus string `json:"emailStatus"`
}

type reservationResponse struct {
	ID             string           `json:"id"`
	Code           string           `json:"code"`
	Status         string           `json:"status"`
	StartAt        string           `json:"startAt"`
	EndAt          string           `json:"endAt"`
	RoomPreference string           `json:"roomPreference"`
	GuestCount     int              `json:"guestCount"`
	TableLayout    string           `json:"tableLayout"`
	Purpose        string           `json:"purpose"`
	Customer       customerDTO      `json:"customer"`
	Notes          string           `json:"notes,omitempty"`
	Items          []quoteItemDTO   `json:"items"`
	Package        packageDTO       `json:"package"`
	Total          int64            `json:"total"`
	Currency       string           `json:"currency"`
	Payment        paymentDTO       `json:"payment"`
	Notifications  notificationsDTO `json:"notifications"`
	ServerTime     string           `json:"serverTime"`
	Version        int              `json:"version"`
}

type reservationSummaryDTO struct {
	ID            string `json:"id"`
	Code          string `json:"code"`
	Status        string `json:"status"`
	StartAt       string `json:"startAt"`
	EndAt         string `json:"endAt"`
	Total         int64  `json:"total"`
	Currency      string `json:"currency"`
	PaymentStatus string `json:"paymentStatus"`
}

type reservationListResponse struct {
	Reservations []reservationSummaryDTO `json:"reservations"`
}

// Availability melayani GET /v1/availability.
func (h *Handler) Availability(w http.ResponseWriter, r *http.Request) {
	if h.Reservations == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	_ = guest

	dateValue := r.URL.Query().Get("date")
	day, slots, err := h.Reservations.Availability(r.Context(), dateValue)
	if err != nil {
		writeAPIError(w, r, apierr.Invalid(err.Error()).WithField("date", "tanggal tidak bisa dipakai"))
		return
	}

	resp := availabilityResponse{
		Date: day.Format("2006-01-02"), Timezone: reservation.TimezoneName,
		Slots: make([]availabilitySlotDTO, 0, len(slots)),
	}
	for _, s := range slots {
		resp.Slots = append(resp.Slots, availabilitySlotDTO{
			StartHour: s.StartHour,
			StartAt:   s.Start.UTC().Format(time.RFC3339),
			EndAt:     s.End.UTC().Format(time.RFC3339),
			Available: s.Available,
		})
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, resp)
}

// CreateReservation melayani POST /v1/reservations.
func (h *Handler) CreateReservation(w http.ResponseWriter, r *http.Request) {
	if h.Reservations == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	var dto createReservationRequest
	if !decodeBody(w, r, &dto) {
		return
	}
	if dto.QuoteID == "" || !uuidPattern.MatchString(dto.QuoteID) {
		writeError(w, r, http.StatusBadRequest, apierr.CodeInvalidBody, "quoteId harus UUID")
		return
	}
	idem := r.Header.Get("Idempotency-Key")
	if !uuidPattern.MatchString(idem) {
		writeError(w, r, http.StatusBadRequest, apierr.CodeInvalidBody, "Idempotency-Key harus UUID")
		return
	}
	if !isCSRFValid(r, guest) {
		writeError(w, r, http.StatusForbidden, apierr.CodeCSRFFailed, "token CSRF tidak cocok")
		return
	}

	res, err := h.Reservations.CreateReservation(r.Context(), guest.ID, dto.QuoteID, idem)
	if err != nil {
		h.writeReservationActionError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusAccepted, reservationToDTO(res))
}

// GetReservation melayani GET /v1/reservations/{id}.
func (h *Handler) GetReservation(w http.ResponseWriter, r *http.Request) {
	if h.Reservations == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "reservasi tidak ditemukan")
		return
	}
	res, err := h.Reservations.GetReservation(r.Context(), id, guest.ID)
	if err != nil {
		h.writeReservationActionError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, reservationToDTO(res))
}

// ListReservations melayani GET /v1/reservations.
func (h *Handler) ListReservations(w http.ResponseWriter, r *http.Request) {
	if h.Reservations == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	list, err := h.Reservations.ListReservations(r.Context(), guest.ID)
	if err != nil {
		h.log().Error("daftar reservasi", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi sedang tidak tersedia")
		return
	}
	resp := reservationListResponse{Reservations: make([]reservationSummaryDTO, 0, len(list))}
	for _, s := range list {
		resp.Reservations = append(resp.Reservations, reservationSummaryDTO{
			ID: s.ID, Code: s.Code, Status: s.Status,
			StartAt: s.Start.UTC().Format(time.RFC3339), EndAt: s.End.UTC().Format(time.RFC3339),
			Total: s.Total, Currency: s.Currency, PaymentStatus: s.PaymentStatus,
		})
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, resp)
}

func isCSRFValid(r *http.Request, guest session.Guest) bool {
	return session.VerifyCSRF(guest.CSRFHash, r.Header.Get(csrfHeaderName))
}

func (h *Handler) writeReservationActionError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, reservation.ErrSlotUnavailable):
		writeError(w, r, http.StatusConflict, apierr.CodeSlotUnavailable, "slot sudah diambil reservasi lain")
	case errors.Is(err, reservation.ErrQuoteChanged):
		writeError(w, r, http.StatusConflict, apierr.CodeQuoteChanged, "harga berubah, silakan buat quote baru")
	case errors.Is(err, reservation.ErrIdempotencyMismatch):
		writeError(w, r, http.StatusConflict, apierr.CodeIdempotencyMismatch, "idempotency key dipakai untuk isi yang berbeda")
	case errors.Is(err, reservation.ErrQuoteUnavailable):
		writeAPIError(w, r, apierr.Invalid("quote sudah kedaluwarsa atau tidak valid").WithField("quoteId", "quote tidak bisa dipakai"))
	case errors.Is(err, reservation.ErrNotFound):
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "reservasi tidak ditemukan")
	default:
		var verr *reservation.ValidationError
		if errors.As(err, &verr) {
			apiErr := apierr.Invalid("data reservasi tidak valid")
			for _, f := range verr.Fields {
				apiErr.WithField(f.Field, f.Message)
			}
			writeAPIError(w, r, apiErr)
			return
		}
		h.log().Error("aksi reservasi", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi sedang tidak tersedia")
	}
}

func reservationToDTO(res reservation.Reservation) reservationResponse {
	out := reservationResponse{
		ID: res.ID, Code: res.Code, Status: res.Status,
		StartAt: res.Start.UTC().Format(time.RFC3339), EndAt: res.End.UTC().Format(time.RFC3339),
		RoomPreference: res.RoomPreference, GuestCount: res.GuestCount,
		TableLayout: res.TableLayout, Purpose: res.Purpose,
		Customer: customerDTO{
			Name: res.Customer.Name, Email: res.Customer.Email,
			Phone: res.Customer.Phone, Organization: res.Customer.Organization,
		},
		Notes: res.Notes,
		Items: make([]quoteItemDTO, 0, len(res.Items)),
		Package: packageDTO{
			ID: res.Package.ID, Price: res.Package.Price, Currency: res.Package.Currency,
			DurationMinutes: res.Package.DurationMinutes, MaxGuests: res.Package.MaxGuests,
			IncludedDrinks: res.Package.IncludedDrinks, IncludedPlatters: res.Package.IncludedPlatters,
		},
		Total: res.Total, Currency: res.Currency,
		Payment: paymentDTO{
			Status: res.Payment.Status, AttemptID: res.Payment.AttemptID,
			QRContent: res.Payment.QRContent,
			ExpiresAt: res.Payment.ExpiresAt.UTC().Format(time.RFC3339),
		},
		Notifications: notificationsDTO{EmailStatus: res.EmailStatus},
		ServerTime:    res.ServerTime.UTC().Format(time.RFC3339),
		Version:       res.Version,
	}
	if res.Payment.PaidAt != nil {
		out.Payment.PaidAt = res.Payment.PaidAt.UTC().Format(time.RFC3339)
	}
	for _, l := range res.Items {
		out.Items = append(out.Items, quoteItemDTO{
			ItemID: l.ItemID, Name: l.Name, Selection: l.Selection,
			Quantity: l.Quantity, IncludedQuantity: l.IncludedQuantity,
			ChargedQuantity: l.ChargedQuantity, UnitPrice: l.UnitPrice, LineTotal: l.LineTotal,
		})
	}
	return out
}
