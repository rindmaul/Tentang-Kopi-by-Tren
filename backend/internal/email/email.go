// Package email mengirim notifikasi transaksional dan mencatat statusnya.
//
// Pengiriman nyata memakai Resend; development memakai capture yang menulis
// file JSON. Dispatcher tidak pernah mengubah status pembayaran: kegagalan
// email tidak membatalkan reservasi.
package email

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// ErrPermanent menandai penolakan yang tidak akan berubah bila diulang
// (mis. alamat tujuan tidak valid). Worker tidak mencoba ulang.
var ErrPermanent = errors.New("email ditolak permanen")

// Message adalah satu email yang siap dikirim.
type Message struct {
	From           string
	To             []string
	Subject        string
	Text           string
	HTML           string
	IdempotencyKey string
}

// Sender mengirim email dan mengembalikan ID dari penyedia.
type Sender interface {
	Send(ctx context.Context, msg Message) (providerID string, err error)
}

// Resend mengirim lewat API Resend.
type Resend struct {
	APIKey     string
	BaseURL    string
	HTTPClient *http.Client
}

// NewResend membuat sender Resend dengan timeout 10 detik.
func NewResend(apiKey, from string) *Resend {
	return &Resend{
		APIKey:     apiKey,
		BaseURL:    "https://api.resend.com",
		HTTPClient: &http.Client{Timeout: 10 * time.Second},
	}
}

// Send mengirim satu email. Error 4xx (selain 429) dianggap permanen.
func (r *Resend) Send(ctx context.Context, msg Message) (string, error) {
	body, err := json.Marshal(map[string]any{
		"from":    msg.From,
		"to":      msg.To,
		"subject": msg.Subject,
		"text":    msg.Text,
		"html":    msg.HTML,
	})
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.BaseURL+"/emails", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+r.APIKey)
	if msg.IdempotencyKey != "" {
		req.Header.Set("Idempotency-Key", msg.IdempotencyKey)
	}

	res, err := r.HTTPClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("resend: %w", err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 64<<10))

	switch {
	case res.StatusCode >= 200 && res.StatusCode < 300:
		var out struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(raw, &out); err != nil || out.ID == "" {
			return "", fmt.Errorf("resend: respons tanpa id: %s", snippet(raw))
		}
		return out.ID, nil
	case res.StatusCode == http.StatusTooManyRequests || res.StatusCode >= 500:
		return "", fmt.Errorf("resend: HTTP %d: %s", res.StatusCode, snippet(raw))
	default:
		return "", fmt.Errorf("%w: HTTP %d: %s", ErrPermanent, res.StatusCode, snippet(raw))
	}
}

// Capture menyimpan email ke folder sebagai file JSON untuk development/test.
type Capture struct {
	Dir string
	Now func() time.Time
	mu  sync.Mutex
}

// NewCapture membuat capture writer.
func NewCapture(dir string) *Capture {
	if dir == "" {
		dir = "./.email-capture"
	}
	return &Capture{Dir: dir, Now: time.Now}
}

// Send menulis satu file dan mengembalikan id capture.
func (c *Capture) Send(ctx context.Context, msg Message) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	if err := os.MkdirAll(c.Dir, 0o755); err != nil {
		return "", fmt.Errorf("capture: %w", err)
	}
	now := c.Now()
	id := fmt.Sprintf("capture-%d", now.UnixNano())
	payload := map[string]any{
		"id":             id,
		"at":             now.UTC().Format(time.RFC3339),
		"from":           msg.From,
		"to":             msg.To,
		"subject":        msg.Subject,
		"text":           msg.Text,
		"html":           msg.HTML,
		"idempotencyKey": msg.IdempotencyKey,
	}
	raw, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return "", err
	}
	if err := os.WriteFile(filepath.Join(c.Dir, id+".json"), raw, 0o644); err != nil {
		return "", fmt.Errorf("capture tulis: %w", err)
	}
	return id, nil
}

func snippet(raw []byte) string {
	s := strings.TrimSpace(string(raw))
	if len(s) > 300 {
		return s[:300]
	}
	return s
}
