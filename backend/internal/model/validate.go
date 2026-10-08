package model

import (
	"errors"
	"fmt"
)

// Validate memeriksa bentuk request sebelum menyentuh katalog.
//
// Aturan: items wajib, qty minimal 1, channel hanya dari daftar tertutup.
func (r *CreateOrderRequest) Validate() error {
	if len(r.Items) == 0 {
		return errors.New("pesanan harus berisi minimal satu item")
	}
	if len(r.Items) > 50 {
		return errors.New("maksimal 50 item per pesanan")
	}
	seen := map[string]bool{}
	for _, it := range r.Items {
		if it.MenuID == "" {
			return errors.New("menuId tidak boleh kosong")
		}
		if it.Qty < 1 || it.Qty > 99 {
			return fmt.Errorf("qty %s harus antara 1 dan 99", it.MenuID)
		}
		if seen[it.MenuID] {
			return fmt.Errorf("menuId %s duplikat", it.MenuID)
		}
		seen[it.MenuID] = true
	}
	if r.Channel == "" {
		return nil
	}
	// Hanya va yang punya adapter. qris, ewallet, dan card dulu diterima di
	// sini lalu dikirim sebagai VA, jadi client ducked payment yang salah.
	// Tambahkan channel hanya ketika gateway-nya benar-benar ada.
	allowed := map[string]bool{"va": true}
	if !allowed[r.Channel] {
		return fmt.Errorf("channel belum didukung: %s", r.Channel)
	}
	return nil
}
