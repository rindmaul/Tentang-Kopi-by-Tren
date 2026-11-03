package httpapi_test

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

func TestMetricsMenyajikanAgregat(t *testing.T) {
	pool := testsupport.New(t)
	h := &httpapi.Handler{
		Pool:      pool,
		StartedAt: time.Now().Add(-time.Minute),
		Log:       slog.New(slog.NewTextHandler(io.Discard, nil)),
	}
	srv := httptest.NewServer(httpapi.NewRouter(h, config.Config{}, nil))
	t.Cleanup(srv.Close)

	res, err := http.Get(srv.URL + "/metrics")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("metrics harus 200, dapat %d", res.StatusCode)
	}
	if ct := res.Header.Get("Content-Type"); !strings.Contains(ct, "text/plain") {
		t.Fatalf("content-type: %s", ct)
	}
	raw, _ := io.ReadAll(res.Body)
	body := string(raw)
	for _, want := range []string{"kopi_up 1", "kopi_db_pool_connections", "kopi_jobs", "kopi_worker_heartbeat_age_seconds", "kopi_payment_reviews"} {
		if !strings.Contains(body, want) {
			t.Errorf("metrik tidak memuat %q", want)
		}
	}
}

func TestMetricsTanpaPoolTidakBocor(t *testing.T) {
	h := &httpapi.Handler{Log: slog.New(slog.NewTextHandler(io.Discard, nil))}
	srv := httptest.NewServer(httpapi.NewRouter(h, config.Config{}, nil))
	t.Cleanup(srv.Close)
	res, err := http.Get(srv.URL + "/metrics")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusNotFound {
		t.Fatalf("tanpa pool harus 404, dapat %d", res.StatusCode)
	}
}
