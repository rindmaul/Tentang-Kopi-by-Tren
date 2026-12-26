// Package tableorder berisi aturan bisnis pesanan dari meja (scan QR).
//
// Pelanggan memindai QR di meja, memilih menu, lalu membayar dengan QRIS atau
// di kasir. Harga, ketersediaan item, dan nomor meja selalu ditentukan server;
// klien hanya mengirim pilihan. Semua uang adalah integer rupiah dan semua
// keputusan waktu memakai zona bisnis Asia/Jakarta.
//
// QRIS yang dipakai adalah QRIS statis kafe. Pelanggan mengetik nominal sendiri
// dan sistem tidak punya cara memeriksa uang yang masuk, jadi klaim "Saya sudah
// bayar" hanya memindahkan pesanan ke jalur cek kasir. Pesanan baru masuk ke
// barista setelah staf melihat uangnya di aplikasi merchant.
package tableorder

import (
	"errors"
	"time"
)

// Metode pembayaran yang boleh dipilih pelanggan.
const (
	MethodQRIS    = "qris"
	MethodCashier = "cashier"
)

// Status pesanan. Kolom paid_at terpisah: pesanan kasir yang sudah lunas dan
// pesanan QRIS yang sudah lunas sama-sama masuk antrean sebagai "queued".
const (
	// StatusAwaitingPayment: QRIS dipilih, pelanggan belum menekan "Saya sudah
	// bayar" atau kasir belum menemukan uangnya. Tampil di jalur Cek QRIS,
	// tidak di lajur barista.
	StatusAwaitingPayment = "awaiting_payment"
	// StatusAwaitingCashier: tampil di layar kasir sebagai "Belum bayar".
	StatusAwaitingCashier = "awaiting_cashier"
	// StatusPaymentReview: pelanggan menekan "Saya sudah bayar"; kasir perlu
	// mencocokkan nominalnya di aplikasi merchant.
	StatusPaymentReview = "payment_review"
	StatusQueued        = "queued"
	StatusPreparing     = "preparing"
	StatusDelivering    = "delivering"
	StatusCompleted     = "completed"
	StatusCancelled     = "cancelled"
	StatusExpired       = "expired"
)

// Keadaan pembayaran QRIS statis, diturunkan dari status dan waktu pesanan.
const (
	QRISUnpaid  = "unpaid"
	QRISClaimed = "claimed"
	QRISMissing = "missing"
	QRISPaid    = "paid"
	QRISClosed  = "closed"
)

// Provider pembayaran QRIS. Pesanan baru memakai DOKU Checkout; static hanya
// untuk baris lama yang dibuat sebelum perubahan ini.
const (
	ProviderDoku   = "doku"
	ProviderStatic = "static"
)

// Keadaan pembayaran QRIS DOKU Checkout.
const (
	DokuPreparing = "preparing"
	DokuPending   = "pending"
	DokuUnknown   = "unknown"
	DokuFailed    = "failed"
	DokuExpired   = "expired"
)

// Error domain yang dipetakan handler ke status HTTP.
var (
	ErrTableNotFound        = errors.New("meja tidak ditemukan atau tidak aktif")
	ErrOrderNotFound        = errors.New("pesanan tidak ditemukan")
	ErrOrderingDisabled     = errors.New("pemesanan dari meja sedang dinonaktifkan")
	ErrPaymentUnavailable   = errors.New("pembayaran QRIS belum tersedia")
	ErrPendingPaymentExists = errors.New("masih ada pesanan QRIS yang belum dibayar")
	ErrIdempotencyMismatch  = errors.New("idempotency key dipakai untuk payload berbeda")
	ErrIdempotencyKey       = errors.New("idempotency key tidak valid")
	ErrRateLimited          = errors.New("terlalu banyak pesanan dari meja atau sesi ini")
	ErrStaleVersion         = errors.New("data sudah berubah, muat ulang")
	ErrInvalidState         = errors.New("status pesanan tidak mengizinkan aksi ini")
	ErrTableNumberTaken     = errors.New("nomor meja sudah dipakai")
	ErrBadInput             = errors.New("input tidak valid")
)

// ClosedError berarti kedai sedang tutup. Jam buka hari ini ikut dibawa supaya
// klien bisa menampilkan jadwal tanpa panggilan tambahan.
type ClosedError struct {
	Open  string
	Close string
}

func (e *ClosedError) Error() string {
	if e.Open == "" {
		return "kedai tutup hari ini"
	}
	return "kedai tutup, buka " + e.Open + "-" + e.Close
}

// PriceChangedError berarti total menurut katalog saat ini berbeda dari total
// yang dilihat pelanggan. Total terbaru ikut dibawa.
type PriceChangedError struct{ Total int64 }

func (e *PriceChangedError) Error() string { return "harga berubah sejak menu dimuat" }

// FieldError adalah satu kesalahan validasi pada field request.
type FieldError struct {
	Field   string
	Message string
}

// ValidationError mengumpulkan semua kesalahan sekaligus supaya klien bisa
// menampilkan semuanya, bukan satu per percobaan.
type ValidationError struct{ Fields []FieldError }

func (e *ValidationError) Error() string {
	if len(e.Fields) == 0 {
		return "permintaan tidak valid"
	}
	return e.Fields[0].Field + ": " + e.Fields[0].Message
}

// Add menambahkan satu kesalahan field.
func (e *ValidationError) Add(field, message string) {
	e.Fields = append(e.Fields, FieldError{Field: field, Message: message})
}

// Table adalah satu meja yang dipasangi QR.
type Table struct {
	ID        string
	Number    int
	Area      string
	Token     string
	Active    bool
	CreatedAt time.Time
	UpdatedAt time.Time
}

// Label mengembalikan nama meja yang ditampilkan, mis. "Meja 07".
func (t Table) Label() string { return TableLabel(t.Number) }

// Item adalah potongan katalog yang dibutuhkan perhitungan harga.
type Item struct {
	ID         string
	Name       string
	CategoryID string
	Price      int64
	MaxPrice   *int64
	Active     bool
	// Serving adalah "iced", "hot", atau kosong, dari tag katalog.
	Serving string
}

// LineInput adalah satu baris pesanan yang dipilih pelanggan.
type LineInput struct {
	ItemID   string
	Quantity int
	AddOns   []string
	Note     string
}

// CreateInput adalah permintaan pembuatan pesanan.
type CreateInput struct {
	TableToken    string
	CustomerName  string
	PaymentMethod string
	ExpectedTotal int64
	Lines         []LineInput
}

// AddOn adalah satu tambahan pada baris pesanan, dengan harga saat dipesan.
type AddOn struct {
	ItemID string `json:"itemId"`
	Name   string `json:"name"`
	Price  int64  `json:"price"`
}

// Line adalah satu baris pesanan dengan harga yang sudah dihitung server.
type Line struct {
	ItemID    string
	Name      string
	Serving   string
	Quantity  int
	BasePrice int64
	UnitPrice int64
	LineTotal int64
	AddOns    []AddOn
	Note      string
}

// PaymentState adalah keadaan pembayaran QRIS untuk pelanggan dan staf. Untuk
// pesanan baru provider-nya "doku" (DOKU Checkout); "static" hanya untuk baris
// lama yang memakai QRIS statis kafe.
type PaymentState struct {
	// Provider adalah "doku" atau "static".
	Provider string
	// State salah satu konstanta QRIS* (static) atau Doku* / "paid" / "closed".
	State string
	// CheckoutURL adalah halaman pembayaran DOKU Checkout untuk pesanan yang
	// menunggu dibayar; kosong pada mode mock atau sebelum worker selesai.
	CheckoutURL string
	// QRContent adalah payload QRIS kafe; hanya diisi selama pesanan menunggu
	// dibayar pada provider static.
	QRContent    string
	MerchantName string
	// ExpiresAt adalah batas bayar; kosong setelah pelanggan pernah mengklaim.
	ExpiresAt *time.Time
	ClaimedAt *time.Time
	MissingAt *time.Time
	PaidAt    *time.Time
}

// Order adalah pesanan lengkap seperti yang dibaca pelanggan dan staf.
type Order struct {
	ID              string
	OrderNo         int
	BusinessDate    string
	TableNumber     int
	TableArea       string
	CustomerName    string
	PaymentMethod   string
	Status          string
	Total           int64
	Currency        string
	Lines           []Line
	Payment         *PaymentState
	PaymentDeadline *time.Time
	ClaimedAt       *time.Time
	MissingAt       *time.Time
	PaidAt          *time.Time
	PaidBy          string
	QueuedAt        *time.Time
	PreparingAt     *time.Time
	DeliveringAt    *time.Time
	CompletedAt     *time.Time
	CancelledAt     *time.Time
	CancelReason    string
	RefundRequired  bool
	RefundedAt      *time.Time
	RefundReference string
	Version         int
	CreatedAt       time.Time
	ServerTime      time.Time
}

// DisplayNo adalah nomor pesanan tiga digit yang dipanggil staf.
func (o Order) DisplayNo() string { return DisplayNumber(o.OrderNo) }

// Label adalah nama meja pesanan ini.
func (o Order) Label() string { return TableLabel(o.TableNumber) }
