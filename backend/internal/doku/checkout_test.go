package doku

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

const testCheckoutBody = `{"order":{"invoice_number":"PAY-TK-1","amount":500000,"currency":"IDR","callback_url":"https://kopi.test/return"},"payment":{"payment_due_date":15,"payment_method_types":["QRIS"]},"additional_info":{"override_notification_url":"https://kopi.test/v1/payments/doku/notification"}}`

func checkoutResponse(url, invoice, amount, method string) string {
	return `{"response":{"order":{"invoice_number":` + quote(invoice) + `,"amount":` + amount + `,"status":"ORDER_GENERATED"},"payment":{"url":` + quote(url) + `,"payment_method_types":[` + quote(method) + `],"token_id":"tok-1","expired_date":"20261103164500"}}}`
}

func quote(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}

func TestCreateCheckoutValid(t *testing.T) {
	var (
		gotRequestID string
		gotTarget    string
		gotClientID  string
		gotSignature string
		gotDigest    string
		gotTimestamp string
		gotBody      string
	)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		gotRequestID = r.Header.Get("Request-Id")
		gotTarget = r.URL.Path
		gotClientID = r.Header.Get("Client-Id")
		gotSignature = r.Header.Get("Signature")
		gotDigest = r.Header.Get("Digest")
		gotTimestamp = r.Header.Get("Request-Timestamp")
		gotBody = string(body)
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, checkoutResponse("https://staging.doku.com/checkout-link-v2/test", "PAY-TK-1", "500000", "QRIS"))
	}))
	defer srv.Close()

	client := New(srv.Client(), srv.URL, "MCH-TEST", "secret-test", "newline")
	res, err := client.CreateCheckout(context.Background(), "req-123", []byte(testCheckoutBody))
	if err != nil {
		t.Fatalf("CreateCheckout: %v", err)
	}
	if gotTarget != pathCheckout || gotRequestID != "req-123" || gotClientID != "MCH-TEST" {
		t.Fatalf("request headers/target salah: target=%q req=%q client=%q", gotTarget, gotRequestID, gotClientID)
	}
	if gotBody != testCheckoutBody {
		t.Fatalf("body request berubah: %q", gotBody)
	}
	if gotDigest != Digest([]byte(testCheckoutBody)) || !strings.HasPrefix(gotSignature, "HMACSHA256=") {
		t.Fatalf("digest/signature tidak sesuai: digest=%q sig=%q", gotDigest, gotSignature)
	}
	if want := client.Sign("req-123", gotTimestamp, pathCheckout, gotDigest); gotSignature != want {
		t.Fatalf("signature tidak valid: got=%q want=%q", gotSignature, want)
	}
	if res.Payment.URL != "https://staging.doku.com/checkout-link-v2/test" || res.Payment.TokenID != "tok-1" {
		t.Fatalf("result salah: %+v", res.Payment)
	}
	exp, ok := res.Payment.ExpiresAt()
	if !ok || exp.Format(time.RFC3339) != "2026-11-03T09:45:00Z" {
		t.Fatalf("expiry parse salah: %s ok=%v", exp, ok)
	}
}

func TestCreateCheckoutRejectsUnsafeResponse(t *testing.T) {
	cases := []struct {
		name string
		body string
	}{
		{"url bukan doku", checkoutResponse("https://evil.example/checkout", "PAY-TK-1", "500000", "QRIS")},
		{"url bukan https", checkoutResponse("http://staging.doku.com/checkout", "PAY-TK-1", "500000", "QRIS")},
		{"url userinfo", checkoutResponse("https://user@staging.doku.com/checkout", "PAY-TK-1", "500000", "QRIS")},
		{"invoice beda", checkoutResponse("https://staging.doku.com/checkout", "PAY-LAIN", "500000", "QRIS")},
		{"nominal beda", checkoutResponse("https://staging.doku.com/checkout", "PAY-TK-1", "400000", "QRIS")},
		{"metode lain", checkoutResponse("https://staging.doku.com/checkout", "PAY-TK-1", "500000", "VIRTUAL_ACCOUNT_BCA")},
		{"tanpa url", `{"response":{"order":{"invoice_number":"PAY-TK-1","amount":500000},"payment":{}}}`},
		{"url relatif", checkoutResponse("/checkout", "PAY-TK-1", "500000", "QRIS")},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_, _ = io.WriteString(w, tc.body)
			}))
			defer srv.Close()
			client := New(srv.Client(), srv.URL, "MCH-TEST", "secret-test", "newline")
			if _, err := client.CreateCheckout(context.Background(), "req-123", []byte(testCheckoutBody)); err == nil {
				t.Fatal("respons tidak aman harus ditolak")
			}
		})
	}
}

func TestCreateCheckoutPropagatesHTTPError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = io.WriteString(w, `{"message":["invalid signature"]}`)
	}))
	defer srv.Close()
	client := New(srv.Client(), srv.URL, "MCH-TEST", "secret-test", "newline")
	_, err := client.CreateCheckout(context.Background(), "req-123", []byte(testCheckoutBody))
	if err == nil {
		t.Fatal("HTTP 401 harus error")
	}
	var de *Error
	if !errors.As(err, &de) || de.StatusCode != 401 {
		t.Fatalf("error harus *doku.Error 401, dapat %T %v", err, err)
	}
}
