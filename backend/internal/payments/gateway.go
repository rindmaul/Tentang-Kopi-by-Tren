// Package payments mendefinisikan antarmuka payment gateway.
//
// Implementasi DOKU ada di package doku. Package ini tidak boleh tahu
// tentang HTTP maupun header DOKU.
package payments

import (
	"context"
	"fmt"
)

// Charge adalah permintaan pembayaran yang sudah lengkap beserta nomornya.
//
// ItemNames sengaja tidak ada: DOKU Direct API VA tidak menerima baris item,
// hanya invoice number, nominal, dan masa berlaku.
type Charge struct {
	InvoiceNo string
	Amount    int64
	Channel   string
	Customer  *Customer
}

// Customer adalah data kontak untuk halaman pembayaran.
type Customer struct {
	Name  string
	Email string
	Phone string
}

// Result adalah hasil pembuatan invoice.
type Result struct {
	RedirectURL string
	ExpiresAt   string
	RequestID   string
}

// Status adalah status pembayaran yang sudah dinormalisasi.
type Status string

const (
	StatusPending  Status = "pending"
	StatusPaid     Status = "paid"
	StatusExpired  Status = "expired"
	StatusFailed   Status = "failed"
	StatusRefunded Status = "refunded"
	StatusUnknown  Status = "unknown"
)

// Gateway adalah kontrak untuk membuat pembayaran dan mengecek statusnya.
type Gateway interface {
	Charge(ctx context.Context, c Charge) (Result, error)
	Status(ctx context.Context, invoiceNo string) (Status, error)
}

// Disabled adalah gateway yang menolak semua permintaan.
//
// Dipakai saat DOKU_ENABLED=false supaya frontend dapat dijalankan dan diuji
// tanpa kredensial. Jangan hapus, jangan gagal diam-diam.
type Disabled struct{}

// Charge selalu gagal dengan pesan yang jelas.
func (Disabled) Charge(context.Context, Charge) (Result, error) {
	return Result{}, fmt.Errorf("payment gateway belum diaktifkan")
}

// Status selalu gagal; status tidak bisa diverifikasi tanpa gateway.
func (Disabled) Status(context.Context, string) (Status, error) {
	return StatusUnknown, fmt.Errorf("payment gateway belum diaktifkan")
}
