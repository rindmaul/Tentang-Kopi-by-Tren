package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestDeadlineMenolakHandlerLambat(t *testing.T) {
	slow := withRequestDeadline(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-r.Context().Done()
	}))
	rec := httptest.NewRecorder()
	start := time.Now()
	slow.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/lambat", nil))
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("deadline terlalu lama: %s", elapsed)
	}
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("harus 503, dapat %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "request_timeout") {
		t.Fatalf("kode error: %s", rec.Body.String())
	}
}

func TestDeadlineTidakMenggangguHandlerCepat(t *testing.T) {
	fast := withRequestDeadline(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	}))
	rec := httptest.NewRecorder()
	fast.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/cepat", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != "ok" {
		t.Fatalf("respons: %d %q", rec.Code, rec.Body.String())
	}
}
