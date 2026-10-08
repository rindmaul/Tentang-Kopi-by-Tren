package doku

import (
	"context"
	"strings"
	"time"

	"github.com/tentang-kopi/backend/internal/payments"
)

// defaultVAExpiry adalah masa berlaku VA yang dipakai saat tidak ada
// konfigurasi. DOKU menerima maksimum 24 jam untuk virtual account.
const defaultVAExpiry = 24 * time.Hour

// Gateway mengadaptasi Client DOKU ke kontrak payments.Gateway.
type Gateway struct {
	client *Client
	expiry time.Duration
}

// NewGateway membungkus Client menjadi payments.Gateway.
//
// expiry adalah masa berlaku virtual account. Nol atau negatif memakai
// defaultVAExpiry.
func NewGateway(client *Client, expiry time.Duration) *Gateway {
	if expiry <= 0 {
		expiry = defaultVAExpiry
	}
	return &Gateway{client: client, expiry: expiry}
}

// Charge membuat virtual account DOKU dari Charge generik.
//
// Nominal dikirim dalam rupiah bulat; DOKU menambahkan desimal sendiri pada
// respons, jadi jangan mengirim string.
func (g *Gateway) Charge(ctx context.Context, c payments.Charge) (payments.Result, error) {
	req := PaymentRequest{
		Order: Order{
			InvoiceNumber: c.InvoiceNo,
			Amount:        c.Amount,
		},
		VirtualAccountInfo: VirtualAccountInfo{
			// DOKU expresses masa berlaku dalam menit, bukan jam.
			ExpiredTime: int(g.expiry.Minutes()),
			Info1:       "Tentang Kopi by TREN",
		},
		Customer: customerFor(c.Customer),
	}
	res, err := g.client.CreateInvoice(ctx, req)
	if err != nil {
		return payments.Result{}, err
	}
	return payments.Result{RedirectURL: res.RedirectURL}, nil
}

// Status menerjemahkan status DOKU terakhir menjadi status internal.
func (g *Gateway) Status(ctx context.Context, invoiceNo string) (payments.Status, error) {
	res, err := g.client.CheckStatus(ctx, invoiceNo)
	if err != nil {
		return payments.StatusUnknown, err
	}
	return FromDokuStatus(latestStatus(res)), nil
}

// Expiry mengembalikan masa berlaku VA yang benar-benar dipakai DOKU, dalam
// RFC3339 UTC.
//
// Gateway non-SNAP tidak mengembalikan masa berlaku saat create, jadi nilainya
// baru diketahui dari expired_date pada Check Status atau notifikasi. String
// kosong berarti belum diketahui.
func (g *Gateway) Expiry(ctx context.Context, invoiceNo string) string {
	res, err := g.client.CheckStatus(ctx, invoiceNo)
	if err != nil {
		return ""
	}
	return res.VirtualAccountInfo.ExpiresAt()
}

// latestStatus membaca status transaksi terakhir dari respons check status.
//
// VA memakai transaction.status dengan nilai kata, sama seperti notifikasi.
func latestStatus(res *StatusResponse) string {
	if res == nil {
		return ""
	}
	return res.Transaction.Status
}

func customerFor(c *payments.Customer) *Customer {
	if c == nil {
		return nil
	}
	return &Customer{Name: c.Name, Email: c.Email}
}

// FromDokuStatus memetakan transaction.status DOKU ke status internal.
//
// Nilai DOKU adalah kata, bukan kode numerik: PENDING, SUCCESS, FAILED,
// EXPIRED, REFUNDED, TIMEOUT, dan REDIRECT. TIMEOUT dan REDIRECT belum final
// jadi keduanya dipetakan ke pending, bukan failed.
func FromDokuStatus(status string) payments.Status {
	switch strings.ToUpper(strings.TrimSpace(status)) {
	case DokuStatusSuccess:
		return payments.StatusPaid
	case DokuStatusPending, DokuStatusTimeout, DokuStatusRedirect:
		return payments.StatusPending
	case DokuStatusExpired:
		return payments.StatusExpired
	case DokuStatusFailed:
		return payments.StatusFailed
	case DokuStatusRefunded:
		return payments.StatusRefunded
	default:
		return payments.StatusUnknown
	}
}
