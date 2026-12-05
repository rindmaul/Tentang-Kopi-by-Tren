package model

// Status adalah status pembayaran DOKU yang sudah dinormalisasi.
type Status string

const (
	StatusPending  Status = "pending"
	StatusPaid     Status = "paid"
	StatusExpired  Status = "expired"
	StatusFailed   Status = "failed"
	StatusCanceled Status = "canceled"
	StatusRefunded Status = "refunded"
)

// OrderItem adalah satu baris pesanan. Harga disimpan dari katalog server,
// bukan dari nilai yang dikirim client.
type OrderItem struct {
	MenuID    string `json:"menuId"`
	Qty       int    `json:"qty"`
	UnitPrice int64  `json:"unitPrice"`
}

// Order adalah pesanan yang dibuat lewat endpoint order.
type Order struct {
	ID         string      `json:"id"`
	Items      []OrderItem `json:"items"`
	Total      int64       `json:"total"`
	Status     Status      `json:"status"`
	Channel    string      `json:"channel"`
	InvoiceNo  string      `json:"invoiceNumber"`
	ExpiryAt   string      `json:"expiresAt"`
	CreatedAt  string      `json:"createdAt"`
	PaidAt     *string     `json:"paidAt,omitempty"`
	DokuReqID  string      `json:"dokuRequestId,omitempty"`
	PaymentURL string      `json:"-"`
}

// CreateOrderRequest adalah body POST /v1/orders.
//
// Client hanya mengirim katalog id dan jumlah. Server menghitung ulang total
// dari sumber katalog. Field opsional contact dipakai untuk keperluan
// notifikasi DOKU dan tidak wajib diisi.
type CreateOrderRequest struct {
	Items   []OrderItem `json:"items"`
	Contact *Contact    `json:"contact,omitempty"`
	Channel string      `json:"channel,omitempty"`
}

// Contact menyimpan kontak pelanggan. Tidak ada akun, tidak ada kata sandi.
type Contact struct {
	Name  string `json:"name,omitempty"`
	Email string `json:"email,omitempty"`
	Phone string `json:"phone,omitempty"`
}

// CreateOrderResponse mengembalikan invoice dan instruksi pembayaran.
type CreateOrderResponse struct {
	Order      Order  `json:"order"`
	PaymentURL string `json:"paymentUrl,omitempty"`
	ExpiresAt  string `json:"expiresAt"`
	Channel    string `json:"channel"`
}
