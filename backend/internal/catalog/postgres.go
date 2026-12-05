package catalog

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/model"
)

// Postgres adalah repository katalog dan data bisnis dari PostgreSQL.
//
// Hanya item aktif yang dikirim ke publik; item yang dinonaktifkan staf tetap
// tersimpan untuk riwayat reservasi lama.
type Postgres struct {
	pool *pgxpool.Pool
}

// NewPostgres membungkus pool karena package ini tidak memiliki pool.
func NewPostgres(pool *pgxpool.Pool) *Postgres { return &Postgres{pool: pool} }

type presentasi struct {
	Description string       `json:"description"`
	Tags        []string     `json:"tags"`
	Photo       *model.Photo `json:"photo"`
}

// Menu membaca kategori dan item aktif, dikelompokkan per kategori.
func (p *Postgres) Menu(ctx context.Context) ([]model.MenuCategory, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT c.id, c.label, c.description, c.sort_order,
		       i.id, i.name, i.price, i.max_price, i.presentation
		FROM menu_categories c
		JOIN menu_items i ON i.category_id = c.id AND i.active
		ORDER BY c.sort_order, i.name`)
	if err != nil {
		return nil, fmt.Errorf("baca menu: %w", err)
	}
	defer rows.Close()

	byID := map[string]*model.MenuCategory{}
	order := make([]string, 0, 8)
	for rows.Next() {
		var (
			catID, catLabel, catDesc string
			sortOrder                int
			itemID, itemName         string
			price                    int64
			maxPrice                 *int64
			presentation             []byte
		)
		if err := rows.Scan(&catID, &catLabel, &catDesc, &sortOrder,
			&itemID, &itemName, &price, &maxPrice, &presentation); err != nil {
			return nil, fmt.Errorf("scan menu: %w", err)
		}
		category, ok := byID[catID]
		if !ok {
			category = &model.MenuCategory{ID: catID, Label: catLabel, Description: catDesc}
			byID[catID] = category
			order = append(order, catID)
		}
		item := model.MenuItem{
			ID:         itemID,
			Name:       itemName,
			Price:      price,
			MaxPrice:   maxPrice,
			CategoryID: catID,
		}
		if len(presentation) > 0 {
			var pr presentasi
			if err := json.Unmarshal(presentation, &pr); err != nil {
				return nil, fmt.Errorf("presentasi %s: %w", itemID, err)
			}
			item.Description = pr.Description
			item.Tags = pr.Tags
			item.Photo = pr.Photo
		}
		category.Items = append(category.Items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi menu: %w", err)
	}

	out := make([]model.MenuCategory, 0, len(order))
	for _, id := range order {
		out = append(out, *byID[id])
	}
	return out, nil
}

// Site membaca identitas bisnis tunggal.
func (p *Postgres) Site(ctx context.Context) (model.Site, error) {
	var (
		site        model.Site
		hoursRaw    []byte
		featuredRaw []byte
	)
	err := p.pool.QueryRow(ctx, `
		SELECT name, address, instagram, whatsapp, maps, hours, featured_ids
		FROM site_settings WHERE id = 1`).
		Scan(&site.Name, &site.Address, &site.Instagram, &site.WhatsApp, &site.Maps, &hoursRaw, &featuredRaw)
	if err != nil {
		return model.Site{}, fmt.Errorf("baca site: %w", err)
	}
	if err := json.Unmarshal(hoursRaw, &site.Hours); err != nil {
		return model.Site{}, fmt.Errorf("jam buka site: %w", err)
	}
	if err := json.Unmarshal(featuredRaw, &site.Featured); err != nil {
		return model.Site{}, fmt.Errorf("featured site: %w", err)
	}
	if site.Hours == nil {
		site.Hours = []model.OpeningHours{}
	}
	if site.Featured == nil {
		site.Featured = []string{}
	}
	return site, nil
}

// FindItems mengambil item berdasarkan id, termasuk yang nonaktif, supaya
// pemanggil bisa membedakan "tidak ada" dan "tidak aktif".
func (p *Postgres) FindItems(ctx context.Context, ids []string) ([]model.MenuItem, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	rows, err := p.pool.Query(ctx, `
		SELECT id, name, price, max_price, category_id
		FROM menu_items WHERE id = ANY($1)`, ids)
	if err != nil {
		return nil, fmt.Errorf("cari item: %w", err)
	}
	defer rows.Close()

	found := map[string]model.MenuItem{}
	for rows.Next() {
		var it model.MenuItem
		if err := rows.Scan(&it.ID, &it.Name, &it.Price, &it.MaxPrice, &it.CategoryID); err != nil {
			return nil, fmt.Errorf("scan item: %w", err)
		}
		found[it.ID] = it
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi item: %w", err)
	}

	out := make([]model.MenuItem, 0, len(ids))
	missing := make([]string, 0)
	for _, id := range ids {
		it, ok := found[id]
		if !ok {
			missing = append(missing, id)
			continue
		}
		out = append(out, it)
	}
	if len(missing) > 0 {
		sort.Strings(missing)
		return nil, fmt.Errorf("menu id tidak ditemukan: %s", missing[0])
	}
	return out, nil
}
