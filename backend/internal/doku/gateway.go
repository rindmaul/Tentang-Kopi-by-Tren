package doku

import (
	"context"
	"fmt"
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
	ReturnURL       string
	NotificationURL string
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

// Charge memilih adapter sesuai channel yang diminta pelanggan.
//
// Nominal dikirim dalam rupiah bulat; DOKU menambahkan desimal sendiri pada
// respons, jadi jangan mengirim string.
func (g *Gateway) Charge(ctx context.Context, c payments.Charge) (payments.Result, error) {
	switch c.Channel {
	case "doku_wallet":
		return g.chargeWallet(ctx, c)
	case "", "va":
	default:
		return payments.Result{}, fmt.Errorf("channel belum didukung: %s", c.Channel)
	}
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

func customerFor(c *payments.Customer) *Customer {
	if c == nil {
		return nil
	}
	return &Customer{Name: c.Name, Email: c.Email}
}
