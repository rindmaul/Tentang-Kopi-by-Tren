// Package config menguji pembacaan dan validasi konfigurasi environment.
package config

import (
	"strings"
	"testing"
)

// envKeys adalah semua variabel yang dibaca Load. Test membersihkannya dulu
// supaya nilai dari mesin developer tidak bocor ke hasil test.
var envKeys = []string{
	"APP_ENV", "PORT", "ALLOWED_ORIGINS", "PUBLIC_BASE_URL", "PAYMENT_RETURN_URL",
	"ORDER_EXPIRY_HOUR", "DATABASE_URL", "DB_API_POOL_MAX", "DB_WORKER_POOL_MAX",
	"DB_STATEMENT_TIMEOUT_MS", "RESERVATIONS_ENABLED", "PAYMENT_MINUTES",
	"PAYMENT_GRACE_MINUTES", "PAYMENT_MODE", "DOKU_CLIENT_ID", "DOKU_SECRET_KEY",
	"DOKU_BASE_URL", "DOKU_SIGNATURE_SEPARATOR", "DOKU_TIMEOUT_SECONDS", "EMAIL_PROVIDER",
	"EMAIL_FROM", "RESEND_API_KEY", "STAFF_EMAIL", "EMAIL_CAPTURE_DIR",
	"TABLE_ORDERING_ENABLED", "ORDER_PAYMENT_MINUTES", "ORDER_CASHIER_TTL_MINUTES",
	"ORDER_QRIS_PAYLOAD",
}

func clearEnv(t *testing.T) {
	t.Helper()
	for _, k := range envKeys {
		t.Setenv(k, "")
	}
}

// TestLoadDefaults memastikan nilai default dipakai saat environment kosong.
func TestLoadDefaults(t *testing.T) {
	clearEnv(t)
	t.Setenv("APP_ENV", "test")

	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.Env != EnvTest {
		t.Errorf("env: %s", c.Env)
	}
	if c.Port != "8080" {
		t.Errorf("port default: %s", c.Port)
	}
	if c.OrderExpiryHour != 24 {
		t.Errorf("expiry default: %d", c.OrderExpiryHour)
	}
	if c.Payment.Mode != PaymentModeMock {
		t.Errorf("mode default harus mock: %s", c.Payment.Mode)
	}
	if c.PaymentEnabled() {
		t.Error("mode mock tidak boleh mengaktifkan DOKU")
	}
	if c.Reservations.PaymentMinutes != 15 || c.Reservations.GraceMinutes != 2 {
		t.Errorf("deadline default salah: %+v", c.Reservations)
	}
	if !c.Ordering.Enabled || c.Ordering.PaymentMinutes != 30 || c.Ordering.CashierTTLMinute != 180 ||
		c.Ordering.QRISPayload != "" {
		t.Errorf("pesanan meja default salah: %+v", c.Ordering)
	}
	if st, err := c.StaticQRIS(); st != nil || err != nil {
		t.Errorf("tanpa ORDER_QRIS_PAYLOAD, QRIS harus mati: %+v %v", st, err)
	}
	if c.Database.APIPoolMax != 15 || c.Database.WorkerPoolMax != 5 {
		t.Errorf("pool default salah: %+v", c.Database)
	}
	if c.Doku.BaseURL != SandboxBaseURL {
		t.Errorf("base url harus sandbox: %s", c.Doku.BaseURL)
	}
	if c.Doku.SignatureSep != "newline" {
		t.Errorf("separator default: %s", c.Doku.SignatureSep)
	}
	if c.Email.Provider != EmailDisabled {
		t.Errorf("email default harus disabled: %s", c.Email.Provider)
	}
	if c.AllowedOrigins != nil {
		t.Errorf("origin kosong harus nil, dapat %v", c.AllowedOrigins)
	}
}

// TestDatabaseURLRequired memastikan aplikasi tidak jalan tanpa database di
// luar test. Fallback in-memory dilarang oleh plan.
func TestDatabaseURLRequired(t *testing.T) {
	clearEnv(t)
	t.Setenv("APP_ENV", "development")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "DATABASE_URL") {
		t.Fatalf("tanpa DATABASE_URL harus gagal dengan pesan jelas, dapat: %v", err)
	}

	t.Setenv("APP_ENV", "test")
	if _, err := Load(); err != nil {
		t.Fatalf("APP_ENV=test tanpa database harus lolos: %v", err)
	}
}

func TestDatabaseURLValidation(t *testing.T) {
	cases := []struct {
		name, url string
		wantErr   bool
	}{
		{"postgres valid", "postgres://user:pass@127.0.0.1:5432/kopi", false},
		{"postgresql valid", "postgresql://user:pass@db:5432/kopi?sslmode=disable", false},
		{"skema salah", "mysql://user:pass@127.0.0.1:3306/kopi", true},
		{"tanpa host", "postgres:///kopi", true},
		{"tanpa password", "postgres://user@127.0.0.1:5432/kopi", false},
		{"fragment", "postgres://user:pass@127.0.0.1:5432/kopi#x", true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			clearEnv(t)
			t.Setenv("APP_ENV", "test")
			t.Setenv("DATABASE_URL", tc.url)
			_, err := Load()
			if (err != nil) != tc.wantErr {
				t.Fatalf("err=%v, wantErr=%v", err, tc.wantErr)
			}
		})
	}
}

func TestPortValidation(t *testing.T) {
	for _, port := range []string{"0", "65536", "abc"} {
		clearEnv(t)
		t.Setenv("APP_ENV", "test")
		t.Setenv("PORT", port)
		if _, err := Load(); err == nil || !strings.Contains(err.Error(), "PORT") {
			t.Errorf("port %q harus ditolak, dapat %v", port, err)
		}
	}
}

// TestSandboxRequiresCompleteCredentials memastikan setiap kredensial wajib
// disebut namanya, bukan hanya "invalid config".
func TestSandboxRequiresCompleteCredentials(t *testing.T) {
	for _, missing := range []string{
		"DOKU_CLIENT_ID", "DOKU_SECRET_KEY",
	} {
		t.Run(missing, func(t *testing.T) {
			setValidSandboxEnv(t)
			t.Setenv(missing, "")

			_, err := Load()
			if err == nil || !strings.Contains(err.Error(), missing) {
				t.Fatalf("harus menyebut %s, dapat: %v", missing, err)
			}
		})
	}
}

// TestSandboxRejectsProductionEndpoint menegakkan aturan rilis: sandbox saja.
func TestSandboxRejectsProductionEndpoint(t *testing.T) {
	clearEnv(t)
	setValidSandboxEnv(t)
	t.Setenv("DOKU_BASE_URL", "https://api.doku.com")

	_, err := Load()
	if err == nil || !strings.Contains(err.Error(), "sandbox") {
		t.Fatalf("endpoint produksi harus ditolak dengan pesan jelas, dapat: %v", err)
	}
}

func TestSandboxAcceptsValidConfig(t *testing.T) {
	clearEnv(t)
	setValidSandboxEnv(t)

	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if !c.PaymentEnabled() {
		t.Error("mode sandbox harus mengaktifkan pembayaran")
	}
	if c.Doku.BaseURL != SandboxBaseURL {
		t.Errorf("base url sandbox: %s", c.Doku.BaseURL)
	}
	if c.Doku.ClientID != "MCH-1" || c.Doku.SecretKey != "secret" {
		t.Errorf("kredensial tidak terbaca: %+v", c.Doku)
	}
}

func TestPaymentModeRequiresURLs(t *testing.T) {
	clearEnv(t)
	setValidSandboxEnv(t)
	t.Setenv("PUBLIC_BASE_URL", "")
	t.Setenv("PAYMENT_RETURN_URL", "")

	_, err := Load()
	if err == nil || !strings.Contains(err.Error(), "PUBLIC_BASE_URL") || !strings.Contains(err.Error(), "PAYMENT_RETURN_URL") {
		t.Fatalf("mode pembayaran harus mewajibkan URL publik dan return: %v", err)
	}
}

func TestProductionPaymentMode(t *testing.T) {
	clearEnv(t)
	t.Setenv("APP_ENV", "production")
	t.Setenv("DATABASE_URL", "postgres://user:pass@db:5432/kopi")
	t.Setenv("PUBLIC_BASE_URL", "https://kopi.test")
	t.Setenv("PAYMENT_RETURN_URL", "https://kopi.test/meeting-room/reservasi")
	t.Setenv("PAYMENT_MODE", "production")
	t.Setenv("DOKU_CLIENT_ID", "MCH-PROD")
	t.Setenv("DOKU_SECRET_KEY", "secret-prod")
	t.Setenv("DOKU_BASE_URL", ProductionBaseURL)

	c, err := Load()
	if err != nil {
		t.Fatalf("load production: %v", err)
	}
	if !c.PaymentEnabled() {
		t.Error("mode production harus mengaktifkan pembayaran")
	}
	if c.Doku.BaseURL != ProductionBaseURL {
		t.Errorf("base url production: %s", c.Doku.BaseURL)
	}
}

func TestProductionPaymentModeConstraints(t *testing.T) {
	// production hanya boleh dengan APP_ENV production.
	clearEnv(t)
	setValidSandboxEnv(t)
	t.Setenv("PAYMENT_MODE", "production")
	t.Setenv("DOKU_BASE_URL", ProductionBaseURL)
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "APP_ENV=production") {
		t.Fatalf("production di luar APP_ENV production harus ditolak: %v", err)
	}

	// production tidak boleh memakai endpoint sandbox.
	clearEnv(t)
	t.Setenv("APP_ENV", "production")
	t.Setenv("DATABASE_URL", "postgres://user:pass@db:5432/kopi")
	t.Setenv("PUBLIC_BASE_URL", "https://kopi.test")
	t.Setenv("PAYMENT_RETURN_URL", "https://kopi.test/meeting-room/reservasi")
	t.Setenv("PAYMENT_MODE", "production")
	t.Setenv("DOKU_CLIENT_ID", "MCH-PROD")
	t.Setenv("DOKU_SECRET_KEY", "secret-prod")
	t.Setenv("DOKU_BASE_URL", SandboxBaseURL)
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "DOKU_BASE_URL") {
		t.Fatalf("base URL sandbox untuk production harus ditolak: %v", err)
	}
}

func TestEmailProviderValidation(t *testing.T) {
	clearEnv(t)
	t.Setenv("APP_ENV", "test")
	t.Setenv("EMAIL_PROVIDER", "resend")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "RESEND_API_KEY") {
		t.Fatalf("resend tanpa key harus gagal, dapat: %v", err)
	}

	t.Setenv("RESEND_API_KEY", "re_test")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "EMAIL_FROM") {
		t.Fatalf("resend tanpa EMAIL_FROM harus gagal, dapat: %v", err)
	}

	t.Setenv("EMAIL_FROM", "Tentang Kopi <reservasi@example.com>")
	t.Setenv("STAFF_EMAIL", "staf@example.com")
	if _, err := Load(); err != nil {
		t.Fatalf("konfigurasi resend valid harus lolos: %v", err)
	}

	t.Setenv("EMAIL_PROVIDER", "smtp")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "EMAIL_PROVIDER") {
		t.Fatalf("provider tak dikenal harus gagal, dapat: %v", err)
	}
}

func TestProductionRequiresHTTPS(t *testing.T) {
	clearEnv(t)
	t.Setenv("APP_ENV", "production")
	t.Setenv("DATABASE_URL", "postgres://user:pass@db:5432/kopi")
	t.Setenv("PUBLIC_BASE_URL", "http://kopi.test")
	if _, err := Load(); err == nil || !strings.Contains(err.Error(), "https") {
		t.Fatalf("produksi tanpa https harus gagal, dapat: %v", err)
	}

	t.Setenv("PUBLIC_BASE_URL", "https://kopi.test")
	if _, err := Load(); err != nil {
		t.Fatalf("konfigurasi produksi valid harus lolos: %v", err)
	}
}

// TestOrderExpiryHour dibaca dari environment. Nilai ini pernah diabaikan
// sehingga selalu jatuh ke default.
func TestOrderExpiryHour(t *testing.T) {
	clearEnv(t)
	t.Setenv("APP_ENV", "test")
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

func setValidSandboxEnv(t *testing.T) {
	t.Helper()
	t.Setenv("APP_ENV", "test")
	t.Setenv("PAYMENT_MODE", "sandbox")
	t.Setenv("DOKU_CLIENT_ID", "MCH-1")
	t.Setenv("DOKU_SECRET_KEY", "secret")
	t.Setenv("PUBLIC_BASE_URL", "https://kopi.test")
	t.Setenv("PAYMENT_RETURN_URL", "https://kopi.test/meeting-room/reservasi")
}

// TestPesananMejaDiluarBatasDitolak memastikan batas waktu yang tidak masuk
// akal gagal saat start, bukan saat pesanan pertama.
func TestPesananMejaDiluarBatasDitolak(t *testing.T) {
	for _, tc := range []struct{ key, value string }{
		{"ORDER_PAYMENT_MINUTES", "4"},
		{"ORDER_PAYMENT_MINUTES", "181"},
		{"ORDER_CASHIER_TTL_MINUTES", "14"},
		{"ORDER_CASHIER_TTL_MINUTES", "1441"},
		// QRIS yang salah salin harus menghentikan server saat start.
		{"ORDER_QRIS_PAYLOAD", "000201010211bukan-qris"},
		{"ORDER_QRIS_PAYLOAD", devQRIS[:len(devQRIS)-4] + "0000"},
	} {
		t.Run(tc.key+"="+tc.value, func(t *testing.T) {
			clearEnv(t)
			t.Setenv("APP_ENV", "test")
			t.Setenv(tc.key, tc.value)
			if _, err := Load(); err == nil || !strings.Contains(err.Error(), tc.key) {
				t.Fatalf("harus ditolak dengan menyebut %s, dapat %v", tc.key, err)
			}
		})
	}

	clearEnv(t)
	t.Setenv("APP_ENV", "test")
	t.Setenv("TABLE_ORDERING_ENABLED", "false")
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.Ordering.Enabled {
		t.Error("TABLE_ORDERING_ENABLED=false harus mematikan pesanan meja")
	}
}

// devQRIS adalah QRIS statis contoh untuk dev; tidak bisa dibayar sungguhan.
const devQRIS = "00020101021126390016ID.CO.CONTOH.DEV01159360000000000005204581253033605802ID5916TENTANG KOPI DEV6007JAKARTA6304CB49"

func TestQRISStatisDariPengaturan(t *testing.T) {
	clearEnv(t)
	t.Setenv("APP_ENV", "test")
	t.Setenv("ORDER_QRIS_PAYLOAD", "  "+devQRIS+"\n")
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	st, err := c.StaticQRIS()
	if err != nil || st == nil {
		t.Fatalf("QRIS contoh harus diterima: %+v %v", st, err)
	}
	if st.Payload != devQRIS || st.MerchantName != "TENTANG KOPI DEV" {
		t.Errorf("QRIS terbaca salah: %+v", st)
	}
}
