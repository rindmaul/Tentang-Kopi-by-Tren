// Package config menguji pembacaan konfigurasi dari environment.
package config

import "testing"

// TestLoadDefaults memastikan nilai default dipakai saat environment kosong.
func TestLoadDefaults(t *testing.T) {
	for _, k := range []string{
		"PORT", "ALLOWED_ORIGINS", "PUBLIC_BASE_URL", "ORDER_EXPIRY_HOUR",
		"DOKU_ENABLED", "DOKU_CLIENT_ID", "DOKU_SECRET_KEY", "DOKU_BASE_URL",
		"DOKU_SIGNATURE_SEPARATOR",
	} {
		t.Setenv(k, "")
	}
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.Port != "8080" {
		t.Errorf("port default: %s", c.Port)
	}
	if c.OrderExpiryHour != 24 {
		t.Errorf("expiry default: %d", c.OrderExpiryHour)
	}
	if c.Doku.Enabled {
		t.Error("DOKU harus mati secara default")
	}
	if c.Doku.BaseURL != "https://api-sandbox.doku.com" {
		t.Errorf("base url harus sandbox: %s", c.Doku.BaseURL)
	}
	if c.Doku.SignatureSep != "newline" {
		t.Errorf("separator default: %s", c.Doku.SignatureSep)
	}
	if c.AllowedOrigins != nil {
		t.Errorf("origin kosong harus nil, dapat %v", c.AllowedOrigins)
	}
}

// TestDokuEnabledRequiresCredentials memastikan proses berhenti saat start,
// bukan saat request pertama.
func TestDokuEnabledRequiresCredentials(t *testing.T) {
	t.Setenv("DOKU_ENABLED", "true")
	t.Setenv("DOKU_CLIENT_ID", "")
	t.Setenv("DOKU_SECRET_KEY", "")
	if _, err := Load(); err == nil {
		t.Fatal("DOKU aktif tanpa kredensial harus jadi error")
	}

	t.Setenv("DOKU_CLIENT_ID", "MCH-1")
	t.Setenv("DOKU_SECRET_KEY", "")
	if _, err := Load(); err == nil {
		t.Fatal("secret key kosong harus jadi error")
	}

	t.Setenv("DOKU_SECRET_KEY", "secret")
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if !c.Doku.Enabled {
		t.Error("DOKU harus aktif")
	}
}

// TestOrderExpiryHour dibaca dari environment. Nilai ini pernah diabaikan
// sehingga selalu jatuh ke default.
func TestOrderExpiryHour(t *testing.T) {
	t.Setenv("ORDER_EXPIRY_HOUR", "1")
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.OrderExpiryHour != 1 {
		t.Fatalf("expiry hour harus 1, dapat %d", c.OrderExpiryHour)
	}
	// Nilai tidak valid harus jatuh ke default, bukan 0.
	t.Setenv("ORDER_EXPIRY_HOUR", "bukan-angka")
	c, _ = Load()
	if c.OrderExpiryHour != 24 {
		t.Fatalf("nilai tidak valid harus jatuh ke default, dapat %d", c.OrderExpiryHour)
	}
}

// TestSplitOrigins membersihkan spasi dan mengabaikan entri kosong.
func TestSplitOrigins(t *testing.T) {
	got := splitCSV(" https://a.test , ,https://b.test ")
	if len(got) != 2 || got[0] != "https://a.test" || got[1] != "https://b.test" {
		t.Fatalf("split salah: %v", got)
	}
	if splitCSV("   ") != nil {
		t.Fatal("string kosong harus jadi nil")
	}
}
