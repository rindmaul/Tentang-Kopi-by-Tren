package httpapi_test

import (
	"bytes"
	"net/http"
	"testing"
)

// TestBuatDanBacaReservasi menguji jalur HTTP fase 4: quote -> reservasi (202)
// -> baca ulang -> daftar -> ketersediaan ikut berubah.
func TestBuatDanBacaReservasi(t *testing.T) {
	srv, client, _ := newHarness(t)

	_, session := postJSON(t, client, srv.URL+"/v1/guest-session", "", map[string]any{})
	csrf := session["csrfToken"].(string)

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
		"platterQuantity": 1,
		"drinks": []map[string]any{
			{"itemId": "kopi-dingin-americano", "quantity": 5},
		},
		"extras": []map[string]any{},
	}
	status, quote := postJSON(t, client, srv.URL+"/v1/reservation-quotes", csrf, body)
	if status != http.StatusOK {
		t.Fatalf("quote: %d %v", status, quote)
	}

	raw, _ := jsonMarshal(map[string]any{"quoteId": quote["quoteId"]})
	req, _ := http.NewRequest(http.MethodPost, srv.URL+"/v1/reservations", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-CSRF-Token", csrf)
	req.Header.Set("Idempotency-Key", "aaaaaaaa-0000-4000-8000-000000000001")
	res, err := client.Do(req)
	if err != nil {
		t.Fatalf("kirim: %v", err)
	}
	var created map[string]any
	if err := decodeJSON(res, &created); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if res.StatusCode != http.StatusAccepted {
		t.Fatalf("harus 202, dapat %d %v", res.StatusCode, created)
	}
	if created["status"] != "awaiting_payment" {
		t.Errorf("status reservasi: %v", created["status"])
	}
	code, _ := created["code"].(string)
	if len(code) < 8 {
		t.Errorf("kode reservasi tidak masuk akal: %q", code)
	}
	payment := created["payment"].(map[string]any)
	if payment["status"] != "queued" {
		t.Errorf("status pembayaran: %v", payment["status"])
	}
	id := created["id"].(string)

	// Baca ulang.
	status, got := getJSON(t, client, srv.URL+"/v1/reservations/"+id)
	if status != http.StatusOK {
		t.Fatalf("baca: %d %v", status, got)
	}
	if got["code"] != code {
		t.Errorf("kode berubah: %v vs %v", got["code"], code)
	}

	// Daftar.
	status, list := getJSON(t, client, srv.URL+"/v1/reservations")
	if status != http.StatusOK {
		t.Fatalf("daftar: %d", status)
	}
	if len(list["reservations"].([]any)) != 1 {
		t.Errorf("daftar harus berisi 1, dapat %d", len(list["reservations"].([]any)))
	}

	// Ketersediaan: slot 10:00 harus tertutup.
	status, avail := getJSON(t, client, srv.URL+"/v1/availability?date=2026-11-10")
	if status != http.StatusOK {
		t.Fatalf("availability: %d %v", status, avail)
	}
	for _, s := range avail["slots"].([]any) {
		slot := s.(map[string]any)
		if slot["startHour"].(float64) == 10 && slot["available"].(bool) {
			t.Fatal("slot 10:00 harus tidak tersedia setelah reservasi")
		}
	}
}
