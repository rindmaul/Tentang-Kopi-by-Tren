package tableorder_test

import (
	"context"
	"errors"
	"testing"

	"github.com/tentang-kopi/backend/internal/tableorder"
)

func TestQRISDokuMembuatAttemptDanMenggantikanQRISStatis(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	u.svc.QRISEnabled = true // DOKU aktif; QRIS statis legacy tidak boleh dipakai.

	info, err := u.svc.Info(ctx, u.meja.Token)
	if err != nil || !info.QRISEnabled {
		t.Fatalf("info QRIS: %+v %v", info, err)
	}

	order := u.pesan(t, tableorder.MethodQRIS)
	if order.Status != tableorder.StatusAwaitingPayment || order.Payment == nil {
		t.Fatalf("pesanan QRIS DOKU salah: %+v", order)
	}
	if order.Payment.Provider != tableorder.ProviderDoku ||
		order.Payment.State != tableorder.DokuPreparing ||
		order.Payment.CheckoutURL != "" || order.Payment.QRContent != "" {
		t.Fatalf("state awal QRIS DOKU salah: %+v", order.Payment)
	}
	if order.Payment.ExpiresAt == nil {
		t.Fatalf("batas bayar DOKU tidak diisi")
	}

	var (
		attemptID, merchantRef, status, product string
		amount                                  int64
	)
	if err := u.pool.QueryRow(ctx, `
		SELECT id::text, merchant_reference, amount, status, payment_product
		FROM payment_attempts WHERE table_order_id = $1::uuid`, order.ID).
		Scan(&attemptID, &merchantRef, &amount, &status, &product); err != nil {
		t.Fatalf("attempt DOKU: %v", err)
	}
	if merchantRef != "PAY-TO-20261128-001" || amount != 55_000 || status != "queued" || product != "doku_checkout_qris" {
		t.Fatalf("attempt salah: %s %d %s %s", merchantRef, amount, status, product)
	}
	if n := u.hitung(t, "SELECT count(*) FROM jobs WHERE kind = 'payment_generate' AND entity_id = $1::uuid", attemptID); n != 1 {
		t.Fatalf("job generate = %d, mau 1", n)
	}

	// Pesanan DOKU tidak boleh memakai jalur klaim "Saya sudah bayar".
	if _, err := u.svc.ClaimPayment(ctx, order.ID, u.sesi); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("klaim manual DOKU harus ditolak: %v", err)
	}

	// Pembatalan pelanggan mengakhiri attempt agar tidak direkonsiliasi terus.
	cancelled, err := u.svc.Cancel(ctx, order.ID, u.sesi)
	if err != nil || cancelled.Status != tableorder.StatusCancelled {
		t.Fatalf("batal: %+v %v", cancelled, err)
	}
	if got := u.hitung(t, "SELECT count(*) FROM payment_attempts WHERE id = $1::uuid AND status = 'expired'", attemptID); got != 1 {
		t.Fatalf("attempt tidak expired setelah batal")
	}
	if cancelled.Payment == nil || cancelled.Payment.Provider != tableorder.ProviderDoku ||
		cancelled.Payment.State != tableorder.QRISClosed {
		t.Fatalf("state setelah batal salah: %+v", cancelled.Payment)
	}
}

func TestQRISDokuTanpaGatewayHanyaKasir(t *testing.T) {
	u := baru(t)
	u.svc.QRIS = nil // tanpa DOKU dan tanpa QRIS statis
	info, err := u.svc.Info(context.Background(), u.meja.Token)
	if err != nil || info.QRISEnabled {
		t.Fatalf("QRIS harus nonaktif: %+v %v", info, err)
	}
	if _, err := u.svc.Create(context.Background(), u.sesi, u.kunci(), u.input(tableorder.MethodQRIS)); !errors.Is(err, tableorder.ErrPaymentUnavailable) {
		t.Fatalf("QRIS tanpa gateway harus ditolak: %v", err)
	}
}
