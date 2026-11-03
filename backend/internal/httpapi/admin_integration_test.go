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

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

func newAdminHarness(t *testing.T) (*httptest.Server, *http.Client) {
	t.Helper()
	pool := testsupport.New(t)
	hash, err := admin.HashPassword("rahasia-staf-123")
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	if _, err := pool.Exec(context.Background(),
		"INSERT INTO admin_users (email, password_hash) VALUES ('staf@uji.id', $1)", hash); err != nil {
		t.Fatalf("admin: %v", err)
	}

	h := &httpapi.Handler{
		Admin:          admin.New(pool),
		AllowedOrigins: []string{"http://ui.test"},
		Log:            slog.New(slog.NewTextHandler(io.Discard, nil)),
	}
	srv := httptest.NewServer(httpapi.NewRouter(h, config.Config{}, nil))
	t.Cleanup(srv.Close)

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("jar: %v", err)
	}
	return srv, &http.Client{Jar: jar}
}

func adminPost(t *testing.T, client *http.Client, url, csrf string, body any) (int, map[string]any) {
	t.Helper()
	payload, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(payload))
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
	out := map[string]any{}
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func TestAdminTanpaSesiDitolak(t *testing.T) {
	srv, client := newAdminHarness(t)
	res, err := client.Get(srv.URL + "/v1/admin/reservations")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("tanpa sesi harus 401, dapat %d", res.StatusCode)
	}
}

func TestAdminLoginDanCSRF(t *testing.T) {
	srv, client := newAdminHarness(t)

	status, body := adminPost(t, client, srv.URL+"/v1/admin/login", "", map[string]any{
		"email": "staf@uji.id", "password": "rahasia-staf-123",
	})
	if status != http.StatusOK {
		t.Fatalf("login: %d %v", status, body)
	}
	csrf, _ := body["csrfToken"].(string)
	if csrf == "" || body["email"] != "staf@uji.id" {
		t.Fatalf("sesi login tidak lengkap: %v", body)
	}

	// Daftar reservasi dengan cookie sesi.
	res, err := client.Get(srv.URL + "/v1/admin/reservations")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("daftar dengan sesi harus 200, dapat %d", res.StatusCode)
	}

	// Mutasi tanpa CSRF harus 403.
	status, _ = adminPost(t, client, srv.URL+"/v1/admin/reservations/11111111-2222-4333-8444-555555555555/cancel", "",
		map[string]any{"reason": "uji", "version": 1})
	if status != http.StatusForbidden {
		t.Fatalf("tanpa CSRF harus 403, dapat %d", status)
	}

	// Dengan CSRF, resource yang tidak ada menjadi 404.
	status, _ = adminPost(t, client, srv.URL+"/v1/admin/reservations/11111111-2222-4333-8444-555555555555/cancel", csrf,
		map[string]any{"reason": "uji", "version": 1})
	if status != http.StatusNotFound {
		t.Fatalf("dengan CSRF harus 404, dapat %d", status)
	}

	// Origin tepercaya diterima meski Host proxy berbeda.
	payload, _ := json.Marshal(map[string]any{"reason": "uji", "version": 1})
	req, _ := http.NewRequest(http.MethodPost,
		srv.URL+"/v1/admin/reservations/11111111-2222-4333-8444-555555555555/cancel",
		bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-CSRF-Token", csrf)
	req.Header.Set("Origin", "http://ui.test")
	res, err = client.Do(req)
	if err != nil {
		t.Fatalf("kirim: %v", err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusNotFound {
		t.Fatalf("origin tepercaya harus lolos ke datastore (404), dapat %d", res.StatusCode)
	}

	// Origin asing tetap ditolak.
	req, _ = http.NewRequest(http.MethodPost,
		srv.URL+"/v1/admin/reservations/11111111-2222-4333-8444-555555555555/cancel",
		bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-CSRF-Token", csrf)
	req.Header.Set("Origin", "http://evil.test")
	res, err = client.Do(req)
	if err != nil {
		t.Fatalf("kirim: %v", err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusForbidden {
		t.Fatalf("origin asing harus 403, dapat %d", res.StatusCode)
	}
}

func TestAdminLoginSalahDanRateLimit(t *testing.T) {
	srv, client := newAdminHarness(t)
	for i := 0; i < 5; i++ {
		status, _ := adminPost(t, client, srv.URL+"/v1/admin/login", "", map[string]any{
			"email": "staf@uji.id", "password": "salah-sekali",
		})
		if status != http.StatusUnauthorized {
			t.Fatalf("percobaan %d harus 401, dapat %d", i+1, status)
		}
	}
	status, _ := adminPost(t, client, srv.URL+"/v1/admin/login", "", map[string]any{
		"email": "staf@uji.id", "password": "rahasia-staf-123",
	})
	if status != http.StatusTooManyRequests {
		t.Fatalf("percobaan keenam harus 429, dapat %d", status)
	}
}

func TestAdminSessionDanLogout(t *testing.T) {
	srv, client := newAdminHarness(t)
	status, body := adminPost(t, client, srv.URL+"/v1/admin/login", "", map[string]any{
		"email": "staf@uji.id", "password": "rahasia-staf-123",
	})
	if status != http.StatusOK {
		t.Fatalf("login: %d", status)
	}
	loginCSRF := body["csrfToken"].(string)

	res, err := client.Get(srv.URL + "/v1/admin/session")
	if err != nil {
		t.Fatalf("session: %v", err)
	}
	var session map[string]any
	_ = json.NewDecoder(res.Body).Decode(&session)
	res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("session: %d", res.StatusCode)
	}
	freshCSRF, _ := session["csrfToken"].(string)
	if freshCSRF == "" || freshCSRF == loginCSRF {
		t.Fatal("csrf harus dirotasi pada GET session")
	}

	status, _ = adminPost(t, client, srv.URL+"/v1/admin/logout", freshCSRF, map[string]any{})
	if status != http.StatusNoContent {
		t.Fatalf("logout: %d", status)
	}
	res, err = client.Get(srv.URL + "/v1/admin/session")
	if err != nil {
		t.Fatalf("session setelah logout: %v", err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("setelah logout harus 401, dapat %d", res.StatusCode)
	}
}
