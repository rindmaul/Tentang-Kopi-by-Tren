package qris_test

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

// TestFixtureTeredaksi memastikan contoh kontrak yang disimpan di testdata
// tetap valid dan tidak memuat nilai rahasia.
func TestFixtureTeredaksi(t *testing.T) {
	raw, err := os.ReadFile("testdata/generate-response.json")
	if err != nil {
		t.Fatalf("baca fixture generate: %v", err)
	}
	var gen map[string]any
	if err := json.Unmarshal(raw, &gen); err != nil {
		t.Fatalf("fixture generate bukan JSON: %v", err)
	}
	for _, key := range []string{"responseCode", "referenceNo", "qrContent", "terminalId"} {
		if gen[key] == nil || gen[key] == "" {
			t.Errorf("fixture generate kehilangan %s", key)
		}
	}

	raw, err = os.ReadFile("testdata/notification-success.json")
	if err != nil {
		t.Fatalf("baca fixture notifikasi: %v", err)
	}
	var notif map[string]any
	if err := json.Unmarshal(raw, &notif); err != nil {
		t.Fatalf("fixture notifikasi bukan JSON: %v", err)
	}
	order := notif["order"].(map[string]any)
	if order["invoice_number"] == "" {
		t.Error("fixture notifikasi kehilangan invoice_number")
	}

	// Nilai rahasia tidak boleh ikut tersimpan.
	lower := strings.ToLower(string(raw))
	for _, forbidden := range []string{"secret", "private_key", "bearer "} {
		if strings.Contains(lower, forbidden) {
			t.Errorf("fixture memuat nilai sensitif: %s", forbidden)
		}
	}
}
