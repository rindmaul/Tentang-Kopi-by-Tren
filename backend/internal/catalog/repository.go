// Package catalog menyimpan data menu dan data bisnis.
//
// Sumber kebenaran ada di repository. Implementasi in-memory di bawah hanya
// memuat seed dari JSON lokal supaya backend bisa jalan sebelum database siap.
package catalog

import (
	"context"
	_ "embed"

	"encoding/json"
	"fmt"

	"github.com/tentang-kopi/backend/internal/model"
)

//go:embed data/menu.json
var menuJSON []byte

//go:embed data/site.json
var siteJSON []byte

// Repository adalah sumber data menu dan site.
type Repository interface {
	Menu(ctx context.Context) ([]model.MenuCategory, error)
	Site(ctx context.Context) (model.Site, error)
	FindItems(ctx context.Context, ids []string) ([]model.MenuItem, error)
}

// SeedMenu mengembalikan data menu awal dari JSON yang di-embed.
//
// Fungsi ini dipakai seeder PostgreSQL dan repository in-memory, supaya tidak
// ada dua salinan data yang bisa berbeda.
func SeedMenu() ([]model.MenuCategory, error) {
	var menu []model.MenuCategory
	if err := json.Unmarshal(menuJSON, &menu); err != nil {
		return nil, fmt.Errorf("parse menu seed: %w", err)
	}
	for i := range menu {
		for j := range menu[i].Items {
			menu[i].Items[j].CategoryID = menu[i].ID
		}
	}
	return menu, nil
}

// SeedSite mengembalikan data bisnis awal dari JSON yang di-embed.
func SeedSite() (model.Site, error) {
	var site model.Site
	if err := json.Unmarshal(siteJSON, &site); err != nil {
		return model.Site{}, fmt.Errorf("parse site seed: %w", err)
	}
	return site, nil
}

// Memory adalah repository in-memory dengan cache yang dibangun sekali
// saat program start.
//
// Batasnya jelas: data mati setelah restart dan tidak bisa ditulis. Kalau
// butuh admin mengubah menu, ganti dengan implementasi database tanpa
// mengubah package ini.
type Memory struct {
	menu  []model.MenuCategory
	site  model.Site
	index map[string]model.MenuItem
}

// NewMemory memuat seed JSON dan membangun index berdasarkan id item.
func NewMemory() (*Memory, error) {
	menu, err := SeedMenu()
	if err != nil {
		return nil, err
	}
	site, err := SeedSite()
	if err != nil {
		return nil, err
	}
	m := &Memory{menu: menu, site: site, index: map[string]model.MenuItem{}}
	for _, c := range menu {
		for _, item := range c.Items {
			m.index[item.ID] = item
		}
	}
	return m, nil
}

// Menu mengembalikan seluruh kategori menu.
func (m *Memory) Menu(context.Context) ([]model.MenuCategory, error) {
	return m.menu, nil
}

// Site mengembalikan data bisnis.
func (m *Memory) Site(context.Context) (model.Site, error) {
	return m.site, nil
}

// FindItems mengembalikan item untuk id yang diminta.
//
// Id yang tidak ditemukan menghasilkan error agar handler bisa menolak
// pesanan, bukan diam-diam mengabaikannya.
func (m *Memory) FindItems(_ context.Context, ids []string) ([]model.MenuItem, error) {
	out := make([]model.MenuItem, 0, len(ids))
	for _, id := range ids {
		item, ok := m.index[id]
		if !ok {
			return nil, fmt.Errorf("menu id tidak ditemukan: %s", id)
		}
		out = append(out, item)
	}
	return out, nil
}
