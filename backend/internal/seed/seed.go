// Package seed mengisi data konfigurasi awal ke PostgreSQL.
//
// Sifat operasi ini idempoten dan tidak pernah menyentuh data operasional
// (reservasi, pembayaran, klaim, job, audit). Menjalankan berulang kali aman.
//
// Kolom `active` pada menu_items sengaja tidak di-update: kalau staf sudah
// menonaktifkan sebuah item, seed ulang tidak boleh menghidupkannya lagi.
package seed

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/reservation"
)

// Hasil seed, dicetak CLI supaya operator tahu apa yang berubah.
type Result struct {
	Categories int
	Items      int
	Options    int
	PackageID  string
	ResourceID string
}

// PackageID dan FNBPackageID diteruskan dari paket reservation supaya hanya
// ada satu definisi.
const (
	PackageID    = reservation.PackageID
	FNBPackageID = reservation.FNBPackageID
)

// Kategori yang boleh dipilih sebagai minuman yang termasuk paket.
var kategoriMinuman = []string{"kopi-dingin", "minuman-panas", "non-kopi"}

// Kategori yang itemnya boleh dibeli sebagai menu tambahan.
var kategoriTambahan = []string{"makanan", "camilan", "kopi-dingin", "minuman-panas", "non-kopi", "tambahan"}

// Opsi pilihan yang dipakai form reservasi.
var opsiReservasi = []struct {
	kind  string
	id    string
	label string
}{
	{"room_preference", "indoor", "Ruang indoor"},
	{"room_preference", "outdoor", "Ruang outdoor"},
	{"table_layout", "Latter U", "Latter U"},
	{"table_layout", "Boardroom", "Boardroom"},
	{"table_layout", "Parallel", "Parallel"},
	{"table_layout", "Classroom", "Classroom"},
	{"purpose", "Rapat / meeting", "Rapat / meeting"},
	{"purpose", "Presentasi / seminar", "Presentasi / seminar"},
	{"purpose", "Gathering / arisan", "Gathering / arisan"},
	{"purpose", "Ulang tahun / perayaan", "Ulang tahun / perayaan"},
	{"purpose", "Lainnya", "Lainnya"},
}

// JamBuka adalah jam buka numerik per hari ISO (Senin=1, Minggu=7).
type JamBuka struct {
	Weekday int    `json:"weekday"`
	Open    string `json:"open"`
	Close   string `json:"close"`
}

// jamBukaSesuaiSite adalah aturan jam buka yang dipakai perhitungan slot.
var jamBukaSesuaiSite = []JamBuka{
	{1, "10:00", "21:00"}, {2, "10:00", "21:00"}, {3, "10:00", "21:00"}, {4, "10:00", "21:00"},
	{5, "10:00", "22:00"},
	{6, "08:00", "22:00"},
	{7, "08:00", "21:00"},
}

// Apply mengisi data konfigurasi. Satu transaksi: gagal di tengah berarti
// database tetap pada keadaan sebelumnya.
func Apply(ctx context.Context, pool *pgxpool.Pool) (Result, error) {
	menu, err := catalog.SeedMenu()
	if err != nil {
		return Result{}, err
	}
	site, err := catalog.SeedSite()
	if err != nil {
		return Result{}, err
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		return Result{}, fmt.Errorf("mulai transaksi seed: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	res := Result{PackageID: PackageID}
	drink := setOf(kategoriMinuman)
	extra := setOf(kategoriTambahan)

	for i, c := range menu {
		if _, err := tx.Exec(ctx, `
			INSERT INTO menu_categories (id, label, description, sort_order)
			VALUES ($1, $2, $3, $4)
			ON CONFLICT (id) DO UPDATE SET
				label = EXCLUDED.label,
				description = EXCLUDED.description,
				sort_order = EXCLUDED.sort_order,
				revision = menu_categories.revision + 1
			WHERE (menu_categories.label, menu_categories.description, menu_categories.sort_order)
			      IS DISTINCT FROM (EXCLUDED.label, EXCLUDED.description, EXCLUDED.sort_order)`,
			c.ID, c.Label, c.Description, i); err != nil {
			return Result{}, fmt.Errorf("seed kategori %s: %w", c.ID, err)
		}
		res.Categories++

		for _, item := range c.Items {
			presentation, err := json.Marshal(map[string]any{
				"description": item.Description,
				"tags":        item.Tags,
				"photo":       item.Photo,
			})
			if err != nil {
				return Result{}, fmt.Errorf("presentasi %s: %w", item.ID, err)
			}
			bolehMinum := drink[c.ID]
			bolehTambahan := extra[c.ID] && item.MaxPrice == nil
			if _, err := tx.Exec(ctx, `
				INSERT INTO menu_items
					(id, category_id, name, price, max_price, drink_eligible, extra_eligible, presentation)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
				ON CONFLICT (id) DO UPDATE SET
					category_id = EXCLUDED.category_id,
					name = EXCLUDED.name,
					price = EXCLUDED.price,
					max_price = EXCLUDED.max_price,
					drink_eligible = EXCLUDED.drink_eligible,
					extra_eligible = EXCLUDED.extra_eligible,
					presentation = EXCLUDED.presentation,
					revision = menu_items.revision + 1
				WHERE (menu_items.category_id, menu_items.name, menu_items.price, menu_items.max_price,
				       menu_items.drink_eligible, menu_items.extra_eligible, menu_items.presentation)
				      IS DISTINCT FROM (EXCLUDED.category_id, EXCLUDED.name, EXCLUDED.price, EXCLUDED.max_price,
				       EXCLUDED.drink_eligible, EXCLUDED.extra_eligible, EXCLUDED.presentation)`,
				item.ID, c.ID, item.Name, item.Price, item.MaxPrice, bolehMinum, bolehTambahan, presentation); err != nil {
				return Result{}, fmt.Errorf("seed item %s: %w", item.ID, err)
			}
			res.Items++
		}
	}

	hours, err := json.Marshal(jamBukaSesuaiSite)
	if err != nil {
		return Result{}, err
	}
	siteHours, err := json.Marshal(site.Hours)
	if err != nil {
		return Result{}, err
	}
	featured, err := json.Marshal(site.Featured)
	if err != nil {
		return Result{}, err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO site_settings (id, name, address, instagram, whatsapp, maps, timezone, hours, featured_ids, booking_hours)
		VALUES (1, $1, $2, $3, $4, $5, 'Asia/Jakarta', $6, $7, $8)
		ON CONFLICT (id) DO UPDATE SET
			name = EXCLUDED.name,
			address = EXCLUDED.address,
			instagram = EXCLUDED.instagram,
			whatsapp = EXCLUDED.whatsapp,
			maps = EXCLUDED.maps,
			timezone = EXCLUDED.timezone,
			hours = EXCLUDED.hours,
			featured_ids = EXCLUDED.featured_ids,
			booking_hours = EXCLUDED.booking_hours,
			revision = site_settings.revision + 1
		WHERE (site_settings.name, site_settings.address, site_settings.instagram, site_settings.whatsapp,
		       site_settings.maps, site_settings.timezone, site_settings.hours,
		       site_settings.featured_ids, site_settings.booking_hours)
		      IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.address, EXCLUDED.instagram, EXCLUDED.whatsapp,
		       EXCLUDED.maps, EXCLUDED.timezone, EXCLUDED.hours,
		       EXCLUDED.featured_ids, EXCLUDED.booking_hours)`,
		site.Name, site.Address, site.Instagram, site.WhatsApp, site.Maps, siteHours, featured, hours); err != nil {
		return Result{}, fmt.Errorf("seed site: %w", err)
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO reservation_packages
			(id, price, duration_minutes, max_guests, included_drinks, included_platters, min_spend)
		VALUES ($1, 500000, 120, 25, 5, 3, 0)
		ON CONFLICT (id) DO UPDATE SET
			price = EXCLUDED.price,
			duration_minutes = EXCLUDED.duration_minutes,
			max_guests = EXCLUDED.max_guests,
			included_drinks = EXCLUDED.included_drinks,
			included_platters = EXCLUDED.included_platters,
			min_spend = EXCLUDED.min_spend,
			revision = reservation_packages.revision + 1
		WHERE (reservation_packages.price, reservation_packages.duration_minutes,
		       reservation_packages.max_guests, reservation_packages.included_drinks,
		       reservation_packages.included_platters, reservation_packages.min_spend)
		      IS DISTINCT FROM (EXCLUDED.price, EXCLUDED.duration_minutes,
		       EXCLUDED.max_guests, EXCLUDED.included_drinks, EXCLUDED.included_platters,
		       EXCLUDED.min_spend)`,
		PackageID); err != nil {
		return Result{}, fmt.Errorf("seed paket: %w", err)
	}

	// Paket F&B: tidak ada biaya ruang, tetapi belanja menu minimal
	// Rp1.250.000. Menu dipilih bebas lewat extras, bukan paket minuman tetap.
	if _, err := tx.Exec(ctx, `
		INSERT INTO reservation_packages
			(id, price, duration_minutes, max_guests, included_drinks, included_platters, min_spend)
		VALUES ($1, 0, 120, 25, 0, 0, $2)
		ON CONFLICT (id) DO UPDATE SET
			price = EXCLUDED.price,
			duration_minutes = EXCLUDED.duration_minutes,
			max_guests = EXCLUDED.max_guests,
			included_drinks = EXCLUDED.included_drinks,
			included_platters = EXCLUDED.included_platters,
			min_spend = EXCLUDED.min_spend,
			revision = reservation_packages.revision + 1
		WHERE (reservation_packages.price, reservation_packages.duration_minutes,
		       reservation_packages.max_guests, reservation_packages.included_drinks,
		       reservation_packages.included_platters, reservation_packages.min_spend)
		      IS DISTINCT FROM (EXCLUDED.price, EXCLUDED.duration_minutes,
		       EXCLUDED.max_guests, EXCLUDED.included_drinks, EXCLUDED.included_platters,
		       EXCLUDED.min_spend)`,
		FNBPackageID, reservation.FNBPackageMinSpend); err != nil {
		return Result{}, fmt.Errorf("seed paket F&B: %w", err)
	}

	// Opsi tidak direferensikan foreign key, jadi aman diganti utuh.
	if _, err := tx.Exec(ctx, "DELETE FROM reservation_options"); err != nil {
		return Result{}, fmt.Errorf("reset opsi: %w", err)
	}
	for i, o := range opsiReservasi {
		if _, err := tx.Exec(ctx,
			"INSERT INTO reservation_options (kind, id, label, sort_order, active) VALUES ($1, $2, $3, $4, true)",
			o.kind, o.id, o.label, i); err != nil {
			return Result{}, fmt.Errorf("seed opsi %s/%s: %w", o.kind, o.id, err)
		}
		res.Options++
	}

	// Satu resource aktif untuk seluruh area meeting.
	if _, err := tx.Exec(ctx,
		"INSERT INTO resources (name) SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM resources WHERE active)",
		"Meeting room"); err != nil {
		return Result{}, fmt.Errorf("seed resource: %w", err)
	}
	if err := tx.QueryRow(ctx, "SELECT id FROM resources WHERE active LIMIT 1").Scan(&res.ResourceID); err != nil {
		return Result{}, fmt.Errorf("baca resource aktif: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return Result{}, fmt.Errorf("commit seed: %w", err)
	}
	return res, nil
}

// Rev revisi konfigurasi (dipakai quote) = revisi tertinggi di antara
// site, paket, dan katalog.
func Rev(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}) (int64, error) {
	var rev int64
	err := q.QueryRow(ctx, `
		SELECT GREATEST(
			(SELECT revision FROM site_settings WHERE id = 1),
			(SELECT COALESCE(MAX(revision), 1) FROM reservation_packages),
			(SELECT COALESCE(MAX(revision), 1) FROM menu_categories),
			(SELECT COALESCE(MAX(revision), 1) FROM menu_items)
		)`).Scan(&rev)
	return rev, err
}

func setOf(values []string) map[string]bool {
	m := make(map[string]bool, len(values))
	for _, v := range values {
		m[v] = true
	}
	return m
}
