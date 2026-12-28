package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/tentang-kopi/backend/internal/model"
)

func TestMenuReturnsAllItems(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/v1/menu", nil)
	rec := httptest.NewRecorder()
	testHandler(t).Menu(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("harus 200, dapat %d", rec.Code)
	}
	var body struct {
		Count      int                  `json:"count"`
		Categories []model.MenuCategory `json:"categories"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Count != 77 {
		t.Fatalf("harus 77 item, dapat %d", body.Count)
	}
	if len(body.Categories) != 6 {
		t.Fatalf("harus 6 kategori, dapat %d", len(body.Categories))
	}
}

func TestMenuFilterCategory(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/v1/menu?category=makanan", nil)
	rec := httptest.NewRecorder()
	testHandler(t).Menu(rec, req)
	var body struct {
		Count      int                  `json:"count"`
		Categories []model.MenuCategory `json:"categories"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Count != 11 || len(body.Categories) != 1 {
		t.Fatalf("filter makanan harus 11 item pada 1 kategori, dapat %d/%d", body.Count, len(body.Categories))
	}
}

func TestMenuSearchQuery(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/v1/menu?q=latte", nil)
	rec := httptest.NewRecorder()
	testHandler(t).Menu(rec, req)
	var body struct {
		Count int `json:"count"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Count == 0 || body.Count >= 77 {
		t.Fatalf("pencarian latte harus menyaring sebagian, dapat %d", body.Count)
	}
}

func TestSiteWhatsAppConfirmedAndMapsNull(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/v1/site", nil)
	rec := httptest.NewRecorder()
	testHandler(t).Site(rec, req)
	var site model.Site
	if err := json.Unmarshal(rec.Body.Bytes(), &site); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if site.WhatsApp == nil || *site.WhatsApp != "https://wa.me/6281927359515" {
		t.Fatalf("whatsapp harus berisi nomor resmi yang dikonfirmasi, dapat %v", site.WhatsApp)
	}
	if site.Maps != nil {
		t.Fatal("maps harus null sampai dikonfirmasi")
	}
	if len(site.Featured) != 3 || len(site.Hours) != 4 {
		t.Fatalf("data site tidak lengkap: %+v", site)
	}
}
