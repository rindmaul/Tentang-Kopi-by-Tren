package doku

import (
	"context"
	"strings"

	"github.com/tentang-kopi/backend/internal/payments"
)

// Gateway mengadaptasi Client DOKU ke kontrak payments.Gateway.
type Gateway struct{ client *Client }

// NewGateway membungkus Client menjadi payments.Gateway.
func NewGateway(client *Client) *Gateway { return &Gateway{client: client} }

// Charge membuat invoice DOKU dari Charge generik.
//
// Nominal dikirim dalam rupiah bulat; DOKU menambahkan desimal sendiri pada
// respons, jadi jangan mengirim string.
func (g *Gateway) Charge(ctx context.Context, c payments.Charge) (payments.Result, error) {
	req := PaymentRequest{Order: Order{
		ID:       c.InvoiceNo,
		Amount:   c.Amount,
		Items:    itemsFor(c),
		Customer: customerFor(c),
	}}
	res, err := g.client.CreateInvoice(ctx, req)
	if err != nil {
		return payments.Result{}, err
	}
	out := payments.Result{RedirectURL: res.RedirectURL}
	if res.AdditionalInfo != nil {
		out.ExpiresAt = res.AdditionalInfo.ExpireDate
	}
	return out, nil
}

// Status menerjemahkan status DOKU terakhir menjadi status internal.
func (g *Gateway) Status(ctx context.Context, invoiceNo string) (payments.Status, error) {
	res, err := g.client.CheckStatus(ctx, invoiceNo)
	if err != nil {
		return payments.StatusUnknown, err
	}
	return FromDokuStatus(latestStatus(res)), nil
}

// latestStatus membaca status transaksi terakhir dari respons check status.
// VA memakai virtualAccountData, Direct Debit dan e-wallet memakai transaction.
func latestStatus(res *StatusResponse) string {
	if res == nil || res.Data == nil {
		return ""
	}
	if t := res.Data.Transaction; t != nil {
		return t.Status
	}
	return ""
}

func customerFor(c payments.Charge) *Customer {
	if c.Customer == nil {
		return nil
	}
	return &Customer{FirstName: c.Customer.Name, Email: c.Customer.Email, Phone: c.Customer.Phone}
}

func itemsFor(c payments.Charge) []Item {
	out := make([]Item, 0, len(c.ItemNames))
	for _, name := range c.ItemNames {
		out = append(out, Item{Name: name, Quantity: 1})
	}
	return out
}

// FromDokuStatus memetakan kode status DOKU ke status internal.
//
// Kode: 00 sukses, 01 initiate, 02 paying, 03 pending, 04 refunded,
// 05 canceled, 06 failed, 07 not found.
func FromDokuStatus(code string) payments.Status {
	switch strings.TrimSpace(code) {
	case DokuStatusSuccess:
		return payments.StatusPaid
	case DokuStatusPending, "01", "02":
		return payments.StatusPending
	case DokuStatusFailed, "05":
		return payments.StatusFailed
	default:
		return payments.StatusUnknown
	}
}
