package reservation

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresStore membaca konfigurasi, menyimpan quote, dan membuat reservasi.
type PostgresStore struct {
	pool *pgxpool.Pool
}

// NewPostgresStore membungkus pool.
func NewPostgresStore(pool *pgxpool.Pool) *PostgresStore { return &PostgresStore{pool: pool} }

// LoadConfig membaca paket, jam buka, opsi, resource, dan katalog dalam satu
// snapshot pembacaan.
func (s *PostgresStore) LoadConfig(ctx context.Context) (Config, error) {
	cfg := Config{
		Options:        map[string][]Option{},
		Items:          map[string]Item{},
		CategoryLabels: map[string]string{},
		Packages:       map[string]Package{},
	}

	pkgRows, err := s.pool.Query(ctx, `SELECT id, price, currency, duration_minutes, max_guests,
		       included_drinks, included_platters, min_spend, revision
		FROM reservation_packages ORDER BY id`)
	if err != nil {
		return Config{}, fmt.Errorf("baca paket: %w", err)
	}
	for pkgRows.Next() {
		var pkg Package
		if err := pkgRows.Scan(&pkg.ID, &pkg.Price, &pkg.Currency,
			&pkg.DurationMinutes, &pkg.MaxGuests, &pkg.IncludedDrinks,
			&pkg.IncludedPlatters, &pkg.MinSpend, &pkg.Revision); err != nil {
			pkgRows.Close()
			return Config{}, fmt.Errorf("scan paket: %w", err)
		}
		cfg.Packages[pkg.ID] = pkg
		if pkg.ID == PackageID {
			cfg.Package = pkg
		}
	}
	if err := pkgRows.Err(); err != nil {
		pkgRows.Close()
		return Config{}, fmt.Errorf("iterasi paket: %w", err)
	}
	pkgRows.Close()
	if cfg.Package.ID == "" {
		return Config{}, fmt.Errorf("paket reservasi %q belum di-seed", PackageID)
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

	if err := s.pool.QueryRow(ctx, `SELECT id::text, name FROM resources WHERE active LIMIT 1`).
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

	if err := s.pool.QueryRow(ctx, `SELECT GREATEST(
			(SELECT revision FROM site_settings WHERE id = 1),
			(SELECT COALESCE(MAX(revision), 1) FROM reservation_packages),
			(SELECT COALESCE(MAX(revision), 1) FROM menu_categories),
			(SELECT COALESCE(MAX(revision), 1) FROM menu_items)
		)`).Scan(&cfg.Revision); err != nil {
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

// --- dokumen jsonb yang dipakai quote dan reservasi ---

type selectionDoc struct {
	ItemID   string `json:"itemId"`
	Quantity int    `json:"quantity"`
}

type customerDoc struct {
	Name         string `json:"name"`
	Email        string `json:"email"`
	Phone        string `json:"phone"`
	Organization string `json:"organization,omitempty"`
}

type requestDoc struct {
	PackageID       string         `json:"packageId,omitempty"`
	Date            string         `json:"date"`
	StartHour       int            `json:"startHour"`
	RoomPreference  string         `json:"roomPreference"`
	GuestCount      int            `json:"guestCount"`
	TableLayout     string         `json:"tableLayout"`
	Purpose         string         `json:"purpose"`
	Customer        customerDoc    `json:"customer"`
	Notes           string         `json:"notes,omitempty"`
	PlatterQuantity int            `json:"platterQuantity"`
	Drinks          []selectionDoc `json:"drinks"`
	Extras          []selectionDoc `json:"extras"`
}

type lineDoc struct {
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
	MinSpend         int64  `json:"minSpend,omitempty"`
}

type pricingDoc struct {
	Package  packageDoc `json:"package"`
	Lines    []lineDoc  `json:"lines"`
	Total    int64      `json:"total"`
	Currency string     `json:"currency"`
}

func quotePayload(q *Quote) (request []byte, pricing []byte, err error) {
	reqDoc := requestDoc{
		PackageID: q.Request.PackageID,
		Date:      q.Request.Date, StartHour: q.Request.StartHour,
		RoomPreference: q.Request.RoomPreference, GuestCount: q.Request.GuestCount,
		TableLayout: q.Request.TableLayout, Purpose: q.Request.Purpose,
		Customer: customerDoc{
			Name: q.Request.Customer.Name, Email: q.Request.Customer.Email,
			Phone: q.Request.Customer.Phone, Organization: q.Request.Customer.Organization,
		},
		Notes: q.Request.Notes, PlatterQuantity: q.Request.PlatterQuantity,
	}
	for _, d := range q.Request.Drinks {
		reqDoc.Drinks = append(reqDoc.Drinks, selectionDoc{ItemID: d.ItemID, Quantity: d.Quantity})
	}
	for _, e := range q.Request.Extras {
		reqDoc.Extras = append(reqDoc.Extras, selectionDoc{ItemID: e.ItemID, Quantity: e.Quantity})
	}
	if reqDoc.Drinks == nil {
		reqDoc.Drinks = []selectionDoc{}
	}
	if reqDoc.Extras == nil {
		reqDoc.Extras = []selectionDoc{}
	}

	priceDoc := pricingDoc{Package: packageToDoc(q.Package), Total: q.Total, Currency: q.Currency}
	for _, l := range q.Lines {
		priceDoc.Lines = append(priceDoc.Lines, lineDoc{
			ItemID: l.ItemID, Name: l.Name, Selection: l.Selection,
			Quantity: l.Quantity, IncludedQuantity: l.IncludedQuantity,
			ChargedQuantity: l.ChargedQuantity, UnitPrice: l.UnitPrice, LineTotal: l.LineTotal,
		})
	}
	if priceDoc.Lines == nil {
		priceDoc.Lines = []lineDoc{}
	}

	if request, err = json.Marshal(reqDoc); err != nil {
		return nil, nil, fmt.Errorf("encode request quote: %w", err)
	}
	if pricing, err = json.Marshal(priceDoc); err != nil {
		return nil, nil, fmt.Errorf("encode harga quote: %w", err)
	}
	return request, pricing, nil
}

func packageToDoc(p Package) packageDoc {
	return packageDoc{
		ID: p.ID, Price: p.Price, Currency: p.Currency,
		DurationMinutes: p.DurationMinutes, MaxGuests: p.MaxGuests,
		IncludedDrinks: p.IncludedDrinks, IncludedPlatters: p.IncludedPlatters,
		MinSpend: p.MinSpend,
	}
}

func decodeRequest(raw []byte) (Request, error) {
	var doc requestDoc
	if err := json.Unmarshal(raw, &doc); err != nil {
		return Request{}, fmt.Errorf("decode request quote: %w", err)
	}
	req := Request{
		PackageID: doc.PackageID,
		Date:      doc.Date, StartHour: doc.StartHour, RoomPreference: doc.RoomPreference,
		GuestCount: doc.GuestCount, TableLayout: doc.TableLayout, Purpose: doc.Purpose,
		Notes: doc.Notes, PlatterQuantity: doc.PlatterQuantity,
		Customer: Customer{
			Name: doc.Customer.Name, Email: doc.Customer.Email,
			Phone: doc.Customer.Phone, Organization: doc.Customer.Organization,
		},
	}
	for _, d := range doc.Drinks {
		req.Drinks = append(req.Drinks, Selection{ItemID: d.ItemID, Quantity: d.Quantity})
	}
	for _, e := range doc.Extras {
		req.Extras = append(req.Extras, Selection{ItemID: e.ItemID, Quantity: e.Quantity})
	}
	return req, nil
}

// decodePackage membaca package_snapshot yang disimpan sebagai objek datar
// (bukan dibungkus pricing). Memakai decodePricing untuk snapshot adalah bug:
// hasilnya nol tanpa error.
func decodePackage(raw []byte) (Package, error) {
	var doc packageDoc
	if err := json.Unmarshal(raw, &doc); err != nil {
		return Package{}, fmt.Errorf("decode snapshot paket: %w", err)
	}
	return Package{
		ID: doc.ID, Price: doc.Price, Currency: doc.Currency,
		DurationMinutes: doc.DurationMinutes, MaxGuests: doc.MaxGuests,
		IncludedDrinks: doc.IncludedDrinks, IncludedPlatters: doc.IncludedPlatters,
		MinSpend: doc.MinSpend,
	}, nil
}

func decodePricing(raw []byte) (Package, []Line, error) {
	var doc pricingDoc
	if err := json.Unmarshal(raw, &doc); err != nil {
		return Package{}, nil, fmt.Errorf("decode harga: %w", err)
	}
	pkg := Package{
		ID: doc.Package.ID, Price: doc.Package.Price, Currency: doc.Package.Currency,
		DurationMinutes: doc.Package.DurationMinutes, MaxGuests: doc.Package.MaxGuests,
		IncludedDrinks: doc.Package.IncludedDrinks, IncludedPlatters: doc.Package.IncludedPlatters,
		MinSpend: doc.Package.MinSpend,
	}
	lines := make([]Line, 0, len(doc.Lines))
	for _, l := range doc.Lines {
		lines = append(lines, Line{
			ItemID: l.ItemID, Name: l.Name, Selection: l.Selection,
			Quantity: l.Quantity, IncludedQuantity: l.IncludedQuantity,
			ChargedQuantity: l.ChargedQuantity, UnitPrice: l.UnitPrice, LineTotal: l.LineTotal,
		})
	}
	return pkg, lines, nil
}
