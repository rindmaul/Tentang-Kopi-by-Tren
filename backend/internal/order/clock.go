package order

import "time"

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

// newInvoice menghasilkan nomor invoice dari timestamp.
func newInvoice() string {
	return "INV-" + time.Now().UTC().Format("20060102150405")
}

func nowOrEmpty(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
