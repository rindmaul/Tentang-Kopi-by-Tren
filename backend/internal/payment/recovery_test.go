package payment_test

import (
	"context"
	"testing"

	"github.com/tentang-kopi/backend/internal/doku"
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
	if f.gateway.createCalls != 0 {
		t.Fatalf("tidak boleh memanggil DOKU lagi, dapat %d", f.gateway.createCalls)
	}
	_, payStatus := f.status(t)
	if payStatus != "unknown" {
		t.Fatalf("status harus unknown, dapat %s", payStatus)
	}
}

// TestGenerateAuthErrorKembaliQueued memastikan kegagalan auth/konfigurasi
// dikembalikan ke antrean, bukan dianggap gagal permanen atau unknown.
func TestGenerateAuthErrorKembaliQueued(t *testing.T) {
	f := newFixture(t)
	f.gateway.createErr = &doku.Error{StatusCode: 403, Message: "invalid signature"}

	err := f.pay.Generate(context.Background(), f.attempt)
	if err == nil {
		t.Fatal("kegagalan auth harus dikembalikan sebagai error untuk retry")
	}
	_, payStatus := f.status(t)
	if payStatus != "queued" {
		t.Fatalf("status harus queued lagi, dapat %s", payStatus)
	}
	var ext, body string
	if err := f.pool.QueryRow(context.Background(),
		"SELECT COALESCE(external_request_id, ''), COALESCE(request_body::text, '') FROM payment_attempts WHERE id = $1::uuid", f.attempt).
		Scan(&ext, &body); err != nil {
		t.Fatalf("baca attempt: %v", err)
	}
	if ext != "" || body != "" {
		t.Fatalf("identitas request harus dibersihkan sebelum retry: ext=%v body=%v", ext, body)
	}

	// Setelah konfigurasi diperbaiki, attempt queued dapat dibuatkan Checkout.
	f.gateway.createErr = nil
	if err := f.pay.Generate(context.Background(), f.attempt); err != nil {
		t.Fatalf("generate ulang: %v", err)
	}
	_, payStatus = f.status(t)
	if payStatus != "pending" {
		t.Fatalf("status harus pending setelah retry, dapat %s", payStatus)
	}
}
