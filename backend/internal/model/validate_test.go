// Package model menguji validasi request pesanan.
package model

import "testing"

// TestValidateChannels memastikan hanya channel yang ada adapternya yang
// diterima.
//
// DOKU Direct API yang dipakai sekarang hanya punya adapter virtual account.
// Menerima qris, ewallet, atau card berarti customer diarahkan ke metode
// pembayaran yang salah.
func TestValidateChannels(t *testing.T) {
	items := []OrderItem{{MenuID: "kopi-dingin-americano", Qty: 1}}
	for _, channel := range []string{"", "va"} {
		req := CreateOrderRequest{Items: items, Channel: channel}
		if err := req.Validate(); err != nil {
			t.Errorf("channel %q harus diterima: %v", channel, err)
		}
	}
	for _, channel := range []string{"qris", "ewallet", "card", "tunai", "VA"} {
		req := CreateOrderRequest{Items: items, Channel: channel}
		if err := req.Validate(); err == nil {
			t.Errorf("channel %q harus ditolak", channel)
		}
	}
}

// TestValidateItems menjaga batas item dan qty.
func TestValidateItems(t *testing.T) {
	cases := []struct {
		name  string
		items []OrderItem
		ok    bool
	}{
		{"kosong", nil, false},
		{"tanpa menuId", []OrderItem{{Qty: 1}}, false},
		{"qty nol", []OrderItem{{MenuID: "a", Qty: 0}}, false},
		{"qty lebih dari 99", []OrderItem{{MenuID: "a", Qty: 100}}, false},
		{"duplikat", []OrderItem{{MenuID: "a", Qty: 1}, {MenuID: "a", Qty: 2}}, false},
		{"valid", []OrderItem{{MenuID: "a", Qty: 1}}, true},
	}
	for _, c := range cases {
		req := CreateOrderRequest{Items: c.items}
		err := req.Validate()
		if c.ok && err != nil {
			t.Errorf("%s: harus valid, dapat %v", c.name, err)
		}
		if !c.ok && err == nil {
			t.Errorf("%s: harus ditolak", c.name)
		}
	}
}

// TestValidateMaxItems memastikan tidak ada pesanan dengan lebih dari 50 item.
func TestValidateMaxItems(t *testing.T) {
	items := make([]OrderItem, 51)
	for i := range items {
		items[i] = OrderItem{MenuID: string(rune('a' + i%26)), Qty: 1}
	}
	// Buat id unik supaya tidak kena aturan duplikat lebih dulu.
	for i := range items {
		items[i].MenuID = "menu-" + itoa(i)
	}
	if err := (&CreateOrderRequest{Items: items}).Validate(); err == nil {
		t.Fatal("lebih dari 50 item harus ditolak")
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b []byte
	for n > 0 {
		b = append([]byte{byte('0' + n%10)}, b...)
		n /= 10
	}
	return string(b)
}
