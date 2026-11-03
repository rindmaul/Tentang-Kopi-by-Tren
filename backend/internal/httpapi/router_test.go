package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/tentang-kopi/backend/internal/config"
)

func TestRouterRegistersRoutes(t *testing.T) {
	router := NewRouter(testHandler(t), config.Config{}, nil)
	for _, path := range []string{"/healthz", "/v1/menu", "/v1/site"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code == http.StatusNotFound {
			t.Errorf("route %s tidak terdaftar", path)
		}
	}
}
