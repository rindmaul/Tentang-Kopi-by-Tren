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
//
// Body respons dibaca di dalam fungsi ini, sebelum cancel() berjalan. Kalau
// respons dikembalikan ke caller, context sudah dibatalkan dan reader-nya
// gagal dengan "context canceled".
func (c *Client) do(ctx context.Context, method, target string, body []byte) ([]byte, error) {
	return c.doWithRequestID(ctx, method, target, body, NewRequestId())
}

// doWithRequestID sama dengan do, tetapi Request-Id ditentukan pemanggil.
//
// Checkout memakai Request-Id yang sudah disimpan bersama request body agar
// retry/korelasi dapat ditelusuri. Request-Id kosong akan dibuat baru.
func (c *Client) doWithRequestID(ctx context.Context, method, target string, body []byte, requestID string) ([]byte, error) {
	if requestID == "" {
		requestID = NewRequestId()
	}
	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, method, c.BaseURL+target, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	// Header non-SNAP tidak berawalan X-. DOKU menolak request yang memakai
	// X-Timestamp dan X-Request-Id.
	req.Header.Set("Request-Timestamp", time.Now().UTC().Format(time.RFC3339))
	req.Header.Set("Request-Id", requestID)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	c.SetRequestHeaders(req, body)
	res, err := c.HTTP.Do(req)
	if err != nil {
		return nil, fmt.Errorf("call doku: %w", err)
	}
	if res.StatusCode >= 300 {
		return nil, readError(res)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxResponseBody))
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}
	return raw, nil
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
