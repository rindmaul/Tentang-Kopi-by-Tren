package doku

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// TestResponseBodyRemainsReadable adalah regression test untuk context yang
// dibatalkan sebelum body dibaca.
//
// Server membalas header lebih dulu lalu menunda body. Kalau cancel() berjalan
// sebelum body dibaca, setiap panggilan gagal dengan "context canceled".
func TestResponseBodyRemainsReadable(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.(http.Flusher).Flush()
		time.Sleep(150 * time.Millisecond)
		_, _ = w.Write([]byte(`{"redirect_url":"https://pay.example/x"}`))
	}))
	defer srv.Close()

	c := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "id", "secret", "newline")
	for i := 0; i < 10; i++ {
		raw, err := c.do(context.Background(), "POST", pathCreateVA, []byte(`{}`))
		if err != nil {
			t.Fatalf("panggilan %d: %v", i, err)
		}
		if len(raw) == 0 {
			t.Fatalf("panggilan %d: body kosong", i)
		}
	}
}

// TestConcurrentRequestsAllSucceed memastikan request paralel tidak gagal
// karena context yang sama-sama dibatalkan.
func TestConcurrentRequestsAllSucceed(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(50 * time.Millisecond)
		_, _ = w.Write([]byte(`{}`))
	}))
	defer srv.Close()

	c := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "id", "secret", "newline")
	errs := make(chan error, 25)
	for i := 0; i < 25; i++ {
		go func() {
			_, err := c.do(context.Background(), "POST", pathCreateVA, []byte(`{}`))
			errs <- err
		}()
	}
	for i := 0; i < 25; i++ {
		if err := <-errs; err != nil {
			t.Fatalf("request paralel gagal: %v", err)
		}
	}
}
