package httpapi

import (
	"errors"
	"net/http"
	"sort"
	"time"

	"github.com/tentang-kopi/backend/internal/apierr"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/session"
)

const (
	guestCookieName = "tk_guest"
	csrfHeaderName  = "X-CSRF-Token"
)

// --- bentuk respons sesuai openapi/openapi.yaml ---

type packageDTO struct {
	ID               string `json:"id"`
	Price            int64  `json:"price"`
	Currency         string `json:"currency"`
	DurationMinutes  int    `json:"durationMinutes"`
	MaxGuests        int    `json:"maxGuests"`
	IncludedDrinks   int    `json:"includedDrinks"`
	IncludedPlatters int    `json:"includedPlatters"`
	MinSpend         int64  `json:"minSpend"`
}

func packageToDTO(p reservation.Package) packageDTO {
	return packageDTO{
		ID: p.ID, Price: p.Price, Currency: p.Currency,
		DurationMinutes: p.DurationMinutes, MaxGuests: p.MaxGuests,
		IncludedDrinks: p.IncludedDrinks, IncludedPlatters: p.IncludedPlatters,
		MinSpend: p.MinSpend,
	}
}

type choiceGroupDTO struct {
	ID      string   `json:"id"`
	Label   string   `json:"label"`
	ItemIDs []string `json:"itemIds"`
}

type hoursDTO struct {
	Weekday int    `json:"weekday"`
	Open    string `json:"open"`
	Close   string `json:"close"`
}

type reservationConfigResponse struct {
	Revision        int64               `json:"revision"`
	Timezone        string              `json:"timezone"`
	Package         packageDTO          `json:"package"`
	Packages        []packageDTO        `json:"packages"`
	OpeningHours    []hoursDTO          `json:"openingHours"`
	RoomPreferences []choiceGroupDTO    `json:"roomPreferences"`
	TableLayouts    []choiceGroupDTO    `json:"tableLayouts"`
	Purposes        []choiceGroupDTO    `json:"purposes"`
	DrinkGroups     []choiceGroupDTO    `json:"drinkGroups"`
	ExtraGroups     []choiceGroupDTO    `json:"extraGroups"`
	BookingWindow   bookingWindowDTO    `json:"bookingWindow"`
	Rules           reservationRulesDTO `json:"rules"`
}

type bookingWindowDTO struct {
	MinDaysAhead int `json:"minDaysAhead"`
	MaxDaysAhead int `json:"maxDaysAhead"`
}

type reservationRulesDTO struct {
	PaymentMinutes        int `json:"paymentMinutes"`
	GraceMinutes          int `json:"graceMinutes"`
	MaxExtrasPerItem      int `json:"maxExtrasPerItem"`
	MaxNotesLength        int `json:"maxNotesLength"`
	MaxOrganizationLength int `json:"maxOrganizationLength"`
}

type customerDTO struct {
	Name         string `json:"name"`
	Email        string `json:"email"`
	Phone        string `json:"phone"`
	Organization string `json:"organization,omitempty"`
}

type selectionDTO struct {
	ItemID   string `json:"itemId"`
	Quantity int    `json:"quantity"`
}

type quoteRequestDTO struct {
	PackageID       string         `json:"packageId,omitempty"`
	Date            string         `json:"date"`
	StartHour       int            `json:"startHour"`
	RoomPreference  string         `json:"roomPreference"`
	GuestCount      int            `json:"guestCount"`
	TableLayout     string         `json:"tableLayout"`
	Purpose         string         `json:"purpose"`
	Customer        customerDTO    `json:"customer"`
	Notes           string         `json:"notes,omitempty"`
	PlatterQuantity int            `json:"platterQuantity"`
	Drinks          []selectionDTO `json:"drinks"`
	Extras          []selectionDTO `json:"extras"`
}

type quoteItemDTO struct {
	ItemID           string `json:"itemId"`
	Name             string `json:"name"`
	Selection        string `json:"selection"`
	Quantity         int    `json:"quantity"`
	IncludedQuantity int    `json:"includedQuantity"`
	ChargedQuantity  int    `json:"chargedQuantity"`
	UnitPrice        int64  `json:"unitPrice"`
	LineTotal        int64  `json:"lineTotal"`
}

type quoteResponse struct {
	QuoteID               string         `json:"quoteId"`
	ExpiresAt             string         `json:"expiresAt"`
	ConfigurationRevision int64          `json:"configurationRevision"`
	Resource              resourceDTO    `json:"resource"`
	StartAt               string         `json:"startAt"`
	EndAt                 string         `json:"endAt"`
	Package               packageDTO     `json:"package"`
	Items                 []quoteItemDTO `json:"items"`
	Total                 int64          `json:"total"`
	Currency              string         `json:"currency"`
}

type resourceDTO struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

// ReservationConfig melayani GET /v1/reservation-config.
func (h *Handler) ReservationConfig(w http.ResponseWriter, r *http.Request) {
	if h.Reservations == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "konfigurasi reservasi belum tersedia")
		return
	}
	cfg, err := h.Reservations.Config(r.Context())
	if err != nil {
		h.log().Error("baca konfigurasi reservasi", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "konfigurasi reservasi tidak tersedia")
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=60")
	writeJSON(w, http.StatusOK, configResponse(cfg))
}

// CreateGuestSession melayani POST /v1/guest-session.
func (h *Handler) CreateGuestSession(w http.ResponseWriter, r *http.Request) {
	if h.Sessions == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "sesi tamu belum tersedia")
		return
	}
	ctx := r.Context()

	if cookie, err := r.Cookie(guestCookieName); err == nil {
		if guest, err := h.Sessions.Find(ctx, cookie.Value); err == nil {
			csrf, expires, err := h.Sessions.RotateCSRF(ctx, guest.ID)
			if err == nil {
				h.setGuestCookie(w, cookie.Value, expires)
				writeJSON(w, http.StatusOK, map[string]any{"csrfToken": csrf, "expiresAt": expires.UTC().Format(time.RFC3339)})
				return
			}
		}
	}

	guest, token, csrf, err := h.Sessions.Create(ctx)
	if err != nil {
		h.log().Error("buat sesi tamu", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "sesi tamu tidak dapat dibuat")
		return
	}
	h.setGuestCookie(w, token, guest.ExpiresAt)
	writeJSON(w, http.StatusOK, map[string]any{"csrfToken": csrf, "expiresAt": guest.ExpiresAt.UTC().Format(time.RFC3339)})
}

// CreateQuote melayani POST /v1/reservation-quotes.
func (h *Handler) CreateQuote(w http.ResponseWriter, r *http.Request) {
	if h.Reservations == nil || h.Sessions == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	if !session.VerifyCSRF(guest.CSRFHash, r.Header.Get(csrfHeaderName)) {
		writeError(w, r, http.StatusForbidden, apierr.CodeCSRFFailed, "token CSRF tidak cocok")
		return
	}

	var dto quoteRequestDTO
	if !decodeBody(w, r, &dto) {
		return
	}

	q, err := h.Reservations.Quote(r.Context(), guest.ID, dto.toDomain())
	if err != nil {
		h.writeReservationError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, quoteToDTO(q))
}

// requireGuest membaca cookie sesi tamu dan memastikan sesinya masih aktif.
func (h *Handler) requireGuest(r *http.Request) (session.Guest, *apierr.Error) {
	cookie, err := r.Cookie(guestCookieName)
	if err != nil {
		return session.Guest{}, apierr.Unauthorized("sesi tamu tidak ditemukan")
	}
	guest, err := h.Sessions.Find(r.Context(), cookie.Value)
	if err != nil {
		return session.Guest{}, apierr.Unauthorized("sesi tamu tidak valid atau kedaluwarsa")
	}
	return guest, nil
}

func (h *Handler) setGuestCookie(w http.ResponseWriter, token string, expires time.Time) {
	http.SetCookie(w, &http.Cookie{
		Name: guestCookieName, Value: token, Path: "/",
		HttpOnly: true, Secure: h.SecureCookies, SameSite: http.SameSiteLaxMode,
		Expires: expires, MaxAge: int(time.Until(expires).Seconds()),
	})
}

func (h *Handler) writeReservationError(w http.ResponseWriter, r *http.Request, err error) {
	var verr *reservation.ValidationError
	if errors.As(err, &verr) {
		apiErr := apierr.Invalid("pilihan reservasi tidak valid")
		for _, f := range verr.Fields {
			apiErr.WithField(f.Field, f.Message)
		}
		writeAPIError(w, r, apiErr)
		return
	}
	h.log().Error("proses reservasi", "error", err)
	writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi sedang tidak tersedia")
}

func (d quoteRequestDTO) toDomain() reservation.Request {
	req := reservation.Request{
		PackageID: d.PackageID,
		Date:      d.Date, StartHour: d.StartHour, RoomPreference: d.RoomPreference,
		GuestCount: d.GuestCount, TableLayout: d.TableLayout, Purpose: d.Purpose,
		Notes: d.Notes, PlatterQuantity: d.PlatterQuantity,
		Customer: reservation.Customer{
			Name: d.Customer.Name, Email: d.Customer.Email,
			Phone: d.Customer.Phone, Organization: d.Customer.Organization,
		},
	}
	for _, s := range d.Drinks {
		req.Drinks = append(req.Drinks, reservation.Selection{ItemID: s.ItemID, Quantity: s.Quantity})
	}
	for _, s := range d.Extras {
		req.Extras = append(req.Extras, reservation.Selection{ItemID: s.ItemID, Quantity: s.Quantity})
	}
	return req
}

func quoteToDTO(q reservation.Quote) quoteResponse {
	out := quoteResponse{
		QuoteID: q.ID, ExpiresAt: q.ExpiresAt.UTC().Format(time.RFC3339),
		ConfigurationRevision: q.ConfigRevision,
		Resource:              resourceDTO{ID: q.ResourceID, Label: q.ResourceLabel},
		StartAt:               q.Start.UTC().Format(time.RFC3339), EndAt: q.End.UTC().Format(time.RFC3339),
		Package: packageToDTO(q.Package),
		Items:   make([]quoteItemDTO, 0, len(q.Lines)), Total: q.Total, Currency: q.Currency,
	}
	for _, l := range q.Lines {
		out.Items = append(out.Items, quoteItemDTO{
			ItemID: l.ItemID, Name: l.Name, Selection: l.Selection,
			Quantity: l.Quantity, IncludedQuantity: l.IncludedQuantity,
			ChargedQuantity: l.ChargedQuantity, UnitPrice: l.UnitPrice, LineTotal: l.LineTotal,
		})
	}
	return out
}

func configResponse(cfg reservation.Config) reservationConfigResponse {
	resp := reservationConfigResponse{
		Revision: cfg.Revision, Timezone: cfg.Timezone,
		Package:         packageToDTO(cfg.Package),
		RoomPreferences: optionGroups(cfg, "room_preference"),
		TableLayouts:    optionGroups(cfg, "table_layout"),
		Purposes:        optionGroups(cfg, "purpose"),
		DrinkGroups:     itemGroups(cfg, true),
		ExtraGroups:     itemGroups(cfg, false),
		BookingWindow: bookingWindowDTO{
			MinDaysAhead: reservation.MinDaysAhead, MaxDaysAhead: reservation.MaxDaysAhead,
		},
		Rules: reservationRulesDTO{
			PaymentMinutes: cfg.PaymentMinutes, GraceMinutes: cfg.GraceMinutes,
			MaxExtrasPerItem:      reservation.MaxExtrasPerItem,
			MaxNotesLength:        reservation.MaxNotesLength,
			MaxOrganizationLength: reservation.MaxOrganizationLength,
		},
	}
	for _, h := range cfg.OpeningHours {
		resp.OpeningHours = append(resp.OpeningHours, hoursDTO{Weekday: h.Weekday, Open: h.Open, Close: h.Close})
	}
	if resp.OpeningHours == nil {
		resp.OpeningHours = []hoursDTO{}
	}
	packages := cfg.SortedPackages()
	resp.Packages = make([]packageDTO, 0, len(packages))
	for _, pkg := range packages {
		resp.Packages = append(resp.Packages, packageToDTO(pkg))
	}
	return resp
}

// optionGroups mengubah opsi tertutup menjadi satu grup per jenis.
func optionGroups(cfg reservation.Config, kind string) []choiceGroupDTO {
	opts := cfg.SortedOptions(kind)
	out := make([]choiceGroupDTO, 0, len(opts))
	for _, o := range opts {
		out = append(out, choiceGroupDTO{ID: o.ID, Label: o.Label, ItemIDs: []string{}})
	}
	return out
}

// itemGroups mengelompokkan minuman atau menu tambahan per kategori.
func itemGroups(cfg reservation.Config, drinks bool) []choiceGroupDTO {
	byCategory := map[string][]string{}
	for id, item := range cfg.Items {
		if !item.Active {
			continue
		}
		if drinks && !item.DrinkEligible {
			continue
		}
		if !drinks && (!item.ExtraEligible || !item.HasDeterminatePrice()) {
			continue
		}
		byCategory[item.CategoryID] = append(byCategory[item.CategoryID], id)
	}
	ids := make([]string, 0, len(byCategory))
	for id := range byCategory {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	out := make([]choiceGroupDTO, 0, len(ids))
	for _, id := range ids {
		items := byCategory[id]
		sort.Strings(items)
		out = append(out, choiceGroupDTO{ID: id, Label: cfg.CategoryLabels[id], ItemIDs: items})
	}
	return out
}
