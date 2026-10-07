// Package config memuat konfigurasi runtime dari environment.
//
// Tidak ada nilai default untuk kredensial. Jika DOKU diaktifkan tanpa
// kredensial, proses berhenti saat start, bukan saat request pertama.
package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

// Config adalah konfigurasi aplikasi yang sudah divalidasi.
type Config struct {
	Port            string
	AllowedOrigins  []string
	PublicBaseURL   string
	Doku            Doku
	OrderExpiryHour int
}

// Doku berisi kredensial dan endpoint DOKU.
type Doku struct {
	Enabled      bool
	ClientID     string
	SecretKey    string
	BaseURL      string
	SignatureSep string
}

// Load membaca konfigurasi dari environment dan mengembalikan error bila
// kredensial wajib tidak lengkap.
func Load() (Config, error) {
	c := Config{
		Port:            env("PORT", "8080"),
		AllowedOrigins:  splitCSV(env("ALLOWED_ORIGINS", "")),
		PublicBaseURL:   strings.TrimRight(env("PUBLIC_BASE_URL", ""), "/"),
		OrderExpiryHour: envInt("ORDER_EXPIRY_HOUR", 24),
		Doku: Doku{
			Enabled:      env("DOKU_ENABLED", "false") == "true",
			ClientID:     os.Getenv("DOKU_CLIENT_ID"),
			SecretKey:    os.Getenv("DOKU_SECRET_KEY"),
			BaseURL:      env("DOKU_BASE_URL", "https://api-sandbox.doku.com"),
			SignatureSep: env("DOKU_SIGNATURE_SEPARATOR", "newline"),
		},
	}
	if c.Doku.Enabled && (c.Doku.ClientID == "" || c.Doku.SecretKey == "") {
		return Config{}, fmt.Errorf("DOKU_ENABLED=true butuh DOKU_CLIENT_ID dan DOKU_SECRET_KEY")
	}
	return c, nil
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
	return out
}

func envInt(key string, fallback int) int {
	v, err := strconv.Atoi(os.Getenv(key))
	if err != nil {
		return fallback
	}
	return v
}
