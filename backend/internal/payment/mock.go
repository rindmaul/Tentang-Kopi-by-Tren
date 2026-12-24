package payment

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/tentang-kopi/backend/internal/doku"
)

// MockGateway meniru DOKU Checkout untuk development lokal dan uji browser.
//
// URL Checkout sengaja tidak dibuat; UI hanya menampilkan status penyiapan dan
// tombol Periksa status. Setelah ConfirmAfter, CheckStatus melaporkan sukses
// sehingga alur konfirmasi dapat diuji tanpa akun DOKU. Gateway ini tidak
// pernah didaftarkan di produksi.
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

// CreateCheckout mencatat invoice dari body Checkout, tanpa membuat URL nyata.
func (m *MockGateway) CreateCheckout(ctx context.Context, requestID string, body []byte) (*doku.CheckoutResult, error) {
	var doc struct {
		Order struct {
			InvoiceNumber string      `json:"invoice_number"`
			Amount        doku.Amount `json:"amount"`
		} `json:"order"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		return nil, fmt.Errorf("mock: body Checkout tidak valid: %w", err)
	}
	if doc.Order.InvoiceNumber == "" {
		return nil, fmt.Errorf("mock: invoice kosong")
	}
	m.mu.Lock()
	m.created[doc.Order.InvoiceNumber] = mockPayment{amount: int64(doc.Order.Amount), at: m.clock()}
	m.mu.Unlock()
	return &doku.CheckoutResult{
		Order: doku.OrderStatus{
			InvoiceNumber: doc.Order.InvoiceNumber,
			Amount:        doc.Order.Amount,
		},
	}, nil
}

// CheckStatus melaporkan pending sebelum ConfirmAfter, lalu sukses.
func (m *MockGateway) CheckStatus(ctx context.Context, invoice string) (*doku.StatusResponse, error) {
	m.mu.Lock()
	payment, ok := m.created[invoice]
	m.mu.Unlock()
	if !ok {
		return nil, &doku.Error{StatusCode: 404, Message: "order mock tidak ditemukan"}
	}
	if m.clock().Before(payment.at.Add(m.ConfirmAfter)) {
		return &doku.StatusResponse{
			Order: doku.OrderStatus{
				InvoiceNumber: invoice,
				Amount:        doku.Amount(payment.amount),
			},
			Transaction: doku.Transaction{Status: doku.DokuStatusPending},
		}, nil
	}
	paidAt := payment.at.Add(m.ConfirmAfter)
	return &doku.StatusResponse{
		Order: doku.OrderStatus{
			InvoiceNumber: invoice,
			Amount:        doku.Amount(payment.amount),
			Status:        "ORDER_GENERATED",
		},
		Transaction: doku.Transaction{
			Status: doku.DokuStatusSuccess,
			Date:   paidAt.UTC().Format(time.RFC3339),
		},
	}, nil
}
