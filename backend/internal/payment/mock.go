package payment

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/tentang-kopi/backend/internal/qris"
)

// MockGateway meniru DOKU untuk development lokal dan uji browser.
//
// QR yang dihasilkan tidak bisa dipindai. Setelah ConfirmAfter, Query
// melaporkan sukses sehingga alur konfirmasi bisa diuji tanpa akun DOKU.
// Gateway ini tidak pernah didaftarkan di produksi.
type MockGateway struct {
	mu           sync.Mutex
	created      map[string]mockPayment
	now          func() time.Time
	ConfirmAfter time.Duration
}

type mockPayment struct {
	amount int64
	at     time.Time
}

// NewMockGateway membuat gateway dengan waktu konfirmasi 3 detik.
func NewMockGateway() *MockGateway {
	return &MockGateway{
		created:      map[string]mockPayment{},
		now:          time.Now,
		ConfirmAfter: 3 * time.Second,
	}
}

func (m *MockGateway) clock() time.Time {
	if m.now != nil {
		return m.now()
	}
	return time.Now()
}

// BuildGenerateRequest mengikuti bentuk body DOKU seperlunya.
func (m *MockGateway) BuildGenerateRequest(req qris.GenerateRequest) ([]byte, error) {
	body := map[string]any{
		"partnerReferenceNo": req.PartnerReferenceNo,
		"amount":             map[string]string{"value": qris.FormatAmount(req.Amount.Value), "currency": "IDR"},
		"validityPeriod":     m.clock().Add(req.ValidityPeriod).Format(time.RFC3339),
	}
	return json.Marshal(body)
}

// GenerateWithBody membuat QR palsu yang stabil per request id.
func (m *MockGateway) GenerateWithBody(ctx context.Context, body []byte, externalRequestID string) (qris.GenerateResult, error) {
	var doc struct {
		PartnerReferenceNo string `json:"partnerReferenceNo"`
		Amount             struct {
			Value string `json:"value"`
		} `json:"amount"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return qris.GenerateResult{}, fmt.Errorf("mock: body tidak valid: %w", err)
	}
	amount, err := qris.ParseAmount(doc.Amount.Value)
	if err != nil {
		return qris.GenerateResult{}, fmt.Errorf("mock: nominal: %w", err)
	}
	reference := "MOCK-" + externalRequestID
	m.mu.Lock()
	m.created[reference] = mockPayment{amount: amount, at: m.clock()}
	m.mu.Unlock()

	return qris.GenerateResult{
		ProviderReference:  reference,
		PartnerReferenceNo: doc.PartnerReferenceNo,
		QRContent:          "MOCK-QRIS|" + doc.PartnerReferenceNo + "|" + externalRequestID,
		ExpiresAt:          m.clock().Add(15 * time.Minute),
		ResponseCode:       "2004700",
		RawBody:            []byte(`{"responseCode":"2004700","mock":true}`),
	}, nil
}

// Query melaporkan pending sebelum ConfirmAfter, lalu sukses.
func (m *MockGateway) Query(ctx context.Context, req qris.QueryRequest) (qris.QueryResult, error) {
	m.mu.Lock()
	payment, ok := m.created[req.OriginalReferenceNo]
	m.mu.Unlock()
	if !ok {
		return qris.QueryResult{Status: "01", StatusDescription: "Pending"}, nil
	}
	if m.clock().Before(payment.at.Add(m.ConfirmAfter)) {
		return qris.QueryResult{
			Status: "01", StatusDescription: "Pending",
			Amount: payment.amount, ProviderReference: req.OriginalReferenceNo,
			RawBody: []byte(`{"latestTransactionStatus":"01","mock":true}`),
		}, nil
	}
	paidAt := payment.at.Add(m.ConfirmAfter)
	return qris.QueryResult{
		Status: "00", StatusDescription: "Success",
		Amount: payment.amount, PaidTime: &paidAt,
		ProviderReference: req.OriginalReferenceNo,
		RawBody:           []byte(`{"latestTransactionStatus":"00","mock":true}`),
	}, nil
}
