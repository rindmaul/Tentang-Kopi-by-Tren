// Package api menguji perakitan dan batas waktu server tanpa membuka port.
//
// run() dan serve() di main.go tidak diuji langsung karena keduanya memanggil
// signal.NotifyContext dan ListenAndServe. Yang diuji di sini adalah bagian
// yang bisa diuji: header timeout, batas ukuran header, dankontrak apa yang
// occur Register di router.
package main

import (
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/httpapi"
)

func newTestServer(t *testing.T, h http.Handler) *http.Server {
	t.Helper()
	return &http.Server{
		Addr:              "127.0.0.1:0",
		Handler:           h,
		ReadHeaderTimeout: readHeaderTimeout,
		ReadTimeout:       readTimeout,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       idleTimeout,
		MaxHeaderBytes:    maxHeaderBytes,
	}
}

// TestServerTimeoutsSadariCelahBodyLambat memastikan ReadTimeout dipasang.
//
// ReadHeaderTimeout saja tidak cukup: begitu header selesai dibaca, client bisa
// mengirim body selambat mungkin dan menahan koneksi tanpa batas.
func TestServerTimeoutsSadariCelahBodyLambat(t *testing.T) {
	srv := newTestServer(t, http.NotFoundHandler())
	if srv.ReadTimeout == 0 {
		t.Fatal("ReadTimeout wajib dipasang")
	}
	if srv.ReadTimeout <= srv.ReadHeaderTimeout {
		t.Fatalf("ReadTimeout (%s) harus lebih besar dari ReadHeaderTimeout (%s)",
			srv.ReadTimeout, srv.ReadHeaderTimeout)
	}
	if srv.WriteTimeout == 0 {
		t.Fatal("WriteTimeout wajib dipasang")
	}
	if srv.IdleTimeout == 0 {
		t.Fatal("IdleTimeout wajib dipasang")
	}
	if srv.MaxHeaderBytes == 0 {
		t.Fatal("MaxHeaderBytes wajib dipasang")
	}
	if srv.MaxHeaderBytes > 64<<10 {
		t.Fatalf("batas header terlalu besar: %d", srv.MaxHeaderBytes)
	}
}

// TestHealthz memakai server sungguhan di port acak lalu memastikan endpoint
// liveness menjawab tanpa menyentuh DOKU atau order.
func TestHealthz(t *testing.T) {
	h := &httpapi.Handler{Orders: nil}
	srv := newTestServer(t, httpapi.NewRouter(h, config.Config{Port: "0"}, nil))
	ln := startServer(t, srv)

	res := doGet(t, ln)
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		t.Fatalf("healthz harus 200, dapat %d", res.StatusCode)
	}
}

// TestNotificationEndpointHanyaSaatDokuAktif memastikan endpoint publik yang
// menerima pembayaran palsu tidak terdaftar saat DOKU mati.
func TestNotificationEndpointHanyaSaatDokuAktif(t *testing.T) {
	off := httpapi.NewRouter(&httpapi.Handler{}, config.Config{}, nil)
	if routeExists(t, off, "/v1/payments/doku/notification") {
		t.Fatal("endpoint notifikasi harus tidak ada saat DOKU_ENABLED=false")
	}
	if !routeExists(t, off, "/v1/orders") {
		t.Fatal("endpoint order harus tetap ada")
	}
}

// startServer menjalankan srv di port acak dan mengembalikan alamatnya.
func startServer(t *testing.T, srv *http.Server) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	go func() { _ = srv.Serve(ln) }()
	t.Cleanup(func() { _ = srv.Close() })
	return "http://" + ln.Addr().String()
}

func doGet(t *testing.T, base string) *http.Response {
	t.Helper()
	res, err := http.Get(base + "/healthz")
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	return res
}

// routeExists memeriksa apakah path terdaftar di router dengan memakai request
// dan melihat apakah handler benar-benar jalan.
func routeExists(t *testing.T, h http.Handler, path string) bool {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, path, nil)
	h.ServeHTTP(rec, req)
	// 404 dari mux berarti tidak ada route. 405 berarti ada route tapi method
	// tidak cocok, yang juga membuktikan route-nya terdaftar.
	return rec.Code != http.StatusNotFound
}

// TestSlowBodyDibatasiTimeout adalah regression test untuk celah yang ditemukan
// saat audit: hanya ReadHeaderTimeout yang dipasang, jadi setelah header selesai
// client bisa mengirim body selambat mungkin dan menahan koneksi tanpa batas.
//
// Test ini memakan waktu ReadTimeout. Jalankan dengan `go test -short` untuk
// melewatinya.
func TestSlowBodyDibatasiTimeout(t *testing.T) {
	if testing.Short() {
		t.Skip("butuh waktu ReadTimeout penuh")
	}
	srv := newTestServer(t, http.NotFoundHandler())
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	go func() { _ = srv.Serve(ln) }()
	t.Cleanup(func() { _ = srv.Close() })

	conn, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		t.Fatalf("dial: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })

	// Header lengkap, lalu body tidak pernah dikirim.
	if _, err := conn.Write([]byte(
		"POST /healthz HTTP/1.1\r\nHost: x\r\nContent-Length: 100\r\n\r\n")); err != nil {
		t.Fatalf("write: %v", err)
	}

	start := time.Now()
	_ = conn.SetReadDeadline(time.Now().Add(readTimeout + 5*time.Second))
	var one [1]byte
	_, _ = conn.Read(one[:])
	held := time.Since(start)

	// Server harus menutup koneksi, bukan menahannya selamanya.
	if held < readTimeout {
		t.Fatalf("koneksi hanya ditahan %v, ReadTimeout adalah %v", held, readTimeout)
	}
	if held > readTimeout+3*time.Second {
		t.Fatalf("koneksi ditahan %v, jauh melewati ReadTimeout %v", held, readTimeout)
	}
}
