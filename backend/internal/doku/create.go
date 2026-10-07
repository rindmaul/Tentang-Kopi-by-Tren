package doku

import (
	"context"
	"encoding/json"
	"fmt"
)

// CreateInvoice membuat invoice pembayaran dan mengembalikan URL redirect.
//
// Nominal dikirim dalam rupiah bulat; DOKU menambahkan desimal sendiri pada
// respons, jadi jangan mengirim string.
func (c *Client) CreateInvoice(ctx context.Context, req PaymentRequest) (*PaymentResponse, error) {
	body, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}
	res, err := c.do(ctx, "POST", pathCreateVA, body)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	var out PaymentResponse
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}
	return &out, nil
}
