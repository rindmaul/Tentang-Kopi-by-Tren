package doku

import (
	"context"
	"encoding/json"
	"fmt"
)

// CheckStatus mengambil status transaksi terakhir dari DOKU.
//
// Catatan DOKU: panggil endpoint ini sekitar 60 detik setelah pembayaran
// selesai, bukan sebelum.
func (c *Client) CheckStatus(ctx context.Context, invoiceNo string) (*StatusResponse, error) {
	body, err := json.Marshal(map[string]any{
		"order": map[string]string{"invoice_number": invoiceNo},
	})
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}
	res, err := c.do(ctx, "POST", pathVAStatus, body)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	var out StatusResponse
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}
	return &out, nil
}
