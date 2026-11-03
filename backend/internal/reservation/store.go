package reservation

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresStore membaca konfigurasi dan menyimpan quote di PostgreSQL.
type PostgresStore struct {
	pool *pgxpool.Pool
}

// NewPostgresStore membungkus pool.
func NewPostgresStore(pool *pgxpool.Pool) *PostgresStore { return &PostgresStore{pool: pool} }

// LoadConfig membaca paket, jam buka, opsi, resource, dan katalog dalam satu
// snapshot pembacaan.
func (s *PostgresStore) LoadConfig(ctx context.Context) (Config, error) {
	cfg := Config{Options: map[string][]Option{}, Items: map[string]Item{}, CategoryLabels: map[string]string{}}

	if err := s.pool.QueryRow(ctx, `SELECT id, price, currency, duration_minutes, max_guests,
		       included_drinks, included_platters, revision
		FROM reservation_packages WHERE id = $1`, PackageID).
		Scan(&cfg.Package.ID, &cfg.Package.Price, &cfg.Package.Currency,
			&cfg.Package.DurationMinutes, &cfg.Package.MaxGuests,
			&cfg.Package.IncludedDrinks, &cfg.Package.IncludedPlatters, &cfg.Package.Revision); err != nil {
		if err == pgx.ErrNoRows {
			return Config{}, fmt.Errorf("paket reservasi %q belum di-seed", PackageID)
		}
		return Config{}, fmt.Errorf("baca paket: %w", err)
	}

	var hoursRaw []byte
	if err := s.pool.QueryRow(ctx, `SELECT timezone, booking_hours, revision FROM site_settings WHERE id = 1`).
		Scan(&cfg.Timezone, &hoursRaw, &cfg.Revision); err != nil {
		return Config{}, fmt.Errorf("baca site settings: %w", err)
	}
	if err := json.Unmarshal(hoursRaw, &cfg.OpeningHours); err != nil {
		return Config{}, fmt.Errorf("jam buka reservasi: %w", err)
	}

	optionRows, err := s.pool.Query(ctx, `SELECT kind, id, label, sort_order FROM reservation_options
		WHERE active ORDER BY kind, sort_order`)
	if err != nil {
		return Config{}, fmt.Errorf("baca opsi: %w", err)
	}
	for optionRows.Next() {
		var o Option
		if err := optionRows.Scan(&o.Kind, &o.ID, &o.Label, &o.SortOrder); err != nil {
			optionRows.Close()
			return Config{}, fmt.Errorf("scan opsi: %w", err)
		}
		cfg.Options[o.Kind] = append(cfg.Options[o.Kind], o)
	}
	if err := optionRows.Err(); err != nil {
		optionRows.Close()
		return Config{}, fmt.Errorf("iterasi opsi: %w", err)
	}
	optionRows.Close()

	if err := s.pool.QueryRow(ctx, `SELECT id, name FROM resources WHERE active LIMIT 1`).
		Scan(&cfg.ResourceID, &cfg.ResourceLabel); err != nil {
		if err == pgx.ErrNoRows {
			return Config{}, fmt.Errorf("resource aktif belum di-seed")
		}
		return Config{}, fmt.Errorf("baca resource: %w", err)
	}

	categoryRows, err := s.pool.Query(ctx, "SELECT id, label FROM menu_categories")
	if err != nil {
		return Config{}, fmt.Errorf("baca kategori: %w", err)
	}
	for categoryRows.Next() {
		var id, label string
		if err := categoryRows.Scan(&id, &label); err != nil {
			categoryRows.Close()
			return Config{}, fmt.Errorf("scan kategori: %w", err)
		}
		cfg.CategoryLabels[id] = label
	}
	if err := categoryRows.Err(); err != nil {
		categoryRows.Close()
		return Config{}, fmt.Errorf("iterasi kategori: %w", err)
	}
	categoryRows.Close()

	itemRows, err := s.pool.Query(ctx, `SELECT id, name, category_id, price, max_price, drink_eligible, extra_eligible, active
		FROM menu_items`)
	if err != nil {
		return Config{}, fmt.Errorf("baca item: %w", err)
	}
	for itemRows.Next() {
		var it Item
		if err := itemRows.Scan(&it.ID, &it.Name, &it.CategoryID, &it.Price,
			&it.MaxPrice, &it.DrinkEligible, &it.ExtraEligible, &it.Active); err != nil {
			itemRows.Close()
			return Config{}, fmt.Errorf("scan item: %w", err)
		}
		cfg.Items[it.ID] = it
	}
	if err := itemRows.Err(); err != nil {
		itemRows.Close()
		return Config{}, fmt.Errorf("iterasi item: %w", err)
	}
	itemRows.Close()

	// Revisi konfigurasi = revisi tertinggi yang ikut menentukan harga.
	if err := s.pool.QueryRow(ctx, `SELECT GREATEST(
			(SELECT revision FROM site_settings WHERE id = 1),
			(SELECT revision FROM reservation_packages WHERE id = $1),
			(SELECT COALESCE(MAX(revision), 1) FROM menu_categories),
			(SELECT COALESCE(MAX(revision), 1) FROM menu_items)
		)`, PackageID).Scan(&cfg.Revision); err != nil {
		return Config{}, fmt.Errorf("baca revisi konfigurasi: %w", err)
	}

	return cfg, nil
}

// SaveQuote menyimpan quote beserta snapshot request dan harga.
func (s *PostgresStore) SaveQuote(ctx context.Context, sessionID string, q *Quote) (string, error) {
	requestJSON, pricingJSON, err := quotePayload(q)
	if err != nil {
		return "", err
	}
	var id string
	err = s.pool.QueryRow(ctx, `INSERT INTO reservation_quotes
			(session_id, resource_id, request, pricing, total, currency,
			 config_revision, start_at, end_at, expires_at)
		VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id`,
		sessionID, q.ResourceID, requestJSON, pricingJSON, q.Total, q.Currency,
		q.ConfigRevision, q.Start, q.End, q.ExpiresAt).Scan(&id)
	if err != nil {
		return "", fmt.Errorf("simpan quote: %w", err)
	}
	return id, nil
}

// quotePayload menghasilkan dua dokumen jsonb: request yang sudah divalidasi
// dan snapshot harga yang diterima pelanggan.
func quotePayload(q *Quote) (request []byte, pricing []byte, err error) {
	type selection struct {
		ItemID   string `json:"itemId"`
		Quantity int    `json:"quantity"`
	}
	type customer struct {
		Name         string `json:"name"`
		Email        string `json:"email"`
		Phone        string `json:"phone"`
		Organization string `json:"organization,omitempty"`
	}
	type requestDoc struct {
		Date            string      `json:"date"`
		StartHour       int         `json:"startHour"`
		RoomPreference  string      `json:"roomPreference"`
		GuestCount      int         `json:"guestCount"`
		TableLayout     string      `json:"tableLayout"`
		Purpose         string      `json:"purpose"`
		Customer        customer    `json:"customer"`
		Notes           string      `json:"notes,omitempty"`
		PlatterQuantity int         `json:"platterQuantity"`
		Drinks          []selection `json:"drinks"`
		Extras          []selection `json:"extras"`
	}
	reqDoc := requestDoc{
		Date: q.Request.Date, StartHour: q.Request.StartHour,
		RoomPreference: q.Request.RoomPreference, GuestCount: q.Request.GuestCount,
		TableLayout: q.Request.TableLayout, Purpose: q.Request.Purpose,
		Customer: customer{
			Name: q.Request.Customer.Name, Email: q.Request.Customer.Email,
			Phone: q.Request.Customer.Phone, Organization: q.Request.Customer.Organization,
		},
		Notes: q.Request.Notes, PlatterQuantity: q.Request.PlatterQuantity,
	}
	for _, d := range q.Request.Drinks {
		reqDoc.Drinks = append(reqDoc.Drinks, selection{ItemID: d.ItemID, Quantity: d.Quantity})
	}
	for _, e := range q.Request.Extras {
		reqDoc.Extras = append(reqDoc.Extras, selection{ItemID: e.ItemID, Quantity: e.Quantity})
	}
	if reqDoc.Drinks == nil {
		reqDoc.Drinks = []selection{}
	}
	if reqDoc.Extras == nil {
		reqDoc.Extras = []selection{}
	}

	type line struct {
		ItemID           string `json:"itemId"`
		Name             string `json:"name"`
		Selection        string `json:"selection"`
		Quantity         int    `json:"quantity"`
		IncludedQuantity int    `json:"includedQuantity"`
		ChargedQuantity  int    `json:"chargedQuantity"`
		UnitPrice        int64  `json:"unitPrice"`
		LineTotal        int64  `json:"lineTotal"`
	}
	type packageDoc struct {
		ID               string `json:"id"`
		Price            int64  `json:"price"`
		Currency         string `json:"currency"`
		DurationMinutes  int    `json:"durationMinutes"`
		MaxGuests        int    `json:"maxGuests"`
		IncludedDrinks   int    `json:"includedDrinks"`
		IncludedPlatters int    `json:"includedPlatters"`
	}
	type pricingDoc struct {
		Package  packageDoc `json:"package"`
		Lines    []line     `json:"lines"`
		Total    int64      `json:"total"`
		Currency string     `json:"currency"`
	}
	priceDoc := pricingDoc{Total: q.Total, Currency: q.Currency}
	priceDoc.Package = packageDoc{
		ID: q.Package.ID, Price: q.Package.Price, Currency: q.Package.Currency,
		DurationMinutes: q.Package.DurationMinutes, MaxGuests: q.Package.MaxGuests,
		IncludedDrinks: q.Package.IncludedDrinks, IncludedPlatters: q.Package.IncludedPlatters,
	}
	for _, l := range q.Lines {
		priceDoc.Lines = append(priceDoc.Lines, line{
			ItemID: l.ItemID, Name: l.Name, Selection: l.Selection,
			Quantity: l.Quantity, IncludedQuantity: l.IncludedQuantity,
			ChargedQuantity: l.ChargedQuantity, UnitPrice: l.UnitPrice, LineTotal: l.LineTotal,
		})
	}
	if priceDoc.Lines == nil {
		priceDoc.Lines = []line{}
	}

	if request, err = json.Marshal(reqDoc); err != nil {
		return nil, nil, fmt.Errorf("encode request quote: %w", err)
	}
	if pricing, err = json.Marshal(priceDoc); err != nil {
		return nil, nil, fmt.Errorf("encode harga quote: %w", err)
	}
	return request, pricing, nil
}
