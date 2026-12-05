package email_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/email"
)

func TestResendMengirimDenganIdempotencyKey(t *testing.T) {
	var gotKey, gotAuth string
	var payload map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotKey = r.Header.Get("Idempotency-Key")
		gotAuth = r.Header.Get("Authorization")
		_ = json.NewDecoder(r.Body).Decode(&payload)
		_, _ = w.Write([]byte(`{"id":"msg-123"}`))
	}))
	defer srv.Close()

	sender := email.NewResend("re_test", "Tentang Kopi <reservasi@example.com>")
	sender.BaseURL = srv.URL
	id, err := sender.Send(context.Background(), email.Message{
		From: "Tentang Kopi <reservasi@example.com>",
		To:   []string{"tamu@example.com"}, Subject: "Halo", Text: "Isi", HTML: "<p>Isi</p>",
		IdempotencyKey: "notif-1-1",
	})
	if err != nil || id != "msg-123" {
		t.Fatalf("send: %q %v", id, err)
	}
	if gotKey != "notif-1-1" || gotAuth != "Bearer re_test" {
		t.Fatalf("header salah: key=%q auth=%q", gotKey, gotAuth)
	}
	if payload["subject"] != "Halo" {
		t.Fatalf("payload: %v", payload)
	}
	to, _ := payload["to"].([]any)
	if len(to) != 1 || to[0] != "tamu@example.com" {
		t.Fatalf("penerima: %v", payload["to"])
	}
}

func TestResendKlasifikasiError(t *testing.T) {
	cases := []struct {
		status int
		want   error
	}{
		{400, email.ErrPermanent},
		{422, email.ErrPermanent},
		{429, nil},
		{500, nil},
	}
	for _, tc := range cases {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(tc.status)
			_, _ = w.Write([]byte(`{"message":"uji"}`))
		}))
		sender := email.NewResend("re_test", "a@b.c")
		sender.BaseURL = srv.URL
		_, err := sender.Send(context.Background(), email.Message{To: []string{"x@y.z"}})
		srv.Close()
		if err == nil {
			t.Fatalf("status %d harus error", tc.status)
		}
		if tc.want != nil && !errors.Is(err, tc.want) {
			t.Fatalf("status %d: %v, mau %v", tc.status, err, tc.want)
		}
		if tc.want == nil && errors.Is(err, email.ErrPermanent) {
			t.Fatalf("status %d tidak boleh permanen", tc.status)
		}
	}
}

func TestCaptureMenulisFile(t *testing.T) {
	dir := t.TempDir()
	capture := email.NewCapture(dir)
	capture.Now = func() time.Time { return time.Date(2026, 11, 3, 9, 0, 0, 0, time.UTC) }
	id, err := capture.Send(context.Background(), email.Message{
		From: "a@b.c", To: []string{"tamu@example.com"}, Subject: "Reservasi TK-1",
		Text: "Isi", IdempotencyKey: "notif-1-1",
	})
	if err != nil || !strings.HasPrefix(id, "capture-") {
		t.Fatalf("capture: %q %v", id, err)
	}
	raw, err := os.ReadFile(filepath.Join(dir, id+".json"))
	if err != nil {
		t.Fatalf("baca: %v", err)
	}
	if !strings.Contains(string(raw), "Reservasi TK-1") || !strings.Contains(string(raw), "notif-1-1") {
		t.Fatalf("isi capture: %s", raw)
	}
}

func TestTemplateReservasi(t *testing.T) {
	snap := email.Snapshot{
		SiteName: "Tentang Kopi", Address: "Jl Uji 1", Code: "TK-1201-AAA",
		CustomerName: "Rani", CustomerEmail: "rani@example.com",
		StartAt:     time.Date(2026, 12, 1, 3, 0, 0, 0, time.UTC),
		EndAt:       time.Date(2026, 12, 1, 5, 0, 0, 0, time.UTC),
		TableLayout: "Boardroom", GuestCount: 8, Total: 550000,
		Items: []email.Item{{Name: "Americano", Quantity: 5}},
	}
	rendered, err := email.Render("customer", "reservation_confirmed", snap)
	if err != nil {
		t.Fatalf("render: %v", err)
	}
	for _, want := range []string{"TK-1201-AAA", "Rp550.000", "10:00–12:00 WIB", "Jl Uji 1", "Americano"} {
		if !strings.Contains(rendered.Text, want) {
			t.Errorf("teks tidak memuat %q: %s", want, rendered.Text)
		}
	}
	if !strings.Contains(rendered.Subject, "terkonfirmasi") {
		t.Errorf("subject: %s", rendered.Subject)
	}

	staff, err := email.Render("staff", "payment_review", snap)
	if err != nil || !strings.Contains(staff.Text, "/admin/reviews") {
		t.Fatalf("staff review: %v %s", err, staff.Text)
	}
	if _, err := email.Render("customer", "payment_review", snap); !errors.Is(err, email.ErrTemplateUnknown) {
		t.Fatalf("template tak dikenal harus error, dapat %v", err)
	}
}
