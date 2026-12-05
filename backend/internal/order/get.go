package order

import (
	"context"
	"time"

	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payments"
)

// Get mengembalikan pesanan tersimpan beserta status terbaru dari gateway
// supaya frontend tidak perlu contacting DOKU secara langsung.
func (s *Service) Get(ctx context.Context, id string) (model.CreateOrderResponse, error) {
	if s.Store == nil {
		return model.CreateOrderResponse{}, &ErrNotFound{Message: "pesanan tidak ditemukan"}
	}
	o, ok := s.Store.Get(id)
	if !ok {
		return model.CreateOrderResponse{}, &ErrNotFound{Message: "pesanan tidak ditemukan"}
	}
	s.refreshStatus(ctx, &o)
	o, _ = s.Store.Get(id)
	return model.CreateOrderResponse{
		Order: o, Channel: o.Channel, PaymentURL: o.PaymentURL, ExpiresAt: o.ExpiryAt,
	}, nil
}

// refreshStatus mengecek status ke gateway hanya untuk pesanan yang belum
// selesai. Status final tidak ditimpa.
//
// Kegagalan gateway sengaja tidak menggagalkan request: pesanan tetap bisa
// dibaca, dan notifikasi DOKU tetap bisa menandainya paid.
func (s *Service) refreshStatus(ctx context.Context, o *model.Order) {
	if o.Status != model.StatusPending || s.Payments == nil {
		return
	}
	status, err := s.Payments.Status(ctx, o.InvoiceNo)
	if err != nil || status == payments.StatusUnknown {
		return
	}
	mapped := toModelStatus(status)
	if mapped == o.Status {
		return
	}
	o.Status = mapped
	if mapped == model.StatusPaid {
		now := s.now().Format(time.RFC3339)
		o.PaidAt = &now
	}
	s.Store.UpdateStatus(o.ID, o.Status, nowOrEmpty(o.PaidAt))
}

// toModelStatus memetakan status payments ke status order.
func toModelStatus(s payments.Status) model.Status {
	switch s {
	case payments.StatusPaid:
		return model.StatusPaid
	case payments.StatusExpired:
		return model.StatusExpired
	case payments.StatusFailed:
		return model.StatusFailed
	case payments.StatusRefunded:
		return model.StatusRefunded
	default:
		return model.StatusPending
	}
}
