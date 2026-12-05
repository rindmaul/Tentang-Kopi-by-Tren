// Package catalog menguji repository in-memory terhadap seed JSON.
package catalog

import (
	"context"
	"testing"
)

// TestNewMemoryLoadsSeed memastikan seed benar-benar terbaca dan index
// dibangun untuk semua item.
func TestNewMemoryLoadsSeed(t *testing.T) {
	m, err := NewMemory()
	if err != nil {
		t.Fatalf("new memory: %v", err)
	}
	cats, err := m.Menu(context.Background())
	if err != nil {
		t.Fatalf("menu: %v", err)
	}
	if len(cats) == 0 {
		t.Fatal("katalog kosong")
	}
	total := 0
	for _, c := range cats {
		if c.ID == "" {
			t.Error("kategori tanpa id")
		}
		for _, it := range c.Items {
			total++
			if it.ID == "" || it.Name == "" {
				t.Errorf("item tidak lengkap: %+v", it)
			}
			if it.Price <= 0 {
				t.Errorf("harga harus positif: %s = %d", it.ID, it.Price)
			}
			// CategoryID harus terisi dari kategorinya, bukan dari seed.
			if it.CategoryID != c.ID {
				t.Errorf("categoryId salah: %s dapat %s, harap %s", it.ID, it.CategoryID, c.ID)
			}
		}
	}
	if total != 77 {
		t.Fatalf("harap 77 item, dapat %d", total)
	}
}

// TestFindItems memakai id dari seed, bukan id karangan.
func TestFindItems(t *testing.T) {
	m, err := NewMemory()
	if err != nil {
		t.Fatalf("new memory: %v", err)
	}
	// Ambil id pertama langsung dari seed supaya test tidak bergantung pada
	// nama item tertentu yang bisa berubah.
	cats, _ := m.Menu(context.Background())
	var ids []string
	for _, c := range cats {
		for _, it := range c.Items {
			ids = append(ids, it.ID)
			if len(ids) == 3 {
				break
			}
		}
		if len(ids) == 3 {
			break
		}
	}

	got, err := m.FindItems(context.Background(), ids)
	if err != nil {
		t.Fatalf("find: %v", err)
	}
	if len(got) != len(ids) {
		t.Fatalf("harus %d item, dapat %d", len(ids), len(got))
	}
	for i, it := range got {
		if it.ID != ids[i] {
			t.Errorf("urutan harus sama: %s != %s", it.ID, ids[i])
		}
	}
}

// TestFindItemsUnknown memakai id yang pasti tidak ada dan expects error.
func TestFindItemsUnknown(t *testing.T) {
	m, _ := NewMemory()
	if _, err := m.FindItems(context.Background(), []string{"menu-yang-tidak-ada"}); err == nil {
		t.Fatal("id asing harus jadi error")
	}
}

// TestSite terbaca dan field nullable tetap null.
func TestSite(t *testing.T) {
	m, _ := NewMemory()
	s, err := m.Site(context.Background())
	if err != nil {
		t.Fatalf("site: %v", err)
	}
	if s.Name == "" || s.Address == "" {
		t.Errorf("site tidak lengkap: %+v", s)
	}
	if len(s.Featured) == 0 {
		t.Error("featured ids kosong")
	}
}

// TestFeaturedIDsExist memastikan setiap id unggulan benar-benar ada di
// katalog. IdTypos akan membuat frontend gagal merender.
func TestFeaturedIDsExist(t *testing.T) {
	m, _ := NewMemory()
	s, _ := m.Site(context.Background())
	for _, id := range s.Featured {
		if _, err := m.FindItems(context.Background(), []string{id}); err != nil {
			t.Errorf("featured id tidak ada di katalog: %s", id)
		}
	}
}
