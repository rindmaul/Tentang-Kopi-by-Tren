package qris_test

import (
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/qris"
)

const notificationPath = "/v1/payments/doku/notification"

func testNotificationBody(amount string) []byte {
	return []byte(`{
  "service": {"id": "QRIS", "name": "QRIS"},
  "acquirer": {"id": "DOKU", "name": "DOKU"},
  "channel": {"id": "QRIS_DOKU", "name": "QRIS-DOKU"},
  "order": {"invoice_number": "PAY-TK-1103-ABC", "amount": ` + amount + `},
  "emoney_payment": {"account_id": "1673637808", "approval_code": "234604941"},
  "transaction": {"status": "SUCCESS", "date": "2026-11-03T10:05:00Z"}
}`)
}

func signedHeader(t *testing.T, clientID, requestID, timestamp string, body []byte) http.Header {
	t.Helper()
	h := http.Header{}
	h.Set("Client-Id", clientID)
	h.Set("Request-Id", requestID)
	h.Set("Request-Timestamp", timestamp)
	h.Set("Signature", qris.SignNotification(secretKey, clientID, requestID, timestamp, notificationPath, body))
	return h
}

func newVerifier(t *testing.T) *qris.Verifier {
	t.Helper()
	v, err := qris.NewVerifier(clientID, secretKey, notificationPath)
	if err != nil {
		t.Fatalf("verifier: %v", err)
	}
	v.Clock = func() time.Time { return waktuUji }
	return v
}

func TestNotifikasiValid(t *testing.T) {
	body := testNotificationBody("20000.00")
	ts := waktuUji.Format(time.RFC3339)
	event, err := newVerifier(t).Verify(signedHeader(t, clientID, "req-1", ts, body), body)
	if err != nil {
		t.Fatalf("verifikasi: %v", err)
	}
	if event.InvoiceNumber != "PAY-TK-1103-ABC" {
		t.Errorf("invoice: %s", event.InvoiceNumber)
	}
	if event.Amount != 20_000 {
		t.Errorf("amount: %d", event.Amount)
	}
	if event.Status != "SUCCESS" {
		t.Errorf("status: %s", event.Status)
	}
	if event.ApprovalCode != "234604941" {
		t.Errorf("approval: %s", event.ApprovalCode)
	}
	if event.PaidAt == nil {
		t.Error("paid time harus terisi")
	}
}

func TestNotifikasiBodyDiubahDitolak(t *testing.T) {
	body := testNotificationBody("20000.00")
	ts := waktuUji.Format(time.RFC3339)
	header := signedHeader(t, clientID, "req-1", ts, body)

	tampered := testNotificationBody("10000.00")
	if _, err := newVerifier(t).Verify(header, tampered); !errors.Is(err, qris.ErrSignature) {
		t.Fatalf("body berubah harus ErrSignature, dapat %v", err)
	}
}

func TestNotifikasiClientLainDitolak(t *testing.T) {
	body := testNotificationBody("20000.00")
	ts := waktuUji.Format(time.RFC3339)
	header := signedHeader(t, "MCH-LAIN", "req-1", ts, body)
	if _, err := newVerifier(t).Verify(header, body); !errors.Is(err, qris.ErrWrongClient) {
		t.Fatalf("client lain harus ErrWrongClient, dapat %v", err)
	}
}

func TestNotifikasiTimestampMasaDepanDitolak(t *testing.T) {
	body := testNotificationBody("20000.00")
	future := waktuUji.Add(30 * time.Minute).Format(time.RFC3339)
	header := signedHeader(t, clientID, "req-1", future, body)
	if _, err := newVerifier(t).Verify(header, body); !errors.Is(err, qris.ErrTimestamp) {
		t.Fatalf("timestamp jauh di depan harus ditolak, dapat %v", err)
	}
}

// Notifikasi yang terlambat (retry DOKU) tetap harus diterima.
func TestNotifikasiTerlambatDiterima(t *testing.T) {
	body := testNotificationBody("20000.00")
	old := waktuUji.Add(-2 * time.Hour).Format(time.RFC3339)
	header := signedHeader(t, clientID, "req-1", old, body)
	if _, err := newVerifier(t).Verify(header, body); err != nil {
		t.Fatalf("notifikasi terlambat harus diterima: %v", err)
	}
}

func TestNotifikasiTanpaHeaderDitolak(t *testing.T) {
	body := testNotificationBody("20000.00")
	if _, err := newVerifier(t).Verify(http.Header{}, body); !errors.Is(err, qris.ErrSignature) {
		t.Fatalf("tanpa header harus ErrSignature, dapat %v", err)
	}
}

func TestNotifikasiNominalPecahanDitolak(t *testing.T) {
	body := testNotificationBody("20000.50")
	ts := waktuUji.Format(time.RFC3339)
	header := signedHeader(t, clientID, "req-1", ts, body)
	if _, err := newVerifier(t).Verify(header, body); !errors.Is(err, qris.ErrMalformed) {
		t.Fatalf("pecahan harus ErrMalformed, dapat %v", err)
	}
}

func TestNotifikasiServiceBukanQrisDitolak(t *testing.T) {
	body := []byte(`{"service":{"id":"VIRTUAL_ACCOUNT"},"order":{"invoice_number":"INV-1","amount":10000.00},"transaction":{"status":"SUCCESS"}}`)
	ts := waktuUji.Format(time.RFC3339)
	header := signedHeader(t, clientID, "req-1", ts, body)
	if _, err := newVerifier(t).Verify(header, body); !errors.Is(err, qris.ErrMalformed) {
		t.Fatalf("service bukan QRIS harus ErrMalformed, dapat %v", err)
	}
}
