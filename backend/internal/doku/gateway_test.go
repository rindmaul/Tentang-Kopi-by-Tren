package doku

import (
	"testing"

	"github.com/tentang-kopi/backend/internal/payments"
)

// TestFromDokuStatus memetakan kode status DOKU ke status internal.
func TestFromDokuStatus(t *testing.T) {
	cases := map[string]payments.Status{
		"00": payments.StatusPaid,
		"01": payments.StatusPending,
		"02": payments.StatusPending,
		"03": payments.StatusPending,
		"05": payments.StatusFailed,
		"06": payments.StatusFailed,
		"04": payments.StatusUnknown,
		"07": payments.StatusUnknown,
		"":   payments.StatusUnknown,
	}
	for code, want := range cases {
		if got := FromDokuStatus(code); got != want {
			t.Errorf("kode %q: harap %s, dapat %s", code, want, got)
		}
	}
}

// TestLatestStatusKosong memastikan respons tanpa data tidak panicked.
func TestLatestStatusKosong(t *testing.T) {
	if got := latestStatus(nil); got != "" {
		t.Fatalf("respons nil harus memberi status kosong, dapat %q", got)
	}
	if got := latestStatus(&StatusResponse{}); got != "" {
		t.Fatalf("respons tanpa data harus memberi status kosong, dapat %q", got)
	}
	if got := latestStatus(&StatusResponse{Data: &StatusData{}}); got != "" {
		t.Fatalf("data tanpa transaksi harus memberi status kosong, dapat %q", got)
	}
}

// TestLatestStatusPrefersTransaction memastikan status dibaca dari field
// transaction ketika ada.
func TestLatestStatusPrefersTransaction(t *testing.T) {
	res := &StatusResponse{Data: &StatusData{
		Transaction: &TransactionStatus{Status: DokuStatusSuccess},
	}}
	if got := latestStatus(res); got != DokuStatusSuccess {
		t.Fatalf("harap %s, dapat %q", DokuStatusSuccess, got)
	}
}

// TestInvoiceNumberShape menjaga panjang nomor invoice tetap di bawah batas
// DOKU yaitu 24 karakter.
func TestInvoiceNumberShape(t *testing.T) {
	got := NewInvoiceNumber()
	if len(got) > 24 {
		t.Fatalf("nomor invoice terlalu panjang (%d): %s", len(got), got)
	}
	if NewInvoiceNumber() == got {
		t.Fatal("dua nomor invoice berturut-turut tidak boleh sama")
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
