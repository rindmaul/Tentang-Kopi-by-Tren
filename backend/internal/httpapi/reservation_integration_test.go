package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/session"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

// waktuUji adalah "sekarang" yang dipakai service supaya tanggal reservasi
// tidak bergantung pada jam mesin test.
var waktuUji = time.Date(2026, 11, 3, 16, 30, 0, 0, time.FixedZone("WIB", 7*3600))

func newHarness(t *testing.T) (*httptest.Server, *http.Client, *pgxpool.Pool) {
	t.Helper()
	pool := testsupport.New(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}

	svc, err := reservation.New(reservation.NewPostgresStore(pool), func() time.Time { return waktuUji })
	if err != nil {
		t.Fatalf("service: %v", err)
	}
	svc.PaymentMinutes = 15
	svc.GraceMinutes = 2

	h := &httpapi.Handler{
		Catalog:      catalog.NewPostgres(pool),
		Reservations: svc,
		Sessions:     session.NewStore(pool),
		Log:          slog.New(slog.NewTextHandler(io.Discard, nil)),
	}
	srv := httptest.NewServer(httpapi.NewRouter(h, config.Config{}, nil))
	t.Cleanup(srv.Close)

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookie jar: %v", err)
	}
	return srv, &http.Client{Jar: jar}, pool
}

func postJSON(t *testing.T, client *http.Client, url, csrf string, body any) (int, map[string]any) {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if csrf != "" {
		req.Header.Set("X-CSRF-Token", csrf)
	}
	res, err := client.Do(req)
	if err != nil {
		t.Fatalf("do: %v", err)
	}
	defer res.Body.Close()
	var out map[string]any
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatalf("decode (status %d): %v", res.StatusCode, err)
	}
	return res.StatusCode, out
}

func getJSON(t *testing.T, client *http.Client, url string) (int, map[string]any) {
	t.Helper()
	res, err := client.Get(url)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	defer res.Body.Close()
	var out map[string]any
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatalf("decode (status %d): %v", res.StatusCode, err)
	}
	return res.StatusCode, out
}

// TestAlurQuoteLengkap menjalankan alur fase 3: sesi tamu, konfigurasi,
// quote otoritatif, dan pembacaan katalog dari PostgreSQL.
func TestAlurQuoteLengkap(t *testing.T) {
	srv, client, pool := newHarness(t)

	// 1. Sesi tamu.
	status, sessionBody := postJSON(t, client, srv.URL+"/v1/guest-session", "", map[string]any{})
	if status != http.StatusOK {
		t.Fatalf("guest-session: %d %v", status, sessionBody)
	}
	csrf, _ := sessionBody["csrfToken"].(string)
	if csrf == "" {
		t.Fatal("csrfToken wajib ada")
	}

	// 2. Konfigurasi reservasi.
	status, cfgBody := getJSON(t, client, srv.URL+"/v1/reservation-config")
	if status != http.StatusOK {
		t.Fatalf("config: %d", status)
	}
	if cfgBody["timezone"] != "Asia/Jakarta" {
		t.Errorf("timezone: %v", cfgBody["timezone"])
	}
	pkg := cfgBody["package"].(map[string]any)
	if pkg["price"].(float64) != 500000 {
		t.Errorf("harga paket: %v", pkg["price"])
	}
	if len(cfgBody["openingHours"].([]any)) != 7 {
		t.Errorf("harus ada 7 hari jam buka, dapat %d", len(cfgBody["openingHours"].([]any)))
	}
	if len(cfgBody["drinkGroups"].([]any)) == 0 || len(cfgBody["extraGroups"].([]any)) == 0 {
		t.Error("grup minuman dan tambahan wajib ada")
	}

	// 3. Katalog dari PostgreSQL.
	status, menuBody := getJSON(t, client, srv.URL+"/v1/menu")
	if status != http.StatusOK {
		t.Fatalf("menu: %d", status)
	}
	if menuBody["count"].(float64) != 77 {
		t.Errorf("jumlah menu: %v, mau 77", menuBody["count"])
	}
	categories := menuBody["categories"].([]any)
	if len(categories) != 6 {
		t.Errorf("kategori: %d, mau 6", len(categories))
	}
	first := categories[0].(map[string]any)["items"].([]any)[0].(map[string]any)
	if first["description"] == nil || first["photo"] == nil {
		t.Errorf("item harus membawa deskripsi dan foto: %v", first)
	}

	// 4. Quote valid.
	body := map[string]any{
		"date":           "2026-11-10",
		"startHour":      10,
		"roomPreference": "indoor",
		"guestCount":     8,
		"tableLayout":    "Boardroom",
		"purpose":        "Rapat / meeting",
		"customer": map[string]any{
			"name": "Rani Putri", "email": "rani@example.com", "phone": "0812-3456-7890",
		},
		"platterQuantity": 2,
		"drinks": []map[string]any{
			{"itemId": "kopi-dingin-americano", "quantity": 3},
			{"itemId": "kopi-dingin-cafe-latte", "quantity": 2},
		},
		"extras": []map[string]any{
			{"itemId": "camilan-french-fries", "quantity": 1},
		},
	}
	status, quoteBody := postJSON(t, client, srv.URL+"/v1/reservation-quotes", csrf, body)
	if status != http.StatusOK {
		t.Fatalf("quote: %d %v", status, quoteBody)
	}
	if quoteBody["quoteId"] == "" || quoteBody["quoteId"] == nil {
		t.Fatal("quoteId wajib ada")
	}
	total := quoteBody["total"].(float64)
	if total < 500000 {
		t.Fatalf("total tidak boleh di bawah harga paket: %v", total)
	}
	if quoteBody["configurationRevision"].(float64) < 1 {
		t.Errorf("revisi konfigurasi: %v", quoteBody["configurationRevision"])
	}
	if quoteBody["currency"] != "IDR" {
		t.Errorf("currency: %v", quoteBody["currency"])
	}

	// Quote harus benar-benar tersimpan di PostgreSQL, bukan hanya di respons.
	var storedTotal int64
	var storedItems int
	if err := pool.QueryRow(context.Background(),
		"SELECT total, jsonb_array_length(pricing->'lines') FROM reservation_quotes LIMIT 1").
		Scan(&storedTotal, &storedItems); err != nil {
		t.Fatalf("baca quote tersimpan: %v", err)
	}
	if storedTotal != int64(total) {
		t.Errorf("total tersimpan %d, respons %v", storedTotal, total)
	}
	if storedItems != len(quoteBody["items"].([]any)) {
		t.Errorf("baris tersimpan %d, respons %d", storedItems, len(quoteBody["items"].([]any)))
	}

	// 5. Tanpa CSRF harus 403.
	status, errBody := postJSON(t, client, srv.URL+"/v1/reservation-quotes", "", body)
	if status != http.StatusForbidden {
		t.Fatalf("tanpa CSRF harus 403, dapat %d %v", status, errBody)
	}

	// 6. Pilihan salah harus 422 dengan fields.
	bad := map[string]any{}
	for k, v := range body {
		bad[k] = v
	}
	bad["drinks"] = []map[string]any{{"itemId": "kopi-dingin-americano", "quantity": 4}}
	status, errBody = postJSON(t, client, srv.URL+"/v1/reservation-quotes", csrf, bad)
	if status != http.StatusUnprocessableEntity {
		t.Fatalf("4 minuman harus 422, dapat %d %v", status, errBody)
	}
	if fields, ok := errBody["error"].(map[string]any)["fields"].([]any); !ok || len(fields) == 0 {
		t.Fatalf("error harus membawa fields: %v", errBody)
	}

	// 7. Field liar (harga dari klien) harus 400.
	liar := map[string]any{}
	for k, v := range body {
		liar[k] = v
	}
	liar["total"] = 1000
	status, errBody = postJSON(t, client, srv.URL+"/v1/reservation-quotes", csrf, liar)
	if status != http.StatusBadRequest {
		t.Fatalf("field liar harus 400, dapat %d %v", status, errBody)
	}
	if code := errBody["error"].(map[string]any)["code"]; code != "unknown_field" {
		t.Errorf("kode error: %v", code)
	}
}

// TestQuoteTanpaSesiDitolak memastikan quote tidak bisa dibuat tanpa sesi.
func TestQuoteTanpaSesiDitolak(t *testing.T) {
	srv, client, _ := newHarness(t)
	status, body := postJSON(t, client, srv.URL+"/v1/reservation-quotes", "apa-saja", map[string]any{})
	if status != http.StatusUnauthorized {
		t.Fatalf("tanpa sesi harus 401, dapat %d %v", status, body)
	}
}

func jsonMarshal(v any) ([]byte, error) { return json.Marshal(v) }

func decodeJSON(res *http.Response, dst any) error {
	defer res.Body.Close()
	return json.NewDecoder(res.Body).Decode(dst)
}
