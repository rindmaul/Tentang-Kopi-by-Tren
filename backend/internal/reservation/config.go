package reservation

import (
	"fmt"
	"sort"
	"time"
)

// Paket reservasi yang tersedia.
const (
	// PackageID adalah paket meeting room berbayar (Rp500.000, 2 jam).
	PackageID = "meeting-room-2-jam"
	// FNBPackageID adalah paket F&B: belanja menu minimal Rp1.250.000
	// mendapat meeting room gratis selama 2 jam.
	FNBPackageID = "meeting-room-fnb-1250"
	// FNBPackageMinSpend adalah ambang belanja F&B untuk paket gratis ruang.
	FNBPackageMinSpend int64 = 1_250_000
)

// Package adalah snapshot paket reservasi beserta revisinya.
type Package struct {
	ID               string
	Price            int64
	Currency         string
	DurationMinutes  int
	MaxGuests        int
	IncludedDrinks   int
	IncludedPlatters int
	// MinSpend > 0 menandai paket F&B: tidak ada harga ruang, tetapi tamu
	// wajib membeli menu minimal sebesar nilai ini.
	MinSpend int64
	Revision int64
}

// IsFoodPackage melaporkan apakah paket memakai aturan belanja F&B.
func (p Package) IsFoodPackage() bool { return p.MinSpend > 0 }

// Hours adalah jam buka satu hari ISO (Senin=1 ... Minggu=7).
type Hours struct {
	Weekday int    `json:"weekday"`
	Open    string `json:"open"`
	Close   string `json:"close"`
}

// Option adalah satu pilihan tertutup dari backend (ruang, susunan meja,
// keperluan).
type Option struct {
	Kind      string
	ID        string
	Label     string
	SortOrder int
}

// Item adalah potongan katalog yang dibutuhkan perhitungan harga.
type Item struct {
	ID            string
	Name          string
	CategoryID    string
	Price         int64
	MaxPrice      *int64
	DrinkEligible bool
	ExtraEligible bool
	Active        bool
}

// HasDeterminatePrice melaporkan apakah item punya harga tunggal. Item dengan
// rentang harga tidak boleh dibeli sebagai tambahan.
func (i Item) HasDeterminatePrice() bool { return i.MaxPrice == nil }

// Config adalah seluruh konfigurasi reservasi yang dibaca dari database.
type Config struct {
	Revision int64
	Timezone string
	// Package adalah paket default untuk kompatibilitas klien lama.
	Package Package
	// Packages berisi seluruh paket aktif yang bisa dipilih tamu.
	Packages       map[string]Package
	OpeningHours   []Hours
	Options        map[string][]Option
	Items          map[string]Item
	CategoryLabels map[string]string
	PaymentMinutes int
	GraceMinutes   int
	ResourceID     string
	ResourceLabel  string
	Location       *time.Location
}

// PackageByID memilih paket berdasarkan id. ID kosong berarti paket default.
func (c Config) PackageByID(id string) (Package, bool) {
	if id == "" {
		if c.Package.ID == "" {
			return Package{}, false
		}
		return c.Package, true
	}
	if pkg, ok := c.Packages[id]; ok {
		return pkg, true
	}
	return Package{}, false
}

// SortedPackages mengembalikan paket dengan paket default lebih dulu.
func (c Config) SortedPackages() []Package {
	out := make([]Package, 0, len(c.Packages))
	for _, pkg := range c.Packages {
		out = append(out, pkg)
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].ID == PackageID {
			return true
		}
		if out[j].ID == PackageID {
			return false
		}
		return out[i].ID < out[j].ID
	})
	return out
}

// OptionByID mencari pilihan berdasarkan jenis dan id.
func (c Config) OptionByID(kind, id string) (Option, bool) {
	for _, o := range c.Options[kind] {
		if o.ID == id {
			return o, true
		}
	}
	return Option{}, false
}

// HoursFor mengembalikan jam buka untuk satu hari ISO.
func (c Config) HoursFor(weekday int) (Hours, bool) {
	for _, h := range c.OpeningHours {
		if h.Weekday == weekday {
			return h, true
		}
	}
	return Hours{}, false
}

// Slot adalah satu rentang waktu reservasi yang sudah divalidasi.
type Slot struct {
	Start time.Time
	End   time.Time
}

// ValidateSlot memeriksa tanggal, jam mulai, jam buka, durasi, dan batas tutup.
//
// Aturan: jam mulai bulat, durasi tepat sesuai paket, dan reservasi harus
// selesai paling lambat saat tutup. Reservasi bersambung (10:00-12:00 lalu
// 12:00-14:00) sah karena akhir satu slot sama dengan awal slot berikutnya.
func (c Config) ValidateSlot(date time.Time, startHour int, now time.Time) (Slot, error) {
	return c.ValidateSlotFor(c.Package, date, startHour, now)
}

// ValidateSlotFor memeriksa slot memakai durasi paket tertentu.
func (c Config) ValidateSlotFor(pkg Package, date time.Time, startHour int, now time.Time) (Slot, error) {
	loc := c.Location
	if loc == nil {
		var err error
		if loc, err = LoadLocation(); err != nil {
			return Slot{}, err
		}
	}
	if err := ValidateBookingDate(date, now, loc); err != nil {
		return Slot{}, err
	}
	if startHour < 0 || startHour > 23 {
		return Slot{}, fmt.Errorf("jam mulai harus antara 0 dan 23")
	}

	day := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, loc)
	hours, ok := c.HoursFor(ISOWeekday(day))
	if !ok {
		return Slot{}, fmt.Errorf("jam buka untuk hari itu belum diatur")
	}
	openHour, openMinute, err := ParseClock(hours.Open)
	if err != nil {
		return Slot{}, fmt.Errorf("jam buka tidak valid: %w", err)
	}
	closeHour, closeMinute, err := ParseClock(hours.Close)
	if err != nil {
		return Slot{}, fmt.Errorf("jam tutup tidak valid: %w", err)
	}

	start := time.Date(day.Year(), day.Month(), day.Day(), startHour, 0, 0, 0, loc)
	opensAt := time.Date(day.Year(), day.Month(), day.Day(), openHour, openMinute, 0, 0, loc)
	closesAt := time.Date(day.Year(), day.Month(), day.Day(), closeHour, closeMinute, 0, 0, loc)
	end := start.Add(time.Duration(pkg.DurationMinutes) * time.Minute)

	if start.Before(opensAt) {
		return Slot{}, fmt.Errorf("jam mulai paling awal %s", hours.Open)
	}
	if end.After(closesAt) {
		return Slot{}, fmt.Errorf("reservasi %d menit harus selesai paling lambat %s", pkg.DurationMinutes, hours.Close)
	}
	return Slot{Start: start, End: end}, nil
}

// Window dari config, dipakai test dan endpoint ketersediaan.
func (c Config) Window(now time.Time) (earliest, latest time.Time) {
	loc := c.Location
	if loc == nil {
		loc, _ = LoadLocation()
	}
	return BookingWindow(now, loc)
}

// SortedOptions mengembalikan opsi satu jenis menurut sort_order database.
func (c Config) SortedOptions(kind string) []Option {
	out := append([]Option(nil), c.Options[kind]...)
	sort.SliceStable(out, func(i, j int) bool { return out[i].SortOrder < out[j].SortOrder })
	return out
}
