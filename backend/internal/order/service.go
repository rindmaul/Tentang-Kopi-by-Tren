package order

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payments"
)

// Service membuat pesanan, menghitung total dari katalog, lalu meminta
// pembayaran ke gateway.
type Service struct {
	Catalog  catalog.Repository
	Payments payments.Gateway
	Store    Store
	Clock    func() time.Time
	Expiry   time.Duration
}

// maxInvoiceAttempts membatasi percobaan memesan nomor invoice unik.
//
// Suffix acak membuat tabrakan sangat tidak mungkin; batas ini cuma supaya ada
// jalur keluar kalau crypto/rand terus mengembalikan nilai sama.
const maxInvoiceAttempts = 5

// Create memvalidasi request, menghitung total, memesan nomor invoice, lalu
// membuat pembayaran.
//
// Urutan disengaja: validasi dan perhitungan dulu, pemesanan invoice kedua,
// side effect ke payment gateway belakangan. Invalidasi dulu supaya input buruk
// tidak pernah menyentuh DOKU; invoice dipesan sebelum Charge supaya dua
// request paralel tidak bisa mendapat invoice yang sama.
func (s *Service) Create(ctx context.Context, req model.CreateOrderRequest) (model.CreateOrderResponse, error) {
	if err := req.Validate(); err != nil {
		return model.CreateOrderResponse{}, err
	}
	items, total, err := s.priceItems(ctx, req.Items)
	if err != nil {
		return model.CreateOrderResponse{}, err
	}
	o, err := s.reserve(items, total, channelOf(req.Channel))
	if err != nil {
		return model.CreateOrderResponse{}, err
	}
	res, err := s.Payments.Charge(ctx, payments.Charge{
		InvoiceNo: o.InvoiceNo,
		Amount:    total,
		Customer:  customerOf(req.Contact),
	})
	if err != nil {
		// Order tetap ada dengan status pending supaya tidak ada pembayaran yang
		// masuk ke invoice tanpa jejak. Ia akan expired sendiri.
		return model.CreateOrderResponse{}, &ErrPayment{Err: err}
	}
	// Gateway adalah sumber kebenaran untuk masa berlaku kalau ia mengirimnya.
	// DOKU Direct API VA tidak mengirimnya saat create, jadi nilainya biasanya
	// tetap expiry lokal yang sudah dikirim sebagai expired_time.
	if res.ExpiresAt != "" {
		o.ExpiryAt = res.ExpiresAt
	}
	return model.CreateOrderResponse{
		Order:      o,
		PaymentURL: res.RedirectURL,
		ExpiresAt:  o.ExpiryAt,
		Channel:    o.Channel,
	}, nil
}

// reserve memesan nomor invoice unik di store dan mengembalikan order yang
// sudah tercatat.
//
// Idempoten di sisi store: PutIfAbsent menolak invoice yang sudah dipakai, jadi
// tabrakan ditangani dengan membuat nomor baru, bukan menimpa order lama.
func (s *Service) reserve(items []model.OrderItem, total int64, channel string) (model.Order, error) {
	now := s.now()
	for attempt := 0; attempt < maxInvoiceAttempts; attempt++ {
		invoice := newInvoice()
		o := model.Order{
			ID:        "ord_" + invoice,
			Items:     items,
			Total:     total,
			Status:    model.StatusPending,
			Channel:   channel,
			InvoiceNo: invoice,
			CreatedAt: now.Format(time.RFC3339),
			ExpiryAt:  now.Add(s.expiry()).Format(time.RFC3339),
		}
		if err := s.Store.PutIfAbsent(o); err != nil {
			if isInvoiceTaken(err) {
				continue
			}
			return model.Order{}, err
		}
		return o, nil
	}
	return model.Order{}, fmt.Errorf("tidak bisa membuat nomor invoice unik dalam %d percobaan", maxInvoiceAttempts)
}

// isInvoiceTaken melaporkan apakah error berasal dari bentrok invoice.
func isInvoiceTaken(err error) bool { return errors.Is(err, ErrInvoiceTaken) }
