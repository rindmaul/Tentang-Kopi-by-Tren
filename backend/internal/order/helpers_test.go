package order

import (
	"context"
	"errors"

	"github.com/tentang-kopi/backend/internal/model"
)

// fakeCatalog adalah repository paling sederhana yang bisa dipakai test.
type fakeCatalog struct{ price int64 }

// FindItems mengembalikan harga yang sama untuk semua id.
func (f *fakeCatalog) FindItems(_ context.Context, ids []string) ([]model.MenuItem, error) {
	for _, id := range ids {
		if id == "tidak-ada" {
			return nil, errors.New("menu id tidak ditemukan: " + id)
		}
	}
	out := make([]model.MenuItem, 0, len(ids))
	for _, id := range ids {
		out = append(out, model.MenuItem{ID: id, Price: f.price})
	}
	return out, nil
}

func (f *fakeCatalog) Menu(context.Context) ([]model.MenuCategory, error) { return nil, nil }
func (f *fakeCatalog) Site(context.Context) (model.Site, error)           { return model.Site{}, nil }

// errorsAs adalah helper kecil supaya test tidak perlu mengimpor errors di
// setiap file.
func errorsAs(err error, target any) bool { return errors.As(err, target) }
