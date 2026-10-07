package order

import (
	"context"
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

// Create memvalidasi request, menghitung total, menyimpan pesanan, lalu
// membuat invoice pembayaran.
//
// Urutan disengaja: validasi dan perhitungan dulu, side effect ke payment
// gateway belakangan supaya input buruk tidak pernah menyentuh DOKU.
func (s *Service) Create(ctx context.Context, req model.CreateOrderRequest) (model.CreateOrderResponse, error) {
	if err := req.Validate(); err != nil {
		return model.CreateOrderResponse{}, err
	}
	items, total, err := s.priceItems(ctx, req.Items)
	if err != nil {
		return model.CreateOrderResponse{}, err
	}
	o := model.Order{
		Items:     items,
		Total:     total,
		Status:    model.StatusPending,
		Channel:   channelOf(req.Channel),
		InvoiceNo: newInvoice(),
		CreatedAt: s.now().Format(time.RFC3339),
		ExpiryAt:  s.now().Add(s.expiry()).Format(time.RFC3339),
	}
	res, err := s.Payments.Charge(ctx, payments.Charge{
		InvoiceNo: o.InvoiceNo,
		Amount:    total,
		Customer:  customerOf(req.Contact),
	})
	if err != nil {
		return model.CreateOrderResponse{}, &ErrPayment{Err: err}
	}
	o.ID = "ord_" + o.InvoiceNo
	if s.Store != nil {
		s.Store.Put(o)
	}
	return model.CreateOrderResponse{
		Order:      o,
		PaymentURL: res.RedirectURL,
		ExpiresAt:  o.ExpiryAt,
		Channel:    o.Channel,
	}, nil
}
