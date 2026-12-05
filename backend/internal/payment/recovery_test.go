package payment_test

import (
	"context"
	"fmt"
	"testing"

	"github.com/tentang-kopi/backend/internal/qris"
)

// TestGeneratePulihDariCreating mensimulasikan worker yang mati setelah
// mencatat status creating: percobaan berikutnya harus menjadi unknown tanpa
// memanggil DOKU lagi.
func TestGeneratePulihDariCreating(t *testing.T) {
	f := newFixture(t)
	if _, err := f.pool.Exec(context.Background(),
		"UPDATE payment_attempts SET status = 'creating' WHERE id = $1::uuid", f.attempt); err != nil {
		t.Fatalf("siapkan: %v", err)
	}

	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate: %v", err)
	}
	if f.gateway.generateCalls != 0 {
		t.Fatalf("tidak boleh memanggil DOKU lagi, dapat %d", f.gateway.generateCalls)
	}
	_, payStatus := f.status(t)
	if payStatus != "unknown" {
		t.Fatalf("status harus unknown, dapat %s", payStatus)
	}
}

// TestGenerateGagalTokenKembaliQueued memastikan kegagalan token dicoba ulang,
// bukan dianggap unknown yang butuh staf.
func TestGenerateGagalTokenKembaliQueued(t *testing.T) {
	f := newFixture(t)
	f.gateway.generateErr = fmt.Errorf("%w: %w: timeout", qris.ErrToken, qris.ErrAmbiguous)

	err := f.pay.Generate(context.Background(), f.attempt)
	if err == nil {
		t.Fatal("kegagalan token harus dikembalikan sebagai error untuk retry")
	}
	_, payStatus := f.status(t)
	if payStatus != "queued" {
		t.Fatalf("status harus queued lagi, dapat %s", payStatus)
	}
}
