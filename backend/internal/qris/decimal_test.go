package qris_test

import (
	"testing"

	"github.com/tentang-kopi/backend/internal/qris"
)

func TestParseAmount(t *testing.T) {
	valid := map[string]int64{
		"0.00":             0,
		"20000.00":         20_000,
		"20000.0":          20_000,
		"20000":            20_000,
		"500000.00":        500_000,
		" 150000.00 ":      150_000,
		"9000000000000.00": 9_000_000_000_000,
	}
	for raw, want := range valid {
		got, err := qris.ParseAmount(raw)
		if err != nil {
			t.Errorf("%q: %v", raw, err)
			continue
		}
		if got != want {
			t.Errorf("%q -> %d, mau %d", raw, got, want)
		}
	}

	invalid := []string{"", "-1.00", "20000.01", "20000.123", "abc", "1,5", "20000..", ".00", "20000.-"}
	for _, raw := range invalid {
		if _, err := qris.ParseAmount(raw); err == nil {
			t.Errorf("%q harus ditolak", raw)
		}
	}
}

func TestFormatAmount(t *testing.T) {
	if got := qris.FormatAmount(500_000); got != "500000.00" {
		t.Fatalf("format: %s", got)
	}
}
