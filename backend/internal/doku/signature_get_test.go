package doku

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"testing"
)

// GET ditandatangani dengan empat komponen, tanpa baris Digest kosong.
func TestGETSignatureOmitsDigestComponent(t *testing.T) {
	c := New(nil, "", "MCH-1", "secret", "newline")
	const raw = "Client-Id:MCH-1\nRequest-Id:rid-1\nRequest-Timestamp:2026-10-30T10:00:00Z\nRequest-Target:/orders/v1/status/INV-1"
	mac := hmac.New(sha256.New, []byte("secret"))
	mac.Write([]byte(raw))
	want := "HMACSHA256=" + base64.StdEncoding.EncodeToString(mac.Sum(nil))
	req, err := http.NewRequest(http.MethodGet, "https://api-sandbox.doku.com/orders/v1/status/INV-1", nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Request-Id", "rid-1")
	req.Header.Set("Request-Timestamp", "2026-10-30T10:00:00Z")
	c.SetRequestHeaders(req, nil)
	if req.Header.Get("Signature") != want || req.Header.Get("Digest") != "" {
		t.Fatalf("signature GET tidak sesuai kontrak: %v", req.Header)
	}
}
