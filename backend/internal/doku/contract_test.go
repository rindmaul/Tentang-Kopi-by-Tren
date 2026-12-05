package doku

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/payments"
)

// TestCreateInvoiceContract adalah contract test terhadap bentuk resmi DOKU
// Direct API non-SNAP.
//
// Yang diperiksa: path endpoint, nama header, dan bentuk body. Dua di antaranya
// pernah salah dan tidak akan ketahuan tanpa server sungguhan:
//
//   - path lama `/snap/v1/va/payment-code` milik SNAP, dengan header dan
//     signature berbeda.
//   - header lama `X-Timestamp` dan `X-Request-Id` bukan nama header DOKU.
func TestCreateInvoiceContract(t *testing.T) {
	var gotPath, gotMethod, gotBody string
	var gotHeader http.Header
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath, gotMethod, gotHeader = r.URL.Path, r.Method, r.Header.Clone()
		buf := make([]byte, r.ContentLength)
		_, _ = r.Body.Read(buf)
		gotBody = string(buf)
		_, _ = w.Write([]byte(`{"redirect_url":"https://app-sandbox.doku.com/pay/INV-1"}`))
	}))
	defer srv.Close()

	c := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "MCH-1", "secret", "newline")
	res, err := c.CreateInvoice(context.Background(), PaymentRequest{
		Order:              Order{InvoiceNumber: "INV-1", Amount: 35000},
		VirtualAccountInfo: VirtualAccountInfo{ExpiredTime: 1440},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if gotMethod != http.MethodPost {
		t.Errorf("method harus POST, dapat %s", gotMethod)
	}
	if gotPath != "/doku-virtual-account/v2/payment-code" {
		t.Errorf("path salah: %s", gotPath)
	}
	for _, h := range []string{"Client-Id", "Request-Id", "Request-Timestamp", "Signature", "Digest"} {
		if gotHeader.Get(h) == "" {
			t.Errorf("header %s wajib ada", h)
		}
	}
	// Header SNAP tidak boleh ikut terkirim.
	for _, h := range []string{"X-Request-Id", "X-Timestamp", "X-SIGNATURE", "Authorization"} {
		if gotHeader.Get(h) != "" {
			t.Errorf("header %s bukan bagian DOKU non-SNAP", h)
		}
	}
	if gotHeader.Get("Client-Id") != "MCH-1" {
		t.Errorf("Client-Id salah: %s", gotHeader.Get("Client-Id"))
	}
	if _, err := time.Parse(time.RFC3339, gotHeader.Get("Request-Timestamp")); err != nil {
		t.Errorf("Request-Timestamp harus RFC3339: %q", gotHeader.Get("Request-Timestamp"))
	}
	if !strings.Contains(gotBody, `"invoice_number":"INV-1"`) {
		t.Errorf("body harus memakai invoice_number: %s", gotBody)
	}
	if !strings.Contains(gotBody, `"amount":35000`) {
		t.Errorf("nominal harus angka bulat: %s", gotBody)
	}
	if !strings.Contains(gotBody, `"expired_time":1440`) {
		t.Errorf("expired_time dalam menit wajib ada: %s", gotBody)
	}
	if res.RedirectURL != "https://app-sandbox.doku.com/pay/INV-1" {
		t.Errorf("redirect_url tidak diteruskan: %q", res.RedirectURL)
	}
}

// TestSignatureCoversRequestTarget memastikan signature benar-benar berbeda
// untuk Request-Target berbeda.
//
// Request-Target ikut ditandatangani. Kalau tidak, signature dari satu endpoint
// bisa dipakai ulang di endpoint lain.
func TestSignatureCoversRequestTarget(t *testing.T) {
	var gotSig, gotID string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotSig = r.Header.Get("Signature")
		gotID = r.Header.Get("Request-Id")
		_, _ = w.Write([]byte(`{}`))
	}))
	defer srv.Close()

	c := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "MCH-1", "secret", "newline")
	body := []byte(`{}`)
	if _, err := c.do(context.Background(), "POST", pathCreateVA, body); err != nil {
		t.Fatalf("do: %v", err)
	}
	// Signature yang diterima harus sama dengan yang dihitung ulang atas
	// request-id, timestamp, dan target yang sama. Timestamp diganti supaya
	// perbandingan tidak bergantung waktu.
	if gotSig == c.Sign(gotID, "2020-01-01T00:00:00Z", pathCreateVA, Digest(body)) {
		t.Fatal("signature harus bergantung pada timestamp")
	}
	if gotSig == c.Sign("lain", "2020-01-01T00:00:00Z", "/orders/v1/status/INV-1", Digest(body)) {
		t.Fatal("signature harus bergantung pada Request-Target")
	}
}

// TestCheckStatusUsesGET memastikan check status memakai GET dengan invoice di
// path. Versi lama memakai POST ke /orders/v1.0/transfer-va/status yang tidak
// ada di Direct API non-SNAP.
func TestCheckStatusUsesGET(t *testing.T) {
	var gotPath, gotMethod string
	var gotHeader http.Header
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath, gotMethod, gotHeader = r.URL.Path, r.Method, r.Header.Clone()
		_, _ = w.Write([]byte(vaBCASuccessFixture))
	}))
	defer srv.Close()

	c := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "MCH-1", "secret", "newline")
	res, err := c.CheckStatus(context.Background(), "INV-20210124-0001")
	if err != nil {
		t.Fatalf("check status: %v", err)
	}
	if gotMethod != http.MethodGet {
		t.Errorf("method harus GET, dapat %s", gotMethod)
	}
	if gotPath != "/orders/v1/status/INV-20210124-0001" {
		t.Errorf("path salah: %s", gotPath)
	}
	if gotHeader.Get("Digest") != "" {
		t.Error("GET tidak boleh mengirim Digest")
	}
	if gotHeader.Get("Signature") == "" {
		t.Error("GET tetap wajib ditandatangani")
	}
	if FromDokuStatus(res.Transaction.Status) != payments.StatusPaid {
		t.Errorf("fixture resmi harus terbaca sebagai paid, dapat %s", res.Transaction.Status)
	}
	if res.VirtualAccountInfo.VirtualAccountNumber != "1900600000000046" {
		t.Errorf("nomor VA tidak terbaca: %q", res.VirtualAccountInfo.VirtualAccountNumber)
	}
}

// TestGatewayChargeEndToEnd memanggil gateway DOKU lewat server tiruan.
func TestGatewayChargeEndToEnd(t *testing.T) {
	var gotBody string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		buf := make([]byte, r.ContentLength)
		_, _ = r.Body.Read(buf)
		gotBody = string(buf)
		_, _ = w.Write([]byte(`{"redirect_url":"https://pay.example/INV-1"}`))
	}))
	defer srv.Close()

	client := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "MCH-1", "secret", "newline")
	g := NewGateway(client, time.Hour)
	res, err := g.Charge(context.Background(), payments.Charge{
		InvoiceNo: "INV-1",
		Amount:    35000,
		Customer:  &payments.Customer{Name: "Rani", Email: "rani@example.com"},
	})
	if err != nil {
		t.Fatalf("charge: %v", err)
	}
	if res.RedirectURL != "https://pay.example/INV-1" {
		t.Fatalf("redirect url: %q", res.RedirectURL)
	}
	// 1 jam harus jadi 60 menit, bukan 1.
	if !strings.Contains(gotBody, `"expired_time":60`) {
		t.Fatalf("expiry 1 jam harus jadi 60 menit: %s", gotBody)
	}
	if !strings.Contains(gotBody, `"name":"Rani"`) {
		t.Fatalf("customer harus diteruskan: %s", gotBody)
	}
}

// TestGatewayStatusEndToEnd memetakan status DOKU ke status internal lewat
// server tiruan.
func TestGatewayStatusEndToEnd(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"order":{"invoice_number":"INV-1","amount":150000},` +
			`"transaction":{"status":"SUCCESS"}}`))
	}))
	defer srv.Close()

	client := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "MCH-1", "secret", "newline")
	g := NewGateway(client, 0)
	got, err := g.Status(context.Background(), "INV-1")
	if err != nil {
		t.Fatalf("status: %v", err)
	}
	if got != payments.StatusPaid {
		t.Fatalf("SUCCESS harus jadi paid, dapat %s", got)
	}
}

// TestGatewayRejectsEmptyRedirect memastikan respons tanpa redirect_url tidak
// dianggap sukses. Kalau lolos, frontend mengarahkan customer ke halaman
// pembayaran yang tidak ada.
func TestGatewayRejectsEmptyRedirect(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{}`))
	}))
	defer srv.Close()

	client := New(&http.Client{Timeout: 5 * time.Second}, srv.URL, "MCH-1", "secret", "newline")
	g := NewGateway(client, 0)
	if _, err := g.Charge(context.Background(), payments.Charge{InvoiceNo: "INV-1", Amount: 1}); err == nil {
		t.Fatal("respons tanpa redirect_url harus jadi error")
	}
}
