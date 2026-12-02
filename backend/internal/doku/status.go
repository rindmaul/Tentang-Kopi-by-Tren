package doku

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
)

// CheckStatus mengambil status transaksi terakhir dari DOKU.
//
// Catatan DOKU: panggil endpoint ini sekitar 60 detik setelah pembayaran
// selesai, bukan sebelum.
//
// Endpoint ini GET dengan invoice number di path, bukan POST dengan body seperti
// pada adaptor lama. Body GET tidak perlu Digest.
func (c *Client) CheckStatus(ctx context.Context, invoiceNo string) (*StatusResponse, error) {
	raw, err := c.do(ctx, "GET", pathVAStatus+url.PathEscape(invoiceNo), nil)
	if err != nil {
		return nil, err
	}
	var out StatusResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}
	return &out, nil
}
