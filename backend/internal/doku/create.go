package doku

import (
	"context"
	"encoding/json"
	"fmt"
)

// CreateInvoice membuat virtual account DOKU dan mengembalikan URL redirect.
//
// Nominal dikirim dalam rupiah bulat; DOKU menambahkan desimal sendiri pada
// respons, jadi jangan mengirim string.
func (c *Client) CreateInvoice(ctx context.Context, req PaymentRequest) (*PaymentResponse, error) {
	body, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}
	raw, err := c.do(ctx, "POST", pathCreateVA, body)
	if err != nil {
		return nil, err
	}
	var out PaymentResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}
	if out.RedirectURL == "" {
		return nil, &Error{StatusCode: 200, Message: "doku tidak mengembalikan redirect_url"}
	}
	return &out, nil
}
