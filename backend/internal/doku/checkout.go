package doku

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"
)

// CreateCheckout membuat halaman DOKU Checkout dan mengembalikan payment.url.
//
// Request body dikirim persis seperti yang sudah disimpan pemanggil (body
// mentah), sehingga Request-Id dan isi yang ditandatangani konsisten dengan
// audit attempt. Request-Id kosong akan dibuat baru oleh client.
//
// Method ini dipakai untuk QRIS-only Checkout; validasi memastikan respons
// menunjuk ke DOKU, nominal/invoice tidak berbeda bila dikirim, dan tidak ada
// metode pembayaran lain yang ikut dikembalikan.
func (c *Client) CreateCheckout(ctx context.Context, requestID string, body []byte) (*CheckoutResult, error) {
	var req struct {
		Order struct {
			InvoiceNumber string `json:"invoice_number"`
			Amount        Amount `json:"amount"`
		} `json:"order"`
	}
	if err := json.Unmarshal(body, &req); err != nil {
		return nil, fmt.Errorf("decode checkout request: %w", err)
	}

	raw, err := c.doWithRequestID(ctx, "POST", pathCheckout, body, requestID)
	if err != nil {
		return nil, err
	}
	var out CheckoutResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("decode checkout response: %w", err)
	}
	res := &out.Response
	if strings.TrimSpace(res.Payment.URL) == "" {
		return nil, &Error{StatusCode: 200, Message: "doku tidak mengembalikan payment.url"}
	}
	if res.Order.InvoiceNumber != "" && req.Order.InvoiceNumber != "" && res.Order.InvoiceNumber != req.Order.InvoiceNumber {
		return nil, &Error{StatusCode: 200, Message: "invoice_number respons DOKU tidak cocok"}
	}
	if req.Order.Amount > 0 && res.Order.Amount > 0 && res.Order.Amount != req.Order.Amount {
		return nil, &Error{StatusCode: 200, Message: "nominal respons DOKU tidak cocok"}
	}
	for _, method := range res.Payment.Methods {
		if method != "QRIS" {
			return nil, &Error{StatusCode: 200, Message: "metode pembayaran respons DOKU bukan QRIS"}
		}
	}

	u, err := url.Parse(res.Payment.URL)
	if err != nil || u.Scheme != "https" || u.User != nil || (u.Hostname() != "doku.com" && !strings.HasSuffix(u.Hostname(), ".doku.com")) {
		return nil, &Error{StatusCode: 200, Message: "URL checkout DOKU tidak valid"}
	}
	return res, nil
}
