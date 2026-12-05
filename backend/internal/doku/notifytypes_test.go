package doku

import (
	"encoding/json"
	"strings"
	"testing"
)

// Fixture ini disalin dari dokumentasi resmi DOKU untuk notifikasi
// Virtual Account BCA yang sukses. Bentuk field di sini adalah kontrak dengan
// DOKU: kalau bentuknya berubah, test ini harus gagal.
//
// https://developers.doku.com/get-started-with-doku-api/check-status-api/non-snap
const vaBCASuccessFixture = `{
    "service": { "id": "VIRTUAL_ACCOUNT" },
    "acquirer": { "id": "BCA" },
    "channel": { "id": "VIRTUAL_ACCOUNT_BCA" },
    "transaction": {
        "status": "SUCCESS",
        "date": "2021-01-27T03:24:23Z",
        "original_request_id": "15022aab-444f-4b04-afa8-ddfce89432ec"
    },
    "order": {
        "invoice_number": "INV-20210124-0001",
        "amount": 150000
    },
    "virtual_account_info": {
        "virtual_account_number": "1900600000000046"
    },
    "virtual_account_payment": {
        "identifer": [{ "name": "REQUEST_ID", "value": "7892931" }]
    }
}`

// TestParsesOfficialVANotification memastikan payload notifikasi resmi DOKU
// terbaca pada field yang dipakai aplikasi.
//
// Ini test yang menangkap K4: struct lama membaca order.id dan payment.status,
// sedangkan DOKU mengirim order.invoice_number dan transaction.status. Dengan
// struct lama, notifikasi selalu terlihat seperti order yang tidak dikenal dan
// status pesanan tidak pernah berubah.
func TestParsesOfficialVANotification(t *testing.T) {
	var n Notification
	if err := json.Unmarshal([]byte(vaBCASuccessFixture), &n); err != nil {
		t.Fatalf("fixture resmi harus bisa di-parse: %v", err)
	}
	if n.Order.InvoiceNumber != "INV-20210124-0001" {
		t.Fatalf("invoice number salah: %q", n.Order.InvoiceNumber)
	}
	if n.Order.Amount != 150000 {
		t.Fatalf("nominal salah: %d", n.Order.Amount)
	}
	if n.Transaction.Status != DokuStatusSuccess {
		t.Fatalf("status transaksi salah: %q", n.Transaction.Status)
	}
	if n.Channel.ID != "VIRTUAL_ACCOUNT_BCA" {
		t.Fatalf("channel salah: %q", n.Channel.ID)
	}
	if FromDokuStatus(n.Transaction.Status) != "paid" {
		t.Fatalf("SUCCESS harus jadi paid")
	}
}

// TestParsesOfficialVANotificationExpiring memakai fixture BNI resmi yang
// punya expired_date.
func TestParsesOfficialVANotificationExpiring(t *testing.T) {
	const f = `{
        "order": { "invoice_number": "INV-1649674900", "amount": 20000 },
        "transaction": { "status": "SUCCESS", "date": "2022-04-11T11:30:01Z" },
        "virtual_account_info": {
            "virtual_account_number": "8803300000000388",
            "created_date": "20220411183001",
            "expired_date": "20220411190140",
            "reusable_status": false
        }
    }`
	var n Notification
	if err := json.Unmarshal([]byte(f), &n); err != nil {
		t.Fatalf("parse: %v", err)
	}
	if n.VirtualAccountInfo.ExpiredDate != "20220411190140" {
		t.Fatalf("expired_date salah: %q", n.VirtualAccountInfo.ExpiredDate)
	}
}

// TestExpiredDateIsWIB memastikan expired_date dibaca sebagai WIB, bukan UTC.
//
// Fixture: pembayaran pada 11:30:01Z dengan VA dibuat 18:30:01 WIB. Kalau
// expired_date dibaca sebagai UTC, masa berlaku bergeser tujuh jam ke depan.
func TestExpiredDateIsWIB(t *testing.T) {
	v := VirtualAccountStatus{ExpiredDate: "20220411190140"}
	// 19:01:40 WIB = 12:01:40 UTC.
	if got := v.ExpiresAt(); got != "2022-04-11T12:01:40Z" {
		t.Fatalf("expiry harus 12:01:40Z, dapat %q", got)
	}
	if got := (VirtualAccountStatus{}).ExpiresAt(); got != "" {
		t.Fatalf("expired_date kosong harus jadi string kosong, dapat %q", got)
	}
	if got := (VirtualAccountStatus{ExpiredDate: "bukan tanggal"}).ExpiresAt(); got != "" {
		t.Fatalf("tanggal rusak harus jadi string kosong, dapat %q", got)
	}
}

// TestAmountAcceptsBothFormats memastikan nominal DOKU diterima baik sebagai
// angka maupun string dengan desimal.
//
// DOKU tidak konsisten antar channel. Kalau hanya satu format yang diterima,
// notifikasi pembayaran yang sah gagal parse dan order menggantung selamanya.
func TestAmountAcceptsBothFormats(t *testing.T) {
	cases := map[string]Amount{
		`{"amount":150000}`:         150000,
		`{"amount":"150000.00"}`:    150000,
		`{"amount":"150000"}`:       150000,
		`{"amount":1.00}`:           1,
		`{"amount":null}`:           0,
		`{"amount":""}`:             0,
		`{"amount":"  20000.00  "}`: 20000,
		`{"amount":"not-a-number"}`: 0, // akan diuji terpisah
	}
	for raw, want := range cases {
		if raw == `{"amount":"not-a-number"}` {
			continue
		}
		var got struct {
			Amount Amount `json:"amount"`
		}
		if err := json.Unmarshal([]byte(raw), &got); err != nil {
			t.Errorf("%s: parse gagal: %v", raw, err)
			continue
		}
		if got.Amount != want {
			t.Errorf("%s: harap %d, dapat %d", raw, want, got.Amount)
		}
	}
	// Nilai yang benar-benar bukan nominal harus tetap jadi error supaya data
	// rusak ketahuan, bukan diam-diam jadi nol.
	var bad struct {
		Amount Amount `json:"amount"`
	}
	if err := json.Unmarshal([]byte(`{"amount":"not-a-number"}`), &bad); err == nil {
		t.Fatal("nominal tidak valid harus jadi error")
	}
}

// TestPaymentRequestShape memastikan body create memakai field non-SNAP.
func TestPaymentRequestShape(t *testing.T) {
	req := PaymentRequest{
		Order:              Order{InvoiceNumber: "INV-1", Amount: 20000},
		VirtualAccountInfo: VirtualAccountInfo{ExpiredTime: 1440, Info1: "Tentang Kopi"},
		Customer:           &Customer{Name: "Rani", Email: "rani@example.com"},
	}
	raw, err := json.Marshal(req)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	got := string(raw)
	for _, want := range []string{
		`"invoice_number":"INV-1"`,
		`"amount":20000`,
		`"expired_time":1440`,
		`"reusable_status":false`,
		`"name":"Rani"`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("body harus mengandung %s, dapat %s", want, got)
		}
	}
	// Field ini milik halaman pembayaran, DOKU VA tidak menerimanya.
	for _, unwanted := range []string{`"id":`, `"items"`, `"payment"`, `first_name`} {
		if strings.Contains(got, unwanted) {
			t.Errorf("body tidak boleh mengandung %s: %s", unwanted, got)
		}
	}
}
