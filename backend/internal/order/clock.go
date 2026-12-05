package order

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"time"
)

// now mengembalikan waktu sekarang, dapat di-override lewat Clock di test.
func (s *Service) now() time.Time {
	if s.Clock != nil {
		return s.Clock()
	}
	return time.Now().UTC()
}

// expiry mengembalikan masa berlaku pesanan, default 24 jam.
func (s *Service) expiry() time.Duration {
	if s.Expiry > 0 {
		return s.Expiry
	}
	return 24 * time.Hour
}

// newInvoice menghasilkan nomor invoice yang unik.
//
// Presisi detik saja tidak cukup: dua order dalam satu detik mendapat invoice
// sama, lalu map store menimpa order pertama dan ID-nya juga sama.
//
// Batas DOKU untuk invoice number adalah 24 karakter, jadi 14 digit
// timestamp + 9 karakter acak (36 bit) sudah memenuhi seluruh budget.
// Generator livedhere sebelumnya hanya timestamp sehingga selalu bentrok.
func newInvoice() string {
	stamp := time.Now().UTC().Format("20060102150405")
	return stamp + "-" + randomSuffix(9)
}

// randomSuffix mengembalikan n karakter hex dari crypto/rand.
func randomSuffix(n int) string {
	b := make([]byte, (n+1)/2)
	if _, err := rand.Read(b); err != nil {
		// Praktis tidak pernah terjadi, tapi jangan sampai order gagal dibuat.
		return fmt.Sprintf("%x", time.Now().UnixNano())[:n]
	}
	return hex.EncodeToString(b)[:n]
}

func nowOrEmpty(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
