// Package doku berisi klien HTTP DOKU SNAP dan-verifikasi signature.
//
// Dokumentasi yang dipakai:
//   - Signature component : https://developers.doku.com/get-started-with-doku-api/signature-component/non-snap/signature-component-from-request-header
//   - Symmetric signature : https://developers.doku.com/get-started-with-doku-api/signature-component/snap/symmetric-signature
//   - Check status SNAP   : https://developers.doku.com/get-started-with-doku-api/check-status-api/snap
//   - Notification        : https://developers.doku.com/get-started-with-doku-api/notification
//
// Catatan penting: DOKU punya dua skema signature. Yang dipakai template ini
// adalah skema Client-Id / Request-Id / Request-Timestamp / Request-Target /
// Digest dengan HMAC-SHA256. Jangan menukar dengan skema stringToSign yang
// memakai access token B2B.
package doku

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"strings"
)

// Client adalah klien DOKU dengan konfigurasi yang sudah divalidasi.
type Client struct {
	HTTP     *http.Client
	BaseURL  string
	ClientID string
	Secret   string
	// Separator memilih skema signature: "newline" memakai baris baru sebagai
	// pemisah komponen, "concat" menempelkan komponen tanpa pemisah.
	Separator string
}

// New membuat klien. Panen: http.Client harus punya timeout supaya request
// menggantung tidak menahan goroutine.
func New(httpClient *http.Client, baseURL, clientID, secret, separator string) *Client {
	if separator == "" {
		separator = "newline"
	}
	return &Client{
		HTTP:      httpClient,
		BaseURL:   strings.TrimRight(baseURL, "/"),
		ClientID:  clientID,
		Secret:    secret,
		Separator: separator,
	}
}

// Digest menghitung SHA-256 body lalu di-encode base64.
// Body harus berupa JSON yang sudah diminifikasi. Body kosong menghasilkan
// string kosong.
func Digest(body []byte) string {
	if len(bytes.TrimSpace(body)) == 0 {
		return ""
	}
	sum := sha256.Sum256(body)
	return base64.StdEncoding.EncodeToString(sum[:])
}
