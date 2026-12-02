package order

import "github.com/tentang-kopi/backend/internal/payments"

// UpdatePayment menyimpan hasil gateway sambil mempertahankan status terkini.
func (s *memoryStore) UpdatePayment(id string, result payments.Result) {
	s.mu.Lock()
	defer s.mu.Unlock()
	o, ok := s.data[id]
	if !ok {
		return
	}
	o.PaymentURL = result.RedirectURL
	if result.ExpiresAt != "" {
		o.ExpiryAt = result.ExpiresAt
	}
	o.DokuReqID = result.RequestID
	s.data[id] = o
}
