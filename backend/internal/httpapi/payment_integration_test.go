package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/httpapi"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/session"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

const (
	testSecret   = "SK-notif-uji"
	testClientID = "MCH-0001-NOTIF"
)

type stubGateway struct{}

func (stubGateway) CreateCheckout(ctx context.Context, requestID string, body []byte) (*doku.CheckoutResult, error) {
	return &doku.CheckoutResult{Payment: doku.CheckoutPayment{
		URL:     "https://staging.doku.com/checkout-link-v2/test",
		TokenID: "REF",
	}}, nil
}

func (stubGateway) CheckStatus(ctx context.Context, invoiceNo string) (*doku.StatusResponse, error) {
	return &doku.StatusResponse{Transaction: doku.Transaction{Status: doku.DokuStatusSuccess}}, nil
}

func newPaymentHarness(t *testing.T) (*httptest.Server, *http.Client, *pgxpool.Pool) {
	t.Helper()
	pool := testsupport.New(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}

	clock := waktuUji
	clockFn := func() time.Time { return clock }

	resSvc, err := reservation.New(reservation.NewPostgresStore(pool), clockFn)
	if err != nil {
		t.Fatalf("reservation: %v", err)
	}
	resSvc.PaymentMinutes = 15
	resSvc.GraceMinutes = 2

	dokuClient := doku.New(http.DefaultClient, "https://api-sandbox.doku.com", testClientID, testSecret, "newline")
	verifier, err := payment.NewNotificationVerifier(dokuClient, payment.NotificationPath)
	if err != nil {
		t.Fatalf("verifier: %v", err)
	}
	verifier.Clock = clockFn
	paySvc := &payment.Service{
		Pool: pool, Gateway: stubGateway{}, Verifier: verifier,
		ClientID: testClientID, Clock: clockFn, GraceMinutes: 2, PaymentMinutes: 15,
		ReturnURL: "https://kopi.test/meeting-room/reservasi", NotificationURL: "https://kopi.test" + payment.NotificationPath,
	}

	h := &httpapi.Handler{
		Catalog: catalog.NewPostgres(pool), Reservations: resSvc,
		Sessions: session.NewStore(pool), Payments: paySvc,
		Log: slog.New(slog.NewTextHandler(io.Discard, nil)),
	}
	srv := httptest.NewServer(httpapi.NewRouter(h, config.Config{}, nil))
	t.Cleanup(srv.Close)

	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("jar: %v", err)
	}
	return srv, &http.Client{Jar: jar}, pool
}

func sendSignedNotification(t *testing.T, client *http.Client, srvURL, requestID string, body []byte) (int, map[string]any) {
	t.Helper()
	ts := waktuUji.Format(time.RFC3339)
	req, err := http.NewRequest(http.MethodPost, srvURL+payment.NotificationPath, bytes.NewReader(body))
	if err != nil {
		t.Fatalf("request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Client-Id", testClientID)
	req.Header.Set("Request-Id", requestID)
	req.Header.Set("Request-Timestamp", ts)
	dokuClient := doku.New(http.DefaultClient, "https://api-sandbox.doku.com", testClientID, testSecret, "newline")
	req.Header.Set("Signature", dokuClient.Sign(requestID, ts, payment.NotificationPath, doku.Digest(body)))
	res, err := client.Do(req)
	if err != nil {
		t.Fatalf("kirim: %v", err)
	}
	defer res.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func TestNotifikasiHTTPMenolakTandaTanganSalah(t *testing.T) {
	srv, client, _ := newPaymentHarness(t)
	body := []byte(`{"service":{"id":"QRIS"},"order":{"invoice_number":"X","amount":1000.00},"transaction":{"status":"SUCCESS"}}`)

	req, _ := http.NewRequest(http.MethodPost, srv.URL+payment.NotificationPath, bytes.NewReader(body))
	req.Header.Set("Client-Id", testClientID)
	req.Header.Set("Request-Id", "req-salah")
	req.Header.Set("Request-Timestamp", waktuUji.Format(time.RFC3339))
	req.Header.Set("Signature", "HMACSHA256=salah")
	res, err := client.Do(req)
	if err != nil {
		t.Fatalf("kirim: %v", err)
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("tanda tangan salah harus 401, dapat %d", res.StatusCode)
	}
}

func TestNotifikasiHTTPDiterimaDanDuplikat(t *testing.T) {
	srv, client, pool := newPaymentHarness(t)
	body := []byte(`{"service":{"id":"QRIS"},"order":{"invoice_number":"X","amount":1000.00},"transaction":{"status":"SUCCESS"}}`)

	status, out := sendSignedNotification(t, client, srv.URL, "req-http-1", body)
	if status != http.StatusOK || out["status"] != "ok" {
		t.Fatalf("notifikasi sah harus 200 ok, dapat %d %v", status, out)
	}
	var n int
	if err := pool.QueryRow(context.Background(), "SELECT count(*) FROM webhook_inbox").Scan(&n); err != nil {
		t.Fatalf("hitung inbox: %v", err)
	}
	if n != 1 {
		t.Fatalf("inbox: %d, mau 1", n)
	}

	status, out = sendSignedNotification(t, client, srv.URL, "req-http-1", body)
	if status != http.StatusOK || out["status"] != "duplicate" {
		t.Fatalf("duplikat harus 200 duplicate, dapat %d %v", status, out)
	}
}

func TestPaymentRefreshHTTP(t *testing.T) {
	srv, client, _ := newPaymentHarness(t)

	// Sesi + quote + reservasi lewat HTTP.
	_, sessionBody := postJSON(t, client, srv.URL+"/v1/guest-session", "", map[string]any{})
	csrf := sessionBody["csrfToken"].(string)

	quoteBody := map[string]any{
		"date": "2026-11-10", "startHour": 10, "roomPreference": "indoor",
		"guestCount": 8, "tableLayout": "Boardroom", "purpose": "Rapat / meeting",
		"customer":        map[string]any{"name": "Rani Putri", "email": "rani@example.com", "phone": "0812-3456-7890"},
		"platterQuantity": 0,
		"drinks":          []map[string]any{{"itemId": "kopi-dingin-americano", "quantity": 5}},
		"extras":          []map[string]any{},
	}
	status, quote := postJSON(t, client, srv.URL+"/v1/reservation-quotes", csrf, quoteBody)
	if status != http.StatusOK {
		t.Fatalf("quote: %d %v", status, quote)
	}

	payload, _ := json.Marshal(map[string]any{"quoteId": quote["quoteId"]})
	req, _ := http.NewRequest(http.MethodPost, srv.URL+"/v1/reservations", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-CSRF-Token", csrf)
	req.Header.Set("Idempotency-Key", "bbbbbbbb-0000-4000-8000-000000000002")
	res, err := client.Do(req)
	if err != nil {
		t.Fatalf("buat reservasi: %v", err)
	}
	var created map[string]any
	_ = json.NewDecoder(res.Body).Decode(&created)
	res.Body.Close()
	if res.StatusCode != http.StatusAccepted {
		t.Fatalf("reservasi: %d %v", res.StatusCode, created)
	}
	id := created["id"].(string)

	// Tanpa CSRF -> 403.
	refreshReq, _ := http.NewRequest(http.MethodPost, srv.URL+"/v1/reservations/"+id+"/payment-refresh", nil)
	noCSRF, err := client.Do(refreshReq)
	if err != nil {
		t.Fatalf("refresh tanpa csrf: %v", err)
	}
	noCSRF.Body.Close()
	if noCSRF.StatusCode != http.StatusForbidden {
		t.Fatalf("tanpa CSRF harus 403, dapat %d", noCSRF.StatusCode)
	}

	refreshReq, _ = http.NewRequest(http.MethodPost, srv.URL+"/v1/reservations/"+id+"/payment-refresh", nil)
	refreshReq.Header.Set("X-CSRF-Token", csrf)
	ok, err := client.Do(refreshReq)
	if err != nil {
		t.Fatalf("refresh: %v", err)
	}
	defer ok.Body.Close()
	if ok.StatusCode != http.StatusAccepted {
		t.Fatalf("refresh harus 202, dapat %d", ok.StatusCode)
	}
}
