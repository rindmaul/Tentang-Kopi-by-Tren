// Package config memuat konfigurasi runtime dari environment.
//
// Aturan utama: konfigurasi yang tidak valid harus gagal saat start, bukan saat
// request pertama. Karena itu Load() memvalidasi seluruh nilai, termasuk format
// kunci RSA DOKU dan skema DATABASE_URL.
//
// Tidak ada nilai default untuk kredensial. Mode pembayaran dibatasi mock atau
// sandbox; rilis ini menolak endpoint DOKU produksi secara eksplisit.
package config

import (
	"os"
	"strconv"
	"strings"
	"time"
)

// Env adalah lingkungan aplikasi.
type Env string

const (
	EnvDevelopment Env = "development"
	EnvTest        Env = "test"
	EnvProduction  Env = "production"
)

// Mode pembayaran yang didukung rilis ini.
const (
	PaymentModeMock    = "mock"
	PaymentModeSandbox = "sandbox"
)

// Penyedia email.
const (
	EmailDisabled = "disabled"
	EmailCapture  = "capture"
	EmailResend   = "resend"
)

// SandboxBaseURL adalah satu-satunya host DOKU yang boleh dipakai.
const SandboxBaseURL = "https://api-sandbox.doku.com"

// Config adalah konfigurasi aplikasi yang sudah divalidasi.
type Config struct {
	Env              Env
	Port             string
	AllowedOrigins   []string
	PublicBaseURL    string
	PaymentReturnURL string

	// OrderExpiryHour dipertahankan untuk route order lama sampai digantikan
	// reservasi pada fase berikutnya.
	OrderExpiryHour int

	Database     Database
	Reservations Reservations
	Ordering     Ordering
	Payment      Payment
	Doku         Doku
	Email        Email
}

// Database menyimpan konfigurasi PostgreSQL.
type Database struct {
	URL              string
	APIPoolMax       int32
	WorkerPoolMax    int32
	StatementTimeout time.Duration
}

// Reservations menyimpan parameter alur reservasi.
type Reservations struct {
	Enabled        bool
	PaymentMinutes int
	GraceMinutes   int
}

// Ordering menyimpan parameter pesanan dari meja (scan QR).
type Ordering struct {
	Enabled bool
	// PaymentMinutes adalah batas bayar QRIS sebelum pelanggan menekan
	// "Saya sudah bayar".
	PaymentMinutes   int
	CashierTTLMinute int
	// QRISPayload adalah teks QRIS statis kafe (hasil scan QR yang ada di
	// kasir). Kosong berarti pelanggan hanya bisa bayar di kasir.
	QRISPayload string
}

// Payment menentukan adapter pembayaran yang dipakai.
type Payment struct {
	Mode string
}

// Doku menyimpan kredensial dan endpoint DOKU.
type Doku struct {
	ClientID     string
	SecretKey    string
	MerchantID   string
	TerminalID   string
	PrivateKey   string
	BaseURL      string
	SignatureSep string
	PostalCode   string
	Timeout      time.Duration
}

// Email menyimpan konfigurasi pengiriman email.
type Email struct {
	Provider   string
	From       string
	APIKey     string
	StaffTo    string
	CaptureDir string
}

// PaymentEnabled melaporkan apakah adapter DOKU nyata dipakai.
func (c Config) PaymentEnabled() bool { return c.Payment.Mode == PaymentModeSandbox }

// IsProduction melaporkan apakah aplikasi berjalan di produksi.
func (c Config) IsProduction() bool { return c.Env == EnvProduction }

// Load membaca konfigurasi dari environment dan mengembalikan error bila ada
// nilai yang tidak valid.
func Load() (Config, error) {
	c := Config{
		Env:              Env(strings.ToLower(env("APP_ENV", string(EnvDevelopment)))),
		Port:             env("PORT", "8080"),
		AllowedOrigins:   splitCSV(os.Getenv("ALLOWED_ORIGINS")),
		PublicBaseURL:    strings.TrimRight(os.Getenv("PUBLIC_BASE_URL"), "/"),
		PaymentReturnURL: os.Getenv("PAYMENT_RETURN_URL"),
		OrderExpiryHour:  envInt("ORDER_EXPIRY_HOUR", 24),
		Database: Database{
			URL:              os.Getenv("DATABASE_URL"),
			APIPoolMax:       int32(envInt("DB_API_POOL_MAX", 15)),
			WorkerPoolMax:    int32(envInt("DB_WORKER_POOL_MAX", 5)),
			StatementTimeout: time.Duration(envInt("DB_STATEMENT_TIMEOUT_MS", 150)) * time.Millisecond,
		},
		Reservations: Reservations{
			Enabled:        envBool("RESERVATIONS_ENABLED", false),
			PaymentMinutes: envInt("PAYMENT_MINUTES", 15),
			GraceMinutes:   envInt("PAYMENT_GRACE_MINUTES", 2),
		},
		Ordering: Ordering{
			Enabled:          envBool("TABLE_ORDERING_ENABLED", true),
			PaymentMinutes:   envInt("ORDER_PAYMENT_MINUTES", 30),
			CashierTTLMinute: envInt("ORDER_CASHIER_TTL_MINUTES", 180),
			QRISPayload:      strings.TrimSpace(env("ORDER_QRIS_PAYLOAD", "")),
		},
		Payment: Payment{
			Mode: strings.ToLower(env("PAYMENT_MODE", PaymentModeMock)),
		},
		Doku: Doku{
			ClientID:     os.Getenv("DOKU_CLIENT_ID"),
			SecretKey:    os.Getenv("DOKU_SECRET_KEY"),
			MerchantID:   os.Getenv("DOKU_MERCHANT_ID"),
			TerminalID:   os.Getenv("DOKU_TERMINAL_ID"),
			PrivateKey:   unescapePEM(os.Getenv("DOKU_PRIVATE_KEY")),
			BaseURL:      strings.TrimRight(env("DOKU_BASE_URL", SandboxBaseURL), "/"),
			SignatureSep: env("DOKU_SIGNATURE_SEPARATOR", "newline"),
			PostalCode:   os.Getenv("DOKU_POSTAL_CODE"),
			Timeout:      time.Duration(envInt("DOKU_TIMEOUT_SECONDS", 10)) * time.Second,
		},
		Email: Email{
			Provider:   strings.ToLower(env("EMAIL_PROVIDER", EmailDisabled)),
			From:       os.Getenv("EMAIL_FROM"),
			APIKey:     os.Getenv("RESEND_API_KEY"),
			StaffTo:    os.Getenv("STAFF_EMAIL"),
			CaptureDir: env("EMAIL_CAPTURE_DIR", "./.email-capture"),
		},
	}
	return c, c.validate()
}

// unescapePEM mengubah "\n" literal dari environment menjadi newline nyata,
// supaya kunci RSA bisa disimpan dalam satu baris .env atau secret manager.
func unescapePEM(v string) string {
	if v == "" {
		return ""
	}
	return strings.ReplaceAll(v, "\\n", "\n")
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func splitCSV(v string) []string {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	parts := strings.Split(v, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	if len(out) == 0 {
		return nil
	}
	return out
}

func envInt(key string, fallback int) int {
	v, err := strconv.Atoi(strings.TrimSpace(os.Getenv(key)))
	if err != nil {
		return fallback
	}
	return v
}

func envBool(key string, fallback bool) bool {
	v := strings.ToLower(strings.TrimSpace(os.Getenv(key)))
	if v == "" {
		return fallback
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		return fallback
	}
	return b
}
