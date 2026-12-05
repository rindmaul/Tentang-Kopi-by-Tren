package doku

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"strings"
)

// StringToSign menyusun string yang ditandatangani.
//
//	Client-Id:...\nRequest-Id:...\nRequest-Timestamp:...\nRequest-Target:...\nDigest:...
//
// Tanpa baris baru di akhir.
func (c *Client) StringToSign(requestID, timestamp, target, digest string) string {
	parts := []string{
		"Client-Id:" + c.ClientID,
		"Request-Id:" + requestID,
		"Request-Timestamp:" + timestamp,
		"Request-Target:" + target,
	}
	if digest != "" {
		parts = append(parts, "Digest:"+digest)
	}
	if c.Separator == "concat" {
		return strings.Join(parts, "")
	}
	return strings.Join(parts, "\n")
}

// Sign menghasilkan header Signature berawalan HMACSHA256=.
func (c *Client) Sign(requestID, timestamp, target, digest string) string {
	mac := hmac.New(sha256.New, []byte(c.Secret))
	mac.Write([]byte(c.StringToSign(requestID, timestamp, target, digest)))
	return "HMACSHA256=" + base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

// SetRequestHeaders memasang header wajib pada request ke DOKU.
//
// Body boleh nil: request GET tidak punya Digest dan DOKU menolak signature
// dengan Digest kosong pada method POST.
func (c *Client) SetRequestHeaders(req *http.Request, body []byte) {
	requestID := req.Header.Get("Request-Id")
	timestamp := req.Header.Get("Request-Timestamp")
	digest := Digest(body)
	req.Header.Set("Client-Id", c.ClientID)
	req.Header.Set("Signature", c.Sign(requestID, timestamp, req.URL.Path, digest))
	if digest != "" {
		req.Header.Set("Digest", digest)
	} else {
		req.Header.Del("Digest")
	}
}
