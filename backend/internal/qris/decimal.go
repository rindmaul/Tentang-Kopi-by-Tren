package qris

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// FormatAmount mengubah rupiah bulat menjadi format dua desimal DOKU.
func FormatAmount(value int64) string {
	return strconv.FormatInt(value, 10) + ".00"
}

// ParseAmount membaca nominal DOKU ("20000.00") menjadi rupiah bulat.
//
// Parsing sengaja manual, bukan float64: nominal uang tidak boleh mengalami
// pembulatan biner. Pecahan selain .00 ditolak karena rupiah tidak memakai sen.
func ParseAmount(raw string) (int64, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return 0, errors.New("nominal kosong")
	}
	if strings.HasPrefix(s, "-") {
		return 0, errors.New("nominal tidak boleh negatif")
	}
	parts := strings.Split(s, ".")
	if len(parts) > 2 {
		return 0, fmt.Errorf("nominal %q tidak valid", raw)
	}
	intPart := parts[0]
	if intPart == "" || len(intPart) > 16 {
		return 0, fmt.Errorf("nominal %q di luar rentang", raw)
	}
	for _, r := range intPart {
		if r < '0' || r > '9' {
			return 0, fmt.Errorf("nominal %q bukan angka", raw)
		}
	}
	value, err := strconv.ParseInt(intPart, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("nominal %q tidak valid", raw)
	}
	if len(parts) == 2 {
		frac := parts[1]
		if len(frac) > 2 {
			return 0, fmt.Errorf("nominal %q punya lebih dari dua desimal", raw)
		}
		frac += strings.Repeat("0", 2-len(frac))
		if frac != "00" {
			return 0, fmt.Errorf("nominal %q bukan rupiah bulat", raw)
		}
	}
	return value, nil
}
