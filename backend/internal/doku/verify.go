package doku

import (
	"crypto/hmac"
	"fmt"
)

// VerifyNotification memeriksa signature dari request notifikasi DOKU.
//
// Body harus dibaca apa adanya dari reader, bukan dari struct yang sudah
// di-unmarshal, karena digest dihitung atas byte persis yang dikirim.
func (c *Client) VerifyNotification(requestID, timestamp, target string, body []byte, got string) error {
	want := c.Sign(requestID, timestamp, target, Digest(body))
	if !hmac.Equal([]byte(want), []byte(got)) {
		return fmt.Errorf("signature notifikasi tidak cocok")
	}
	return nil
}
