// Payments adalah interface, jadi yang diuji di sini adalah stub-nya:
// Disabled harus menolak dengan pesan jelas, bukan diam-diam.
package payments

import (
	"context"
	"strings"
	"testing"
)

// TestDisabledCharge ditolak dengan pesan yang menyebut fiturnya belum aktif.
func TestDisabledCharge(t *testing.T) {
	_, err := Disabled{}.Charge(context.Background(), Charge{InvoiceNo: "INV-1", Amount: 100})
	if err == nil {
		t.Fatal("gateway mati harus menolak charge")
	}
	if !strings.Contains(err.Error(), "belum diaktifkan") {
		t.Fatalf("pesan harus jelas: %v", err)
	}
}

// TestDisabledStatus ditolak dan mengembalikan StatusUnknown.
func TestDisabledStatus(t *testing.T) {
	got, err := Disabled{}.Status(context.Background(), "INV-1")
	if err == nil {
		t.Fatal("gateway mati harus menolak status")
	}
	if got != StatusUnknown {
		t.Fatalf("status harus unknown, dapat %s", got)
	}
}

// TestDisabledImplementsGateway memastikan stub memenuhi kontrak.
var _ Gateway = Disabled{}
