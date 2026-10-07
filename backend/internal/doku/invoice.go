package doku

import "time"

// nowNano mengembalikan waktu sekarang dalam nanosecond.
// Dipisah agar mudah diganti di test.
func nowNano() int64 { return time.Now().UnixNano() }

// NewInvoiceNumber menyusun nomor invoice dari waktu dan id acak.
//
// Batas DOKU untuk invoice number adalah 24 karakter. Format ini menghasilkan
// 24 karakter: 15 timestamp + 9 acak.
func NewInvoiceNumber() string {
	now := time.Now().UTC()
	stamp := now.Format("20060102150405")
	random := NewRequestId()
	return stamp + "-" + random[len(random)-9:]
}
