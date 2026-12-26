package httpapi_test

import (
	"net/http"
	"testing"
)

func TestPesananQRISDokuLewatHTTP(t *testing.T) {
	h := newMejaHarness(t)
	h.orders.QRISEnabled = true
	h.orders.QRIS = nil // DOKU Checkout menggantikan QRIS statis untuk pesanan baru.

	k := h.tamu()
	status, body := k.kirim(http.MethodGet, "/v1/tables/"+h.token, nil, nil)
	if status != http.StatusOK {
		t.Fatalf("info meja: %d %v", status, body)
	}
	if pay := body["payment"].(map[string]any); pay["qris"] != true || pay["cashier"] != true {
		t.Fatalf("pembayaran meja: %v", pay)
	}

	status, body = k.kirim(http.MethodPost, "/v1/table-orders", h.pesanan("qris"),
		map[string]string{"Idempotency-Key": "aaaaaaaa-0000-4000-8000-000000000099"})
	if status != http.StatusCreated {
		t.Fatalf("buat pesanan QRIS DOKU: %d %v", status, body)
	}
	orderID, _ := body["id"].(string)
	if orderID == "" {
		t.Fatalf("id pesanan kosong: %v", body)
	}
	pay, _ := body["payment"].(map[string]any)
	if pay == nil || pay["provider"] != "doku" || pay["state"] != "preparing" {
		t.Fatalf("payment DOKU awal salah: %v", pay)
	}
	if _, ada := pay["qrContent"]; ada {
		t.Fatalf("QRIS statis tidak boleh dikirim untuk pesanan DOKU: %v", pay)
	}
	if pay["expiresAt"] == nil {
		t.Fatalf("batas bayar tidak dikirim: %v", pay)
	}

	// QRIS DOKU tidak boleh memakai endpoint klaim manual.
	status, body = k.kirim(http.MethodPost, "/v1/table-orders/"+orderID+"/payment-claim", nil, nil)
	if status != http.StatusConflict || kodeError(body) != "invalid_state" {
		t.Fatalf("klaim manual DOKU: %d %v", status, body)
	}

	// Tombol "Periksa status pembayaran" mengantrekan rekonsiliasi.
	status, body = k.kirim(http.MethodPost, "/v1/table-orders/"+orderID+"/payment-refresh", nil, nil)
	if status != http.StatusAccepted || body["status"] != "queued" {
		t.Fatalf("refresh pembayaran: %d %v", status, body)
	}
	var attemptID string
	if err := h.pool.QueryRow(t.Context(), `
		SELECT id::text FROM payment_attempts WHERE table_order_id = $1::uuid`, orderID).Scan(&attemptID); err != nil {
		t.Fatalf("attempt DOKU: %v", err)
	}
	var jobs int
	if err := h.pool.QueryRow(t.Context(), `
		SELECT count(*) FROM jobs WHERE kind = 'payment_reconcile' AND entity_id = $1::uuid`, attemptID).Scan(&jobs); err != nil {
		t.Fatalf("hitung job rekonsiliasi: %v", err)
	}
	if jobs != 1 {
		t.Fatalf("job rekonsiliasi = %d, mau 1", jobs)
	}

	// Sesi tamu lain tidak boleh memicu rekonsiliasi pesanan ini.
	other := h.tamu()
	status, body = other.kirim(http.MethodPost, "/v1/table-orders/"+orderID+"/payment-refresh", nil, nil)
	if status != http.StatusNotFound || kodeError(body) != "not_found" {
		t.Fatalf("refresh lintas sesi: %d %v", status, body)
	}

	// Tanpa CSRF tetap ditolak.
	status, body = k.kirim(http.MethodPost, "/v1/table-orders/"+orderID+"/payment-refresh", nil,
		map[string]string{"X-CSRF-Token": ""})
	if status != http.StatusForbidden || kodeError(body) != "csrf_failed" {
		t.Fatalf("refresh tanpa CSRF: %d %v", status, body)
	}
}
