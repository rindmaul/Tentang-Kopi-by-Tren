package httpapi_test

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

// TestDatabaseMatiGagalCepat memastikan kegagalan dependency tidak menggantung:
// response harus 503 dalam waktu singkat, bukan 500 atau timeout.
func TestDatabaseMatiGagalCepat(t *testing.T) {
	pool := testsupport.New(t)
	h := &httpapi.Handler{
		Catalog: catalog.NewPostgres(pool),
		Log:     slog.New(slog.NewTextHandler(io.Discard, nil)),
	}
	srv := httptest.NewServer(httpapi.NewRouter(h, config.Config{}, nil))
	t.Cleanup(srv.Close)
	pool.Close()

	start := time.Now()
	res, err := http.Get(srv.URL + "/v1/menu")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	defer res.Body.Close()
	elapsed := time.Since(start)
	if res.StatusCode != http.StatusServiceUnavailable {
		t.Fatalf("database mati harus 503, dapat %d", res.StatusCode)
	}
	if elapsed > time.Second {
		t.Fatalf("kegagalan dependency harus cepat, butuh %s", elapsed)
	}
}
