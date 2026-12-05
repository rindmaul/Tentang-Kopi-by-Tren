package catalog

import (
	"strings"

	"github.com/tentang-kopi/backend/internal/model"
)

// Search menyaring menu berdasarkan kategori dan teks bebas.
// Query kosong berarti semua kategori.
func Search(items []model.MenuCategory, category, query string) []model.MenuCategory {
	q := strings.ToLower(strings.TrimSpace(query))
	out := make([]model.MenuCategory, 0, len(items))
	for _, c := range items {
		if category != "" && category != "semua" && c.ID != category {
			continue
		}
		filtered := make([]model.MenuItem, 0, len(c.Items))
		for _, item := range c.Items {
			if q == "" || itemMatches(item, q) {
				filtered = append(filtered, item)
			}
		}
		if len(filtered) == 0 {
			continue
		}
		c.Items = filtered
		out = append(out, c)
	}
	return out
}

func itemMatches(item model.MenuItem, q string) bool {
	hay := item.Name + " " + item.ID + " " + strings.Join(item.Tags, " ")
	return strings.Contains(strings.ToLower(hay), q)
}
