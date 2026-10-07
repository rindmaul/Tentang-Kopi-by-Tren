package doku

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// do mengirim request dengan header signature, timeout per context, dan
// pemetaan status HTTP non-2xx menjadi *Error.
func (c *Client) do(ctx context.Context, method, target string, body []byte) (*http.Response, error) {
	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, method, c.BaseURL+target, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Timestamp", time.Now().UTC().Format(time.RFC3339))
	req.Header.Set("X-Request-Id", NewRequestId())
	c.SetRequestHeaders(req, body)
	res, err := c.HTTP.Do(req)
	if err != nil {
		return nil, fmt.Errorf("call doku: %w", err)
	}
	if res.StatusCode >= 300 {
		return nil, readError(res)
	}
	return res, nil
}

// readError membaca body error DOKU lalu menutup respons.
func readError(res *http.Response) error {
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, maxErrorBody))
	var parsed errorResponse
	if err := json.Unmarshal(raw, &parsed); err == nil && len(parsed.Message) > 0 {
		return &Error{StatusCode: res.StatusCode, Message: parsed.Message[0]}
	}
	return &Error{StatusCode: res.StatusCode, Message: "doku request gagal"}
}
