package order

import (
	"errors"
	"sync"

	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payments"
)

// Store menyimpan pesanan. Interface ini supaya tests bisa memakai stub.
type Store interface {
	Put(o model.Order)
	// PutIfAbsent menolak order yang id atau invoice-nya sudah dipakai.
	PutIfAbsent(o model.Order) error
	Get(id string) (model.Order, bool)
	// GetByInvoice mencari order lewat invoice_number, yang adalah satu-satunya
	// identifier yang dibawa notifikasi DOKU.
	GetByInvoice(invoiceNo string) (model.Order, bool)
	UpdatePayment(id string, result payments.Result)
	UpdateStatus(id string, status model.Status, paidAt string)
}

// ErrInvoiceTaken menandai nomor invoice yang sudah dipakai. DOKU menolak
// invoice duplikat, jadi ini harus jadi error, bukan menimpa order lama.
var ErrInvoiceTaken = errors.New("nomor invoice sudah dipakai")

// memoryStore adalah penyimpanan in-memory dengan RWMutex.
//
// Batas yang diketahui: data hilang saat restart dan tidak dibagi antar
// instance. Ganti dengan database sebelum pembayaran sungguhan dipakai.
type memoryStore struct {
	mu   sync.RWMutex
	data map[string]model.Order
	// byInvoice indeks invoice_number -> id order. Notifikasi DOKU hanya
	// membawa invoice_number, bukan id internal kita.
	byInvoice map[string]string
}

func newStore() *memoryStore {
	return &memoryStore{data: map[string]model.Order{}, byInvoice: map[string]string{}}
}

// NewMemoryStore mengembalikan Store in-memory untuk penggunaan lokal.
func NewMemoryStore() Store { return newStore() }

// PutIfAbsent menyimpan order hanya kalau id dan invoice belum dipakai.
//
// Dibungkus dalam satu lock supaya pengecekan dan penulisan tidak bisa
// terpisah: dua request paralel dengan invoice sama akan saling menimpa kalau
// dicek lalu tulis di dua langkah.
func (s *memoryStore) PutIfAbsent(o model.Order) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.data[o.ID]; exists {
		return ErrInvoiceTaken
	}
	if id, exists := s.byInvoice[o.InvoiceNo]; exists {
		if _, live := s.data[id]; live {
			return ErrInvoiceTaken
		}
	}
	s.data[o.ID] = o
	s.byInvoice[o.InvoiceNo] = o.ID
	return nil
}

func (s *memoryStore) Put(o model.Order) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.data[o.ID] = o
	s.byInvoice[o.InvoiceNo] = o.ID
}

func (s *memoryStore) Get(id string) (model.Order, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	o, ok := s.data[id]
	return o, ok
}

// GetByInvoice mencari order lewat invoice_number DOKU.
func (s *memoryStore) GetByInvoice(invoiceNo string) (model.Order, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	id, ok := s.byInvoice[invoiceNo]
	if !ok {
		return model.Order{}, false
	}
	o, ok := s.data[id]
	return o, ok
}

// UpdateStatus mengubah status pesanan. paidAt dikosongkan untuk status
// selain paid supaya data tidak pernah bertentangan.
func (s *memoryStore) UpdateStatus(id string, status model.Status, paidAt string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	o, ok := s.data[id]
	if !ok || o.Status == model.StatusPaid {
		return
	}
	o.Status = status
	if status == model.StatusPaid && paidAt != "" {
		o.PaidAt = &paidAt
	}
	s.data[id] = o
}
