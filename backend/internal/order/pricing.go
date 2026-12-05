package order

import (
	"context"

	"github.com/tentang-kopi/backend/internal/model"
)

// priceItems mengambil harga dari katalog lalu menjumlahkan total.
// UnitPrice dari client diabaikan dengan sengaja.
func (s *Service) priceItems(ctx context.Context, req []model.OrderItem) ([]model.OrderItem, int64, error) {
	ids := make([]string, 0, len(req))
	for _, it := range req {
		ids = append(ids, it.MenuID)
	}
	found, err := s.Catalog.FindItems(ctx, ids)
	if err != nil {
		return nil, 0, &ErrInvalid{Message: err.Error()}
	}
	price := make(map[string]int64, len(found))
	for _, f := range found {
		price[f.ID] = f.Price
	}
	out := make([]model.OrderItem, 0, len(req))
	var total int64
	for _, it := range req {
		unit := price[it.MenuID]
		out = append(out, model.OrderItem{MenuID: it.MenuID, Qty: it.Qty, UnitPrice: unit})
		total += unit * int64(it.Qty)
	}
	return out, total, nil
}
