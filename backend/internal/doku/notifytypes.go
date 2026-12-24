package doku

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// wib adalah zona waktu yang dipakai DOKU pada expired_date dan created_date.
//
// DOKU mengirim waktu dalam WIB (UTC+7), bukan UTC. Menganggapnya UTC membuat
// masa berlaku VA bergeser tujuh jam.
var wib = time.FixedZone("WIB", 7*60*60)

// StatusResponse adalah respons Check Status DOKU non-SNAP.
//
// HTTP Notification memakai skema yang sama persis, jadi type ini juga dipakai
// untuk notifikasi lewat alias Notification. Field tidak dideklarasikan ketat:
// DOKU menyatakan field baru bisa ditambahkan kapan saja.
type StatusResponse struct {
	Order              OrderStatus          `json:"order"`
	Transaction        Transaction          `json:"transaction"`
	Service            ServiceID            `json:"service"`
	Acquirer           ServiceID            `json:"acquirer"`
	Channel            ServiceID            `json:"channel"`
	VirtualAccountInfo VirtualAccountStatus `json:"virtual_account_info"`
}

// Notification adalah payload HTTP Notification DOKU.
type Notification = StatusResponse

// ServiceID adalah pembungkus {"id": ...} untuk service, acquirer, dan channel.
type ServiceID struct {
	ID string `json:"id"`
}

// OrderStatus adalah order pada respons dan notifikasi DOKU.
//
// Field identitasnya `invoice_number`, bukan `id`. Versi lama memakai `id` dan
// membuat notifikasi tidak pernah menemukan order.
type OrderStatus struct {
	InvoiceNumber string `json:"invoice_number"`
	Amount        Amount `json:"amount"`
	// Status dan Date mulai dikirim pada respons/notifikasi Checkout.
	Status string `json:"status,omitempty"`
	Date   string `json:"date,omitempty"`
}

// Transaction adalah status transaksi terakhir beserta waktu completion.
type Transaction struct {
	Status            string `json:"status"`
	Date              string `json:"date"`
	OriginalRequestID string `json:"original_request_id"`
}

// VirtualAccountStatus adalah detail virtual account pada respons dan
// notifikasi.
type VirtualAccountStatus struct {
	VirtualAccountNumber string `json:"virtual_account_number"`
	CreatedDate          string `json:"created_date"`
	ExpiredDate          string `json:"expired_date"`
	ReusableStatus       bool   `json:"reusable_status"`
}

// ExpiresAt mengubah expired_date DOKU menjadi RFC3339 UTC.
//
// Mengembalikan string kosong kalau DOKU tidak mengirimnya atau formatnya tidak
// dikenali, supaya pemanggil memakai expiry miliknya sendiri.
func (v VirtualAccountStatus) ExpiresAt() string {
	return expiresAt(v.ExpiredDate)
}

// expired_date VA dan Checkout sama-sama memakai WIB.
func expiresAt(value string) string {
	if value == "" {
		return ""
	}
	t, err := time.ParseInLocation("20060102150405", value, wib)
	if err != nil {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

// Status transaksi DOKU non-SNAP.
//
// Penting: nilai ini adalah kata, bukan kode numerik. Kode numerik "00".."07"
// milik skema lain dan tidak boleh dipakai di sini.
const (
	DokuStatusPending  = "PENDING"
	DokuStatusSuccess  = "SUCCESS"
	DokuStatusFailed   = "FAILED"
	DokuStatusExpired  = "EXPIRED"
	DokuStatusRefunded = "REFUNDED"
	DokuStatusTimeout  = "TIMEOUT"
	DokuStatusRedirect = "REDIRECT"
)

// Amount adalah nominal rupiah dari DOKU.
//
// DOKU tidak konsisten: sebagian channel mengirim angka (`150000`), sebagian
// mengirim string dengan desimal (`"150000.00"`). Keduanya harus diterima;
// kalau tidak, satu payload yang tidak dikenali dikira gagal parse dan order
// menggantung selamanya.
type Amount int64

// UnmarshalJSON menerima angka maupun string, dengan atau tanpa desimal.
func (a *Amount) UnmarshalJSON(raw []byte) error {
	s := strings.TrimSpace(string(raw))
	if strings.HasPrefix(s, `"`) {
		if err := json.Unmarshal(raw, &s); err != nil {
			return err
		}
		s = strings.TrimSpace(s)
	}
	if s == "" || s == "null" {
		*a = 0
		return nil
	}
	if whole, fraction, ok := strings.Cut(s, "."); ok {
		if fraction == "" || strings.Trim(fraction, "0") != "" {
			return fmt.Errorf("nominal rupiah tidak boleh memiliki pecahan")
		}
		s = whole
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil || n < 0 {
		return fmt.Errorf("nominal rupiah tidak valid")
	}
	*a = Amount(n)
	return nil
}

// MarshalJSON selalu menulis angka, supaya signature stabil saat request
// di-marshal ulang.
func (a Amount) MarshalJSON() ([]byte, error) { return json.Marshal(int64(a)) }

// Ack adalah balasan notifikasi. DOKU hanya butuh HTTP 200, body opsional.
type Ack struct {
	ResponseCode    string `json:"responseCode"`
	ResponseMessage string `json:"responseMessage"`
}
