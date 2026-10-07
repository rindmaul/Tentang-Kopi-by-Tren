// Package order berisi logika bisnis pembuatan pesanan dan pembayaran.
//
// Repository in-memory di sini hanya untuk menjalankan backend tanpa
// database. Ganti dengan implementasi database saat data perlu bertahan.
package order

// ErrInvalid menandai input pesanan yang tidak valid. Dipetakan ke 400.
type ErrInvalid struct{ Message string }

func (e *ErrInvalid) Error() string { return e.Message }

// ErrPayment menandai kegagalan saat menghubungi payment gateway.
// Dipetakan ke 502 supaya jelas itu bukan salah client.
type ErrPayment struct{ Err error }

func (e *ErrPayment) Error() string { return "payment gateway error" }
func (e *ErrPayment) Unwrap() error { return e.Err }

func invalid(msg string) error { return &ErrInvalid{Message: msg} }
