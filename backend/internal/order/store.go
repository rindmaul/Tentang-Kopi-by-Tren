package order

import (
	"sync"

	"github.com/tentang-kopi/backend/internal/model"
)

// Store menyimpan pesanan. Interface ini supaya tests bisa memakai stub.
type Store interface {
	Put(o model.Order)
	Get(id string) (model.Order, bool)
	UpdateStatus(id string, status model.Status, paidAt string)
}

// memoryStore adalah penyimpanan in-memory dengan RWMutex.
//
// Batas yang diketahui: data hilang saat restart dan tidak dibagi antar
// instance. Ganti dengan database sebelum pembayaran sungguhan dipakai.
type memoryStore struct {
	mu   sync.RWMutex
	data map[string]model.Order
}

func newStore() *memoryStore { return &memoryStore{data: map[string]model.Order{}} }

// NewMemoryStore mengembalikan Store in-memory untuk penggunaan lokal.
func NewMemoryStore() Store { return newStore() }

func (s *memoryStore) Put(o model.Order) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.data[o.ID] = o
}

func (s *memoryStore) Get(id string) (model.Order, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	o, ok := s.data[id]
	return o, ok
}

// UpdateStatus mengubah status pesanan. paidAt dikosongkan untuk status
// selain paid supaya data tidak pernah bertentangan.
func (s *memoryStore) UpdateStatus(id string, status model.Status, paidAt string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	o, ok := s.data[id]
	if !ok {
		return
	}
	o.Status = status
	if status == model.StatusPaid && paidAt != "" {
		o.PaidAt = &paidAt
	}
	s.data[id] = o
}
