package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRequestIDDibuatSaatTidakAdaHeader(t *testing.T) {
	var seen string
	h := withRequestID(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = RequestID(r.Context())
	}))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))

	if len(seen) != 16 {
		t.Fatalf("id harus 16 karakter hex, dapat %q", seen)
	}
	if rec.Header().Get("X-Request-Id") != seen {
		t.Fatalf("header tidak cocok dengan context: %q vs %q", rec.Header().Get("X-Request-Id"), seen)
	}
}

func TestRequestIDKlienDipakaiUlang(t *testing.T) {
	var seen string
	h := withRequestID(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = RequestID(r.Context())
	}))

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("X-Request-Id", "trace-abc.123")
	h.ServeHTTP(rec, req)
	if seen != "trace-abc.123" {
		t.Fatalf("id klien yang aman harus dipakai, dapat %q", seen)
	}
}

// TestRequestIDBerbahayaDiganti mencegah injeksi baris log lewat header.
func TestRequestIDBerbahayaDiganti(t *testing.T) {
	var seen string
	h := withRequestID(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = RequestID(r.Context())
	}))

	for _, bad := range []string{"id dengan spasi", "baris\nbaru", strings.Repeat("a", 65), "<script>"} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/", nil)
		req.Header.Set("X-Request-Id", bad)
		h.ServeHTTP(rec, req)
		if seen == bad {
			t.Fatalf("id %q tidak boleh dipakai apa adanya", bad)
		}
	}
}

// TestWriteErrorMemakaiEnvelope memastikan kontrak error tidak kembali ke
// bentuk lama { error: "kode", message: "..." }.
func TestWriteErrorMemakaiEnvelope(t *testing.T) {
	h := withRequestID(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeError(w, r, http.StatusConflict, "slot_unavailable", "slot sudah diambil")
	}))
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/v1/reservations", nil)
	req.Header.Set("X-Request-Id", "req-uji")
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("status: %d", rec.Code)
	}
	var body struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
		RequestID string `json:"requestId"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("unmarshal: %v (%s)", err, rec.Body.String())
	}
	if body.Error.Code != "slot_unavailable" {
		t.Fatalf("code: %q", body.Error.Code)
	}
	if body.RequestID != "req-uji" {
		t.Fatalf("requestId: %q", body.RequestID)
	}
}
