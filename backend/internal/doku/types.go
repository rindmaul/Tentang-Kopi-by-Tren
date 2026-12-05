package doku

// PaymentRequest adalah body POST /doku-virtual-account/v2/payment-code.
//
// Bentuk ini khusus DOKU Direct API non-SNAP. Field `id`, `items`, dan
// `payment` milik halaman pembayaran dan DOKU VA tidak menerimanya.
type PaymentRequest struct {
	Order              Order              `json:"order"`
	VirtualAccountInfo VirtualAccountInfo `json:"virtual_account_info"`
	Customer           *Customer          `json:"customer,omitempty"`
}

// Order adalah order pada body non-SNAP.
//
// Field identitasnya `invoice_number`. Versi lama memakai `id`, dan DOKU
// membalas dengan order yang tidak ditemukan karena kunci itu salah.
type Order struct {
	InvoiceNumber string `json:"invoice_number"`
	Amount        int64  `json:"amount"`
}

// VirtualAccountInfo mengatur masa berlaku dan teks yang tampil di atas nominal VA.
//
// ExpiredTime dalam **menit**, bukan jam. Salah satuan di sini membuat VA
// berlaku 60x lebih lama atau lebih singkat dari yang diinginkan.
type VirtualAccountInfo struct {
	ExpiredTime    int    `json:"expired_time"`
	ReusableStatus bool   `json:"reusable_status"`
	Info1          string `json:"info1,omitempty"`
	Info2          string `json:"info2,omitempty"`
	Info3          string `json:"info3,omitempty"`
}

// Customer untuk non-SNAP hanya menerima nama dan email. Field first_name,
// last_name, dan phone milik halaman pembayaran.
type Customer struct {
	Name  string `json:"name,omitempty"`
	Email string `json:"email,omitempty"`
}

// PaymentResponse adalah respons create payment code.
//
// DOKU hanya mengembalikan redirect_url. Tidak ada additional_info.expire_date
// seperti pada SNAP, jadi masa berlaku berasal dari expired_time yang kita kirim.
type PaymentResponse struct {
	RedirectURL string `json:"redirect_url"`
}
