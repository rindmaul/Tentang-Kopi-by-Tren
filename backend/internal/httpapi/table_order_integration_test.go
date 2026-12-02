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

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/session"
	"github.com/tentang-kopi/backend/internal/staticqris"
	"github.com/tentang-kopi/backend/internal/tableorder"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

// Sabtu 28 November 2026 pukul 14.00 WIB, kedai buka.
var sabtuSiang = time.Date(2026, 11, 28, 14, 0, 0, 0, time.FixedZone("WIB", 7*3600))

// mejaQRIS adalah QRIS statis contoh untuk dev; tidak bisa dibayar sungguhan.
const mejaQRIS = "00020101021126390016ID.CO.CONTOH.DEV01159360000000000005204581253033605802ID5916TENTANG KOPI DEV6007JAKARTA6304CB49"

type mejaHarness struct {
	t      *testing.T
	url    string
	pool   *pgxpool.Pool
	orders *tableorder.Service
	token  string
}

func newMejaHarness(t *testing.T) *mejaHarness {
	t.Helper()
	pool := testsupport.New(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}
	hash, err := admin.HashPassword("rahasia-staf-123")
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	if _, err := pool.Exec(ctx, "INSERT INTO admin_users (email, password_hash) VALUES ('staf@uji.id', $1)", hash); err != nil {
		t.Fatalf("admin: %v", err)
	}
	clockFn := func() time.Time { return sabtuSiang }
	orders, err := tableorder.New(pool, clockFn)
	if err != nil {
		t.Fatalf("pesanan: %v", err)
	}
	static, err := staticqris.Parse(mejaQRIS)
	if err != nil {
		t.Fatalf("qris: %v", err)
	}
	orders.QRIS = &static
	tables, err := orders.CreateTables(ctx, "uji", 7, 7, "")
	if err != nil {
		t.Fatalf("meja: %v", err)
	}
	h := &httpapi.Handler{
		Catalog: catalog.NewPostgres(pool), Sessions: session.NewStore(pool),
		Payments:    &payment.Service{Pool: pool, Gateway: stubGateway{}, Clock: clockFn, GraceMinutes: 2},
		TableOrders: orders, Admin: admin.New(pool),
		Log: slog.New(slog.NewTextHandler(io.Discard, nil)),
	}
	srv := httptest.NewServer(httpapi.NewRouter(h, config.Config{}, nil))
	t.Cleanup(srv.Close)
	return &mejaHarness{t: t, url: srv.URL, pool: pool, orders: orders, token: tables[0].Token}
}

// klien adalah satu browser: cookie sendiri dan token CSRF terakhir.
type klien struct {
	h      *mejaHarness
	client *http.Client
	csrf   string
}

func (h *mejaHarness) klien() *klien {
	jar, err := cookiejar.New(nil)
	if err != nil {
		h.t.Fatalf("jar: %v", err)
	}
	return &klien{h: h, client: &http.Client{Jar: jar}}
}

func (h *mejaHarness) tamu() *klien {
	k := h.klien()
	status, body := k.kirim(http.MethodPost, "/v1/guest-session", map[string]any{}, nil)
	if status != http.StatusOK {
		h.t.Fatalf("sesi tamu: %d %v", status, body)
	}
	k.csrf, _ = body["csrfToken"].(string)
	return k
}

func (h *mejaHarness) staf() *klien {
	k := h.klien()
	status, body := k.kirim(http.MethodPost, "/v1/admin/login",
		map[string]any{"email": "staf@uji.id", "password": "rahasia-staf-123"}, nil)
	if status != http.StatusOK {
		h.t.Fatalf("login staf: %d %v", status, body)
	}
	k.csrf, _ = body["csrfToken"].(string)
	return k
}

func (k *klien) kirim(method, path string, body any, headers map[string]string) (int, map[string]any) {
	k.h.t.Helper()
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			k.h.t.Fatalf("marshal: %v", err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, k.h.url+path, reader)
	if err != nil {
		k.h.t.Fatalf("request: %v", err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if k.csrf != "" {
		req.Header.Set("X-CSRF-Token", k.csrf)
	}
	for key, value := range headers {
		if value == "" {
			req.Header.Del(key)
		} else {
			req.Header.Set(key, value)
		}
	}
	res, err := k.client.Do(req)
	if err != nil {
		k.h.t.Fatalf("do: %v", err)
	}
	defer res.Body.Close()
	out := map[string]any{}
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func kodeError(body map[string]any) string {
	envelope, _ := body["error"].(map[string]any)
	code, _ := envelope["code"].(string)
	return code
}

func (h *mejaHarness) pesanan(method string) map[string]any {
	return map[string]any{
		"tableToken": h.token, "customerName": "Rina", "paymentMethod": method,
		"expectedTotal": 55_000,
		"lines": []map[string]any{{
			"itemId": "kopi-dingin-cafe-latte", "quantity": 2,
			"addOns": []string{"tambahan-extra-shoot-espresso"}, "note": "es sedikit",
		}},
	}
}

const (
	idemA = "aaaaaaaa-0000-4000-8000-000000000001"
	idemB = "aaaaaaaa-0000-4000-8000-000000000002"
	idemC = "aaaaaaaa-0000-4000-8000-000000000003"
)

func TestInfoMejaPublik(t *testing.T) {
	h := newMejaHarness(t)
	k := h.klien()

	status, body := k.kirim(http.MethodGet, "/v1/tables/"+h.token, nil, nil)
	if status != http.StatusOK {
		t.Fatalf("info meja: %d %v", status, body)
	}
	table := body["table"].(map[string]any)
	if table["label"] != "Meja 07" || body["isOpen"] != true || body["orderingEnabled"] != true {
		t.Fatalf("info meja salah: %v", body)
	}
	if _, bocor := table["token"]; bocor {
		t.Fatal("token tidak boleh dikirim balik")
	}
	hours := body["hours"].(map[string]any)
	if hours["open"] != "08:00" || hours["close"] != "22:00" {
		t.Fatalf("jam buka: %v", hours)
	}
	if pay := body["payment"].(map[string]any); pay["qris"] != true || pay["cashier"] != true || pay["paymentMinutes"].(float64) != 30 {
		t.Fatalf("pembayaran: %v", pay)
	}
	if addOns := body["addOns"].(map[string]any); len(addOns["kopi-dingin-cafe-latte"].([]any)) != 3 {
		t.Fatalf("tambahan: %v", addOns["kopi-dingin-cafe-latte"])
	}
	for _, bad := range []string{"07", "tokenYangTidakDikenal123"} {
		if status, body := k.kirim(http.MethodGet, "/v1/tables/"+bad, nil, nil); status != http.StatusNotFound || kodeError(body) != "table_not_found" {
			t.Errorf("token %q: %d %v", bad, status, body)
		}
	}
}

func TestBuatPesananMejaLewatHTTP(t *testing.T) {
	h := newMejaHarness(t)

	// Tanpa sesi, tanpa CSRF, dan tanpa idempotency key semuanya ditolak.
	if status, _ := h.klien().kirim(http.MethodPost, "/v1/table-orders", h.pesanan("cashier"), map[string]string{"Idempotency-Key": idemA}); status != http.StatusUnauthorized {
		t.Fatalf("tanpa sesi: %d", status)
	}
	k := h.tamu()
	if status, body := k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("cashier"), map[string]string{"Idempotency-Key": idemA, "X-CSRF-Token": ""}); status != http.StatusForbidden {
		t.Fatalf("tanpa CSRF: %d %v", status, body)
	}
	if status, _ := k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("cashier"), nil); status != http.StatusBadRequest {
		t.Fatalf("tanpa idempotency key: %d", status)
	}
	// Klien tidak boleh menentukan harga, status, atau nomor meja sendiri.
	for _, field := range []string{"total", "status", "tableNumber"} {
		nakal := h.pesanan("cashier")
		nakal[field] = 1
		if status, body := k.kirim(http.MethodPost, "/v1/table-orders", nakal, map[string]string{"Idempotency-Key": idemA}); status != http.StatusBadRequest || kodeError(body) != "unknown_field" {
			t.Errorf("field liar %s: %d %v", field, status, body)
		}
	}
	harga := h.pesanan("cashier")
	harga["expectedTotal"] = 1000
	if status, body := k.kirim(http.MethodPost, "/v1/table-orders", harga, map[string]string{"Idempotency-Key": idemA}); status != http.StatusConflict || kodeError(body) != "price_changed" {
		t.Fatalf("harga basi: %d %v", status, body)
	}
	salah := h.pesanan("cashier")
	salah["customerName"] = " "
	status, body := k.kirim(http.MethodPost, "/v1/table-orders", salah, map[string]string{"Idempotency-Key": idemA})
	if status != http.StatusUnprocessableEntity || kodeError(body) != "validation_failed" {
		t.Fatalf("nama kosong: %d %v", status, body)
	}

	status, order := k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("cashier"), map[string]string{"Idempotency-Key": idemA})
	if status != http.StatusCreated {
		t.Fatalf("buat pesanan: %d %v", status, order)
	}
	if order["displayNo"] != "001" || order["status"] != "awaiting_cashier" || order["total"].(float64) != 55_000 || order["payment"] != nil {
		t.Fatalf("pesanan salah: %v", order)
	}
	// Retry dengan kunci yang sama mengembalikan pesanan yang sama.
	status, again := k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("cashier"), map[string]string{"Idempotency-Key": idemA})
	if status != http.StatusCreated || again["id"] != order["id"] {
		t.Fatalf("retry: %d %v", status, again["id"])
	}

	id := order["id"].(string)
	if status, got := k.kirim(http.MethodGet, "/v1/table-orders/"+id, nil, nil); status != http.StatusOK || got["id"] != id {
		t.Fatalf("baca pesanan: %d %v", status, got)
	}
	status, list := k.kirim(http.MethodGet, "/v1/table-orders?tableToken="+h.token, nil, nil)
	if status != http.StatusOK || len(list["orders"].([]any)) != 1 {
		t.Fatalf("daftar pesanan: %d %v", status, list)
	}

	// Sesi lain tidak bisa membaca atau membatalkan.
	lain := h.tamu()
	if status, _ := lain.kirim(http.MethodGet, "/v1/table-orders/"+id, nil, nil); status != http.StatusNotFound {
		t.Fatalf("sesi lain membaca: %d", status)
	}
	if status, _ := lain.kirim(http.MethodPost, "/v1/table-orders/"+id+"/cancel", map[string]any{}, nil); status != http.StatusNotFound {
		t.Fatalf("sesi lain membatalkan: %d", status)
	}
	if status, got := k.kirim(http.MethodPost, "/v1/table-orders/"+id+"/cancel", map[string]any{}, nil); status != http.StatusOK || got["status"] != "cancelled" {
		t.Fatalf("batal: %d %v", status, got)
	}
}

func TestPesananQRISLewatHTTP(t *testing.T) {
	h := newMejaHarness(t)
	k := h.tamu()
	status, order := k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("qris"), map[string]string{"Idempotency-Key": idemA})
	if status != http.StatusCreated || order["status"] != "awaiting_payment" {
		t.Fatalf("pesanan QRIS: %d %v", status, order)
	}
	pay := order["payment"].(map[string]any)
	if pay["state"] != "unpaid" || pay["qrContent"] != mejaQRIS || pay["merchantName"] != "TENTANG KOPI DEV" ||
		pay["expiresAt"] != sabtuSiang.Add(30*time.Minute).UTC().Format(time.RFC3339) {
		t.Fatalf("pembayaran: %v", pay)
	}
	if status, body := k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("qris"), map[string]string{"Idempotency-Key": idemB}); status != http.StatusConflict || kodeError(body) != "pending_payment_exists" {
		t.Fatalf("QRIS kedua: %d %v", status, body)
	}
	id := order["id"].(string)
	claim := "/v1/table-orders/" + id + "/payment-claim"
	if status, _ := h.tamu().kirim(http.MethodPost, claim, map[string]any{}, nil); status != http.StatusNotFound {
		t.Fatalf("klaim sesi lain: %d", status)
	}
	if status, _ := k.kirim(http.MethodPost, claim, map[string]any{}, map[string]string{"X-CSRF-Token": ""}); status != http.StatusForbidden {
		t.Fatalf("klaim tanpa CSRF: %d", status)
	}
	status, claimed := k.kirim(http.MethodPost, claim, map[string]any{}, nil)
	if status != http.StatusOK || claimed["status"] != "payment_review" {
		t.Fatalf("klaim: %d %v", status, claimed)
	}
	if pay := claimed["payment"].(map[string]any); pay["state"] != "claimed" || pay["claimedAt"] == nil || pay["qrContent"] != nil {
		t.Fatalf("pembayaran setelah klaim: %v", pay)
	}

	// Hanya staf yang bisa menandai uangnya belum masuk.
	missing := "/v1/admin/table-orders/" + id + "/payment-missing"
	if status, _ := k.kirim(http.MethodPost, missing, map[string]any{"version": 2}, nil); status != http.StatusUnauthorized {
		t.Fatalf("tamu menandai belum masuk: %d", status)
	}
	staf := h.staf()
	status, got := staf.kirim(http.MethodPost, missing, map[string]any{"version": 2}, nil)
	if status != http.StatusOK || got["status"] != "awaiting_payment" {
		t.Fatalf("belum masuk: %d %v", status, got)
	}
	if pay := got["payment"].(map[string]any); pay["state"] != "missing" || pay["qrContent"] != mejaQRIS || pay["expiresAt"] != nil {
		t.Fatalf("pembayaran setelah belum masuk: %v", pay)
	}
	if status, body := k.kirim(http.MethodPost, "/v1/table-orders/"+id+"/cancel", map[string]any{}, nil); status != http.StatusConflict || kodeError(body) != "invalid_state" {
		t.Fatalf("pelanggan membatalkan setelah klaim: %d %v", status, body)
	}
	if status, again := k.kirim(http.MethodPost, claim, map[string]any{}, nil); status != http.StatusOK || again["status"] != "payment_review" {
		t.Fatalf("klaim ulang: %d %v", status, again)
	}
	status, paid := staf.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/confirm-payment", map[string]any{"version": 4}, nil)
	if status != http.StatusOK || paid["status"] != "queued" || paid["paidBy"] != "staf@uji.id" {
		t.Fatalf("terima QRIS: %d %v", status, paid)
	}
	if pay := paid["payment"].(map[string]any); pay["state"] != "paid" || pay["paidAt"] == nil {
		t.Fatalf("pembayaran setelah diterima: %v", pay)
	}
}

func TestStafMengelolaPesananLewatHTTP(t *testing.T) {
	h := newMejaHarness(t)
	k := h.tamu()
	_, order := k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("cashier"), map[string]string{"Idempotency-Key": idemC})
	id := order["id"].(string)

	// Tamu dan pengunjung tanpa sesi staf tidak bisa membuka layar kasir.
	for _, path := range []string{"/v1/admin/table-orders", "/v1/admin/table-orders/" + id, "/v1/admin/tables"} {
		if status, _ := k.kirim(http.MethodGet, path, nil, nil); status != http.StatusUnauthorized {
			t.Errorf("%s oleh tamu: %d", path, status)
		}
	}
	if status, _ := k.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/confirm-payment", map[string]any{"version": 1}, nil); status != http.StatusUnauthorized {
		t.Fatalf("tamu menandai lunas: %d", status)
	}

	staf := h.staf()
	status, board := staf.kirim(http.MethodGet, "/v1/admin/table-orders", nil, nil)
	if status != http.StatusOK || len(board["orders"].([]any)) != 1 {
		t.Fatalf("layar kasir: %d %v", status, board)
	}
	if status, _ := staf.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/confirm-payment", map[string]any{"version": 1}, map[string]string{"X-CSRF-Token": ""}); status != http.StatusForbidden {
		t.Fatalf("staf tanpa CSRF: %d", status)
	}
	if status, _ := staf.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/confirm-payment", map[string]any{"version": 1}, map[string]string{"Origin": "https://jahat.example"}); status != http.StatusForbidden {
		t.Fatalf("origin asing: %d", status)
	}
	status, got := staf.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/confirm-payment", map[string]any{"version": 1}, nil)
	if status != http.StatusOK || got["status"] != "queued" || got["paidBy"] != "staf@uji.id" {
		t.Fatalf("terima bayar: %d %v", status, got)
	}
	if status, body := staf.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/status", map[string]any{"status": "preparing", "version": 1}, nil); status != http.StatusConflict || kodeError(body) != "stale_version" {
		t.Fatalf("versi basi: %d %v", status, body)
	}
	if status, body := staf.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/status", map[string]any{"status": "completed", "version": 2}, nil); status != http.StatusConflict || kodeError(body) != "invalid_state" {
		t.Fatalf("melompat status: %d %v", status, body)
	}
	for i, to := range []string{"preparing", "delivering", "completed"} {
		status, got = staf.kirim(http.MethodPost, "/v1/admin/table-orders/"+id+"/status", map[string]any{"status": to, "version": 2 + i}, nil)
		if status != http.StatusOK || got["status"] != to {
			t.Fatalf("ke %s: %d %v", to, status, got)
		}
	}
	// Pelanggan melihat status akhirnya.
	if _, seen := k.kirim(http.MethodGet, "/v1/table-orders/"+id, nil, nil); seen["status"] != "completed" {
		t.Fatalf("status pelanggan: %v", seen["status"])
	}
	if status, history := staf.kirim(http.MethodGet, "/v1/admin/table-orders?scope=history", nil, nil); status != http.StatusOK || len(history["orders"].([]any)) != 1 {
		t.Fatalf("riwayat: %d %v", status, history)
	}
	if status, _ := staf.kirim(http.MethodGet, "/v1/admin/table-orders?scope=semua", nil, nil); status != http.StatusUnprocessableEntity {
		t.Fatalf("scope asing: %d", status)
	}
}

func TestStafMengelolaMejaLewatHTTP(t *testing.T) {
	h := newMejaHarness(t)
	staf := h.staf()

	status, body := staf.kirim(http.MethodPost, "/v1/admin/tables", map[string]any{"from": 8, "to": 10, "area": "Outdoor"}, nil)
	if status != http.StatusCreated || len(body["tables"].([]any)) != 4 {
		t.Fatalf("buat meja: %d %v", status, body)
	}
	if status, body := staf.kirim(http.MethodPost, "/v1/admin/tables", map[string]any{"from": 8, "to": 8}, nil); status != http.StatusConflict || kodeError(body) != "table_number_taken" {
		t.Fatalf("nomor terpakai: %d %v", status, body)
	}
	_, list := staf.kirim(http.MethodGet, "/v1/admin/tables", nil, nil)
	meja := list["tables"].([]any)[0].(map[string]any)
	if meja["token"] != h.token || meja["label"] != "Meja 07" {
		t.Fatalf("meja: %v", meja)
	}
	id := meja["id"].(string)

	status, rotated := staf.kirim(http.MethodPost, "/v1/admin/tables/"+id+"/rotate-token", nil, nil)
	if status != http.StatusOK || rotated["token"] == h.token {
		t.Fatalf("ganti token: %d %v", status, rotated)
	}
	if status, _ := h.klien().kirim(http.MethodGet, "/v1/tables/"+h.token, nil, nil); status != http.StatusNotFound {
		t.Fatalf("QR lama masih hidup: %d", status)
	}
	status, off := staf.kirim(http.MethodPatch, "/v1/admin/tables/"+id, map[string]any{"active": false, "area": "Teras"}, nil)
	if status != http.StatusOK || off["active"] != false || off["area"] != "Teras" {
		t.Fatalf("ubah meja: %d %v", status, off)
	}
	if status, _ := h.klien().kirim(http.MethodGet, "/v1/tables/"+rotated["token"].(string), nil, nil); status != http.StatusNotFound {
		t.Fatalf("meja nonaktif masih hidup: %d", status)
	}
}
