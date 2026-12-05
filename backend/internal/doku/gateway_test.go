package doku

import (
	"testing"

	"github.com/tentang-kopi/backend/internal/payments"
)

// TestFromDokuStatus memetakan transaction.status DOKU ke status internal.
//
// Nilai DOKU non-SNAP adalah kata. TIMEOUT dan REDIRECT belum final, jadi
// keduanya pending dan bukan failed.
func TestFromDokuStatus(t *testing.T) {
	cases := map[string]payments.Status{
		DokuStatusSuccess:  payments.StatusPaid,
		DokuStatusPending:  payments.StatusPending,
		DokuStatusTimeout:  payments.StatusPending,
		DokuStatusRedirect: payments.StatusPending,
		DokuStatusExpired:  payments.StatusExpired,
		DokuStatusFailed:   payments.StatusFailed,
		DokuStatusRefunded: payments.StatusRefunded,
		"  success  ":      payments.StatusPaid,
		"":                 payments.StatusUnknown,
		"00":               payments.StatusUnknown,
		"SEJAHTERA":        payments.StatusUnknown,
	}
	for status, want := range cases {
		if got := FromDokuStatus(status); got != want {
			t.Errorf("status %q: harap %s, dapat %s", status, want, got)
		}
	}
}

// TestLatestStatusKosong memastikan respons tanpa transaksi memberi status
// kosong, bukan panic.
func TestLatestStatusKosong(t *testing.T) {
	if got := latestStatus(nil); got != "" {
		t.Fatalf("respons nil harus memberi status kosong, dapat %q", got)
	}
	if got := latestStatus(&StatusResponse{}); got != "" {
		t.Fatalf("respons tanpa transaksi harus memberi status kosong, dapat %q", got)
	}
}

// TestLatestStatusPrefersTransaction memastikan status dibaca dari field
// transaction.
func TestLatestStatusPrefersTransaction(t *testing.T) {
	res := &StatusResponse{Transaction: Transaction{Status: DokuStatusSuccess}}
	if got := latestStatus(res); got != DokuStatusSuccess {
		t.Fatalf("harap %s, dapat %q", DokuStatusSuccess, got)
	}
}

// TestNewRequestIdUnik memastikan id request tidak berulang.
func TestNewRequestIdUnik(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 100; i++ {
		id := NewRequestId()
		if seen[id] {
			t.Fatalf("request id berulang: %s", id)
		}
		seen[id] = true
		if len(id) > 128 {
			t.Fatalf("request id melebihi 128 karakter: %d", len(id))
		}
	}
}
