package httpapi

import (
	"testing"

	"github.com/tentang-kopi/backend/internal/catalog"
)

// testHandler membuat Handler dengan katalog seed. Errornya fatal supaya test
// lain tidak berjalan dengan data kosong tanpa disadari.
func testHandler(t *testing.T) *Handler {
	t.Helper()
	repo, err := catalog.NewMemory()
	if err != nil {
		t.Fatalf("catalog: %v", err)
	}
	return &Handler{Catalog: repo}
}
