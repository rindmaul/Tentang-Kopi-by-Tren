package qris_test

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/qris"
)

const (
	clientID   = "MCH-0001-10791114622547"
	secretKey  = "SK-secret-uji"
	merchantID = "MCH-0001"
	terminalID = "TERM01"
)

var waktuUji = time.Date(2026, 11, 3, 10, 0, 0, 0, time.UTC)

type mockDoku struct {
	t        *testing.T
	priv     *rsa.PrivateKey
	mu       sync.Mutex
	token    int
	generate int
	query    int
	lastBody map[string]any
	// pengaturan respons
	tokenStatus    int
	generateStatus int
	generateBody   map[string]any
	queryBody      map[string]any
	badSignature   bool
}

func newMock(t *testing.T) *mockDoku {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("kunci: %v", err)
	}
	return &mockDoku{t: t, priv: key, tokenStatus: 200, generateStatus: 200}
}

func (m *mockDoku) server() *httptest.Server {
	mux := http.NewServeMux()
	mux.HandleFunc(qris.TokenPath, m.handleToken)
	mux.HandleFunc(qris.GeneratePath, m.handleGenerate)
	mux.HandleFunc(qris.QueryPath, m.handleQuery)
	return httptest.NewServer(mux)
}

func (m *mockDoku) verifyTokenSignature(r *http.Request) bool {
	ts := r.Header.Get("X-TIMESTAMP")
	sig, err := base64.StdEncoding.DecodeString(r.Header.Get("X-SIGNATURE"))
	if err != nil {
		return false
	}
	sum := sha256.Sum256([]byte(clientID + "|" + ts))
	return rsa.VerifyPKCS1v15(&m.priv.PublicKey, crypto.SHA256, sum[:], sig) == nil &&
		r.Header.Get("X-CLIENT-KEY") == clientID
}

func (m *mockDoku) handleToken(w http.ResponseWriter, r *http.Request) {
	m.mu.Lock()
	m.token++
	m.mu.Unlock()
	if !m.verifyTokenSignature(r) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"responseCode":"4017300","responseMessage":"Unauthorized"}`))
		return
	}
	if m.tokenStatus != 200 {
		w.WriteHeader(m.tokenStatus)
		_, _ = w.Write([]byte(`{"responseCode":"5007300","responseMessage":"gagal"}`))
		return
	}
	_, _ = w.Write([]byte(`{"responseCode":"2007300","responseMessage":"Successful","accessToken":"tok-123","tokenType":"Bearer","expiresIn":"900"}`))
}

func (m *mockDoku) handleGenerate(w http.ResponseWriter, r *http.Request) {
	m.mu.Lock()
	m.generate++
	m.mu.Unlock()

	body, _ := io.ReadAll(r.Body)
	var parsed map[string]any
	_ = json.Unmarshal(body, &parsed)
	m.mu.Lock()
	m.lastBody = parsed
	m.mu.Unlock()

	expected := qris.SnapSignature(secretKey, http.MethodPost, qris.GeneratePath, "tok-123", body, r.Header.Get("X-TIMESTAMP"))
	if m.badSignature || r.Header.Get("X-SIGNATURE") != expected ||
		r.Header.Get("Authorization") != "Bearer tok-123" ||
		r.Header.Get("X-PARTNER-ID") != clientID ||
		r.Header.Get("CHANNEL-ID") != "H2H" ||
		r.Header.Get("X-EXTERNAL-ID") == "" {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"responseCode":"4010000","responseMessage":"Invalid Signature"}`))
		return
	}

	if m.generateStatus != 200 {
		w.WriteHeader(m.generateStatus)
		_, _ = w.Write([]byte(`{"responseCode":"5000000","responseMessage":"System Error"}`))
		return
	}
	if m.generateBody != nil {
		_ = json.NewEncoder(w).Encode(m.generateBody)
		return
	}
	resp := map[string]any{
		"responseCode":       "2004700",
		"responseMessage":    "Successful",
		"referenceNo":        "DOKU-REF-001",
		"partnerReferenceNo": parsed["partnerReferenceNo"],
		"qrContent":          "00020101021226670016COM.NOBUBANK.WWW01189360050300000898250214MERCHANT-UJI5204581253033605406500005802ID5914TENTANG KOPI6007CIPUTAT61051541362070703A016304ABCD",
		"terminalId":         terminalID,
		"additionalInfo": map[string]any{
			"validityPeriod": waktuUji.Add(15 * time.Minute).Format(time.RFC3339),
			"postalCode":     "15413",
			"feeType":        "1",
		},
	}
	_ = json.NewEncoder(w).Encode(resp)
}

func (m *mockDoku) handleQuery(w http.ResponseWriter, r *http.Request) {
	m.mu.Lock()
	m.query++
	m.mu.Unlock()
	body, _ := io.ReadAll(r.Body)
	expected := qris.SnapSignature(secretKey, http.MethodPost, qris.QueryPath, "tok-123", body, r.Header.Get("X-TIMESTAMP"))
	if r.Header.Get("X-SIGNATURE") != expected {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	if m.queryBody != nil {
		_ = json.NewEncoder(w).Encode(m.queryBody)
		return
	}
	_, _ = w.Write([]byte(`{"responseCode":"2004700","responseMessage":"Successful","originalReferenceNo":"DOKU-REF-001","originalPartnerReferenceNo":"PAY-TK-1103-ABC","latestTransactionStatus":"00","transactionStatusDesc":"Success","paidTime":"2026-11-03T10:05:00Z","amount":{"value":"500000.00","currency":"IDR"},"additionalInfo":{"approvalCode":"234604941"}}`))
}

func newClient(t *testing.T, srv *httptest.Server, m *mockDoku) *qris.Client {
	t.Helper()
	c, err := qris.New(qris.Config{
		ClientID: clientID, SecretKey: secretKey, MerchantID: merchantID,
		TerminalID: terminalID, BaseURL: srv.URL, PostalCode: "15413",
		PrivateKey: m.priv, Clock: func() time.Time { return waktuUji },
		HTTPClient: srv.Client(),
	})
	if err != nil {
		t.Fatalf("client: %v", err)
	}
	return c
}

func TestGenerateBerhasilDanTokenDipakaiUlang(t *testing.T) {
	m := newMock(t)
	srv := m.server()
	defer srv.Close()
	c := newClient(t, srv, m)
	ctx := context.Background()

	res, body, err := c.Generate(ctx, qris.GenerateRequest{
		PartnerReferenceNo: "PAY-TK-1103-ABC",
		ExternalRequestID:  "1000000001",
		Amount:             qris.Amount{Value: 500_000, Currency: "IDR"},
		ValidityPeriod:     15 * time.Minute,
	})
	if err != nil {
		t.Fatalf("generate: %v", err)
	}
	if res.ProviderReference != "DOKU-REF-001" {
		t.Errorf("referenceNo: %s", res.ProviderReference)
	}
	if len(res.QRContent) < 50 {
		t.Errorf("qrContent terlalu pendek: %q", res.QRContent)
	}
	if !res.ExpiresAt.Equal(waktuUji.Add(15 * time.Minute)) {
		t.Errorf("expiry: %v", res.ExpiresAt)
	}
	if len(body) == 0 {
		t.Error("body request harus dikembalikan untuk disimpan")
	}

	// Body harus memakai format dua desimal dan field wajib DOKU.
	if got := m.lastBody["merchantId"]; got != merchantID {
		t.Errorf("merchantId terkirim: %v", got)
	}
	amount := m.lastBody["amount"].(map[string]any)
	if amount["value"] != "500000.00" {
		t.Errorf("amount.value: %v", amount["value"])
	}

	// Generate kedua tidak boleh meminta token baru.
	if _, _, err := c.Generate(ctx, qris.GenerateRequest{
		PartnerReferenceNo: "PAY-TK-1103-DEF", ExternalRequestID: "1000000002",
		Amount: qris.Amount{Value: 500_000}, ValidityPeriod: 15 * time.Minute,
	}); err != nil {
		t.Fatalf("generate kedua: %v", err)
	}
	if m.token != 1 {
		t.Errorf("token harus dipakai ulang, token request = %d", m.token)
	}
}

func TestGenerateKlasifikasiError(t *testing.T) {
	cases := []struct {
		name  string
		setup func(*mockDoku)
		want  error
	}{
		{"server error -> ambiguous", func(m *mockDoku) { m.generateStatus = 500 }, qris.ErrAmbiguous},
		{"ditolak -> rejected", func(m *mockDoku) { m.generateStatus = 400 }, qris.ErrRejected},
		{"signature salah -> rejected", func(m *mockDoku) { m.badSignature = true }, qris.ErrRejected},
		{"respons tanpa qr -> invalid", func(m *mockDoku) {
			m.generateBody = map[string]any{"responseCode": "2004700", "referenceNo": "X"}
		}, qris.ErrInvalidResponse},
		{"partner ref tidak cocok -> invalid", func(m *mockDoku) {
			m.generateBody = map[string]any{"responseCode": "2004700", "referenceNo": "X", "qrContent": "QR", "partnerReferenceNo": "LAIN"}
		}, qris.ErrInvalidResponse},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			m := newMock(t)
			tc.setup(m)
			srv := m.server()
			defer srv.Close()
			c := newClient(t, srv, m)

			_, _, err := c.Generate(context.Background(), qris.GenerateRequest{
				PartnerReferenceNo: "PAY-1", ExternalRequestID: "1",
				Amount: qris.Amount{Value: 500_000},
			})
			if !errors.Is(err, tc.want) {
				t.Fatalf("error %v, mau %v", err, tc.want)
			}
		})
	}
}

func TestQueryStatus(t *testing.T) {
	m := newMock(t)
	srv := m.server()
	defer srv.Close()
	c := newClient(t, srv, m)

	res, err := c.Query(context.Background(), qris.QueryRequest{
		OriginalReferenceNo: "DOKU-REF-001",
		PartnerReferenceNo:  "PAY-TK-1103-ABC",
		ExternalRequestID:   "2000000001",
	})
	if err != nil {
		t.Fatalf("query: %v", err)
	}
	if res.Status != "00" {
		t.Errorf("status: %s", res.Status)
	}
	if res.Amount != 500_000 {
		t.Errorf("amount: %d", res.Amount)
	}
	if res.PaidTime == nil || !res.PaidTime.Equal(time.Date(2026, 11, 3, 10, 5, 0, 0, time.UTC)) {
		t.Errorf("paidTime: %v", res.PaidTime)
	}
	if res.ApprovalCode != "234604941" {
		t.Errorf("approval: %s", res.ApprovalCode)
	}
}

func TestTokenGagalDiperlakukanRejected(t *testing.T) {
	m := newMock(t)
	m.tokenStatus = 401
	srv := m.server()
	defer srv.Close()
	c := newClient(t, srv, m)

	_, _, err := c.Generate(context.Background(), qris.GenerateRequest{
		PartnerReferenceNo: "PAY-1", ExternalRequestID: "1", Amount: qris.Amount{Value: 1000},
	})
	if !errors.Is(err, qris.ErrRejected) {
		t.Fatalf("token 401 harus rejected, dapat %v", err)
	}
}

func TestNewMenolakEndpointProduksi(t *testing.T) {
	key, _ := rsa.GenerateKey(rand.Reader, 2048)
	_, err := qris.New(qris.Config{
		ClientID: clientID, SecretKey: secretKey, MerchantID: merchantID,
		TerminalID: terminalID, BaseURL: "https://api.doku.com", PrivateKey: key,
	})
	if err == nil {
		t.Fatal("endpoint produksi harus ditolak")
	}
}
