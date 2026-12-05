package reservation

import (
	"fmt"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	// QuoteTTL adalah masa berlaku quote: dua menit menurut plan.
	QuoteTTL = 2 * time.Minute

	maxNameLength         = 100
	minNameLength         = 3
	maxEmailLength        = 254
	maxOrganizationLength = 120
	maxNotesLength        = 1000
	maxExtraPerItem       = 20
	maxPlatters           = 3
	maxGuests             = 25
	minGuests             = 1
	requiredDrinks        = 5

	// PlatterItemID adalah item sintetis untuk platter paket (termasuk harga).
	PlatterItemID = "platter"
)

var (
	phonePattern = regexp.MustCompile(`^\+62[0-9]{8,13}$`)
	phoneStrip   = strings.NewReplacer(" ", "", "-", "", ".", "", "(", "", ")", "", "\t", "")
)

// Batas yang juga dipublikasikan lewat /v1/reservation-config.
const (
	MaxExtrasPerItem      = maxExtraPerItem
	MaxNotesLength        = maxNotesLength
	MaxOrganizationLength = maxOrganizationLength
	MaxPlatters           = maxPlatters
	MaxGuests             = maxGuests
	RequiredDrinks        = requiredDrinks
)

// Customer adalah data pemesan.
type Customer struct {
	Name         string
	Email        string
	Phone        string
	Organization string
}

// Selection adalah satu pilihan item dengan jumlahnya.
type Selection struct {
	ItemID   string
	Quantity int
}

// Request adalah isi quote yang sudah tervalidasi bentuknya.
type Request struct {
	PackageID       string
	Date            string
	StartHour       int
	RoomPreference  string
	GuestCount      int
	TableLayout     string
	Purpose         string
	Customer        Customer
	Notes           string
	PlatterQuantity int
	Drinks          []Selection
	Extras          []Selection
}

// FieldError menunjuk satu field yang salah.
type FieldError struct {
	Field   string
	Message string
}

// ValidationError mengumpulkan semua kesalahan sekaligus supaya klien bisa
// menampilkan semuanya, bukan satu per percobaan.
type ValidationError struct {
	Fields []FieldError
}

func (e *ValidationError) Error() string {
	if len(e.Fields) == 0 {
		return "permintaan tidak valid"
	}
	return e.Fields[0].Field + ": " + e.Fields[0].Message
}

// Add menambahkan satu kesalahan field.
func (e *ValidationError) Add(field, message string) {
	e.Fields = append(e.Fields, FieldError{Field: field, Message: message})
}

// Line adalah satu baris quote. IncludedQuantity tidak menambah total;
// hanya chargedQuantity yang dihitung.
type Line struct {
	ItemID           string
	Name             string
	Selection        string
	Quantity         int
	IncludedQuantity int
	ChargedQuantity  int
	UnitPrice        int64
	LineTotal        int64
}

// Quote adalah hasil perhitungan otoritatif server.
type Quote struct {
	ID             string
	ExpiresAt      time.Time
	ConfigRevision int64
	ResourceID     string
	ResourceLabel  string
	Start          time.Time
	End            time.Time
	Package        Package
	Lines          []Line
	Total          int64
	Currency       string
	Request        Request
}

// Build memvalidasi request terhadap konfigurasi dan menghitung quote.
//
// Tidak ada harga atau status yang dipercaya dari klien: semua diambil dari
// Config yang dibaca database.
func Build(cfg Config, req Request, now time.Time) (Quote, error) {
	verr := &ValidationError{}
	loc := cfg.Location
	if loc == nil {
		var err error
		if loc, err = LoadLocation(); err != nil {
			return Quote{}, err
		}
	}
	_ = loc

	req = sanitize(req)
	pkg, packageOK := cfg.PackageByID(req.PackageID)
	if !packageOK {
		verr.Add("packageId", "paket reservasi tidak dikenal")
		pkg = cfg.Package
	}
	req.PackageID = pkg.ID

	date, dateErr := ParseDate(req.Date, loc)
	if dateErr != nil {
		verr.Add("date", dateErr.Error())
	}

	maxGuestCount := pkg.MaxGuests
	if maxGuestCount < minGuests {
		maxGuestCount = maxGuests
	}
	if req.GuestCount < minGuests || req.GuestCount > maxGuestCount {
		verr.Add("guestCount", fmt.Sprintf("jumlah tamu harus antara %d dan %d", minGuests, maxGuestCount))
	}
	if _, ok := cfg.OptionByID("room_preference", req.RoomPreference); !ok {
		verr.Add("roomPreference", "pilihan ruang tidak dikenal")
	}
	if _, ok := cfg.OptionByID("table_layout", req.TableLayout); !ok {
		verr.Add("tableLayout", "susunan meja tidak dikenal")
	}
	if _, ok := cfg.OptionByID("purpose", req.Purpose); !ok {
		verr.Add("purpose", "keperluan tidak dikenal")
	}
	if pkg.IsFoodPackage() {
		if req.PlatterQuantity != 0 {
			verr.Add("platterQuantity", "paket F&B tidak memakai platter paket")
		}
		if len(req.Drinks) > 0 {
			verr.Add("drinks", "paket F&B memilih seluruh menu lewat extras")
		}
	} else if req.PlatterQuantity < 0 || req.PlatterQuantity > maxPlatters {
		verr.Add("platterQuantity", fmt.Sprintf("platter harus antara 0 dan %d", maxPlatters))
	}

	validateCustomer(&req.Customer, verr)
	if utf8.RuneCountInString(req.Notes) > maxNotesLength {
		verr.Add("notes", fmt.Sprintf("catatan maksimal %d karakter", maxNotesLength))
	}

	var drinkLines []Line
	if !pkg.IsFoodPackage() {
		var drinkErr []FieldError
		drinkLines, drinkErr = priceDrinks(cfg, req.Drinks, pkg.IncludedDrinks)
		if drinkErr != nil {
			verr.Fields = append(verr.Fields, drinkErr...)
		}
	}
	extraLines, extraErr := priceExtras(cfg, req.Extras)
	if extraErr != nil {
		verr.Fields = append(verr.Fields, extraErr...)
	}

	if len(verr.Fields) > 0 {
		return Quote{}, verr
	}

	slot, err := cfg.ValidateSlotFor(pkg, date, req.StartHour, now)
	if err != nil {
		return Quote{}, &ValidationError{Fields: []FieldError{{Field: "startHour", Message: err.Error()}}}
	}

	lines := make([]Line, 0, len(drinkLines)+len(extraLines)+1)
	if !pkg.IsFoodPackage() && req.PlatterQuantity > 0 {
		lines = append(lines, Line{
			ItemID:           PlatterItemID,
			Name:             "Platter",
			Selection:        "platter",
			Quantity:         req.PlatterQuantity,
			IncludedQuantity: req.PlatterQuantity,
			ChargedQuantity:  0,
			UnitPrice:        0,
			LineTotal:        0,
		})
	}
	lines = append(lines, drinkLines...)
	lines = append(lines, extraLines...)

	total := pkg.Price
	for _, l := range lines {
		total += l.LineTotal
	}
	if pkg.MinSpend > 0 && total < pkg.MinSpend {
		verr.Add("extras", fmt.Sprintf(
			"minimum pembelian F&B Rp%d belum tercapai; kurang Rp%d",
			pkg.MinSpend, pkg.MinSpend-total,
		))
		return Quote{}, verr
	}

	return Quote{
		ExpiresAt:      now.Add(QuoteTTL),
		ConfigRevision: cfg.Revision,
		ResourceID:     cfg.ResourceID,
		ResourceLabel:  cfg.ResourceLabel,
		Start:          slot.Start,
		End:            slot.End,
		Package:        pkg,
		Lines:          lines,
		Total:          total,
		Currency:       "IDR",
		Request:        req,
	}, nil
}

func sanitize(req Request) Request {
	req.Customer.Name = strings.TrimSpace(req.Customer.Name)
	req.Customer.Email = strings.TrimSpace(strings.ToLower(req.Customer.Email))
	req.Customer.Phone = strings.TrimSpace(req.Customer.Phone)
	req.Customer.Organization = strings.TrimSpace(req.Customer.Organization)
	req.Notes = strings.TrimSpace(req.Notes)
	return req
}

func validateCustomer(c *Customer, verr *ValidationError) {
	nameLen := utf8.RuneCountInString(c.Name)
	if nameLen < minNameLength || nameLen > maxNameLength {
		verr.Add("customer.name", fmt.Sprintf("nama harus %d-%d karakter", minNameLength, maxNameLength))
	}

	if c.Email == "" || len(c.Email) > maxEmailLength {
		verr.Add("customer.email", fmt.Sprintf("email wajib diisi, maksimal %d karakter", maxEmailLength))
	} else if addr, err := mail.ParseAddress(c.Email); err != nil || addr.Address != c.Email || !strings.Contains(c.Email, "@") {
		verr.Add("customer.email", "format email tidak valid")
	}

	phone, err := NormalizePhone(c.Phone)
	if err != nil {
		verr.Add("customer.phone", err.Error())
	} else {
		c.Phone = phone
	}

	if utf8.RuneCountInString(c.Organization) > maxOrganizationLength {
		verr.Add("customer.organization", fmt.Sprintf("instansi maksimal %d karakter", maxOrganizationLength))
	}
}

// NormalizePhone mengubah nomor Indonesia menjadi +62...
//
// Contoh: "0812-3456-7890", "62812...", "+62 812..." semuanya menjadi
// "+6281234567890". Nomor yang tidak masuk akal ditolak.
func NormalizePhone(raw string) (string, error) {
	v := phoneStrip.Replace(strings.TrimSpace(raw))
	if v == "" {
		return "", fmt.Errorf("nomor WhatsApp wajib diisi")
	}
	switch {
	case strings.HasPrefix(v, "+62"):
	case strings.HasPrefix(v, "62"):
		v = "+" + v
	case strings.HasPrefix(v, "0"):
		v = "+62" + strings.TrimPrefix(v, "0")
	case strings.HasPrefix(v, "8"):
		v = "+62" + v
	default:
		return "", fmt.Errorf("nomor WhatsApp harus nomor Indonesia (08... atau +62...)")
	}
	if !phonePattern.MatchString(v) {
		return "", fmt.Errorf("nomor WhatsApp tidak valid")
	}
	return v, nil
}

// priceDrinks memastikan jumlah minuman eligible sesuai paket.
func priceDrinks(cfg Config, selections []Selection, required int) ([]Line, []FieldError) {
	if required < 0 {
		required = 0
	}
	var errs []FieldError
	seen := map[string]bool{}
	totalQty := 0
	lines := make([]Line, 0, len(selections))

	for i, sel := range selections {
		field := fmt.Sprintf("drinks[%d].itemId", i)
		item, ok := cfg.Items[sel.ItemID]
		if sel.ItemID == "" || !ok || !item.DrinkEligible || !item.Active {
			errs = append(errs, FieldError{Field: field, Message: "minuman tidak tersedia"})
			continue
		}
		if seen[sel.ItemID] {
			errs = append(errs, FieldError{Field: field, Message: "minuman yang sama tidak boleh dipilih dua kali"})
			continue
		}
		seen[sel.ItemID] = true
		if sel.Quantity < 1 || sel.Quantity > required {
			errs = append(errs, FieldError{Field: fmt.Sprintf("drinks[%d].quantity", i), Message: "jumlah minuman tidak masuk akal"})
			continue
		}
		totalQty += sel.Quantity
		lines = append(lines, Line{
			ItemID:           item.ID,
			Name:             item.Name,
			Selection:        "drink",
			Quantity:         sel.Quantity,
			IncludedQuantity: sel.Quantity,
			ChargedQuantity:  0,
			UnitPrice:        item.Price,
			LineTotal:        0,
		})
	}
	if totalQty != required {
		errs = append(errs, FieldError{
			Field:   "drinks",
			Message: fmt.Sprintf("harus tepat %d minuman, dipilih %d", required, totalQty),
		})
	}
	return lines, errs
}

// priceExtras menghitung menu tambahan yang dikenakan biaya.
func priceExtras(cfg Config, selections []Selection) ([]Line, []FieldError) {
	var errs []FieldError
	seen := map[string]bool{}
	lines := make([]Line, 0, len(selections))

	for i, sel := range selections {
		field := fmt.Sprintf("extras[%d].itemId", i)
		item, ok := cfg.Items[sel.ItemID]
		if sel.ItemID == "" || !ok || !item.ExtraEligible || !item.Active {
			errs = append(errs, FieldError{Field: field, Message: "menu tambahan tidak tersedia"})
			continue
		}
		if seen[sel.ItemID] {
			errs = append(errs, FieldError{Field: field, Message: "menu tambahan tidak boleh duplikat"})
			continue
		}
		seen[sel.ItemID] = true
		if !item.HasDeterminatePrice() {
			errs = append(errs, FieldError{Field: field, Message: "menu tambahan ini harganya bervariasi dan tidak bisa dihitung"})
			continue
		}
		if sel.Quantity < 1 || sel.Quantity > maxExtraPerItem {
			errs = append(errs, FieldError{
				Field:   fmt.Sprintf("extras[%d].quantity", i),
				Message: fmt.Sprintf("jumlah per item harus antara 1 dan %d", maxExtraPerItem),
			})
			continue
		}
		lines = append(lines, Line{
			ItemID:           item.ID,
			Name:             item.Name,
			Selection:        "extra",
			Quantity:         sel.Quantity,
			IncludedQuantity: 0,
			ChargedQuantity:  sel.Quantity,
			UnitPrice:        item.Price,
			LineTotal:        item.Price * int64(sel.Quantity),
		})
	}
	return lines, errs
}
