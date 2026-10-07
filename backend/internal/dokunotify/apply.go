package dokunotify

import (
	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/model"
)

// apply menyimpan status pesanan dari notifikasi.
//
// Notifikasi ulang untuk pesanan yang sudah paid harus diabaikan agar tidak
// menimpa data.
func (h *Handler) apply(n doku.Notification) {
	if h.Orders == nil || n.Order.ID == "" {
		return
	}
	o, ok := h.Orders.Get(n.Order.ID)
	if !ok {
		h.fail(errUnknownOrder(n.Order.ID))
		return
	}
	status := mapStatus(n.Order.Status, n.Payment.Status)
	if o.Status == model.StatusPaid || status == model.StatusPending {
		return
	}
	paidAt := ""
	if status == model.StatusPaid && h.Clock != nil {
		paidAt = h.Clock()
	}
	h.Orders.UpdateStatus(o.ID, status, paidAt)
}

// mapStatus menerjemahkan status DOKU pada order dan payment.
func mapStatus(orderStatus, paymentStatus string) model.Status {
	if paymentStatus == "Pending" || orderStatus == "Pending" {
		return model.StatusPending
	}
	switch orderStatus {
	case "Paid":
		return model.StatusPaid
	case "Expired":
		return model.StatusExpired
	case "Canceled":
		return model.StatusCanceled
	case "Failed":
		return model.StatusFailed
	case "Refunded":
		return model.StatusRefunded
	default:
		return model.StatusPending
	}
}

type errUnknownOrder string

func (e errUnknownOrder) Error() string { return "pesanan tidak ditemukan: " + string(e) }

func (h *Handler) fail(err error) {
	if h.OnError != nil {
		h.OnError(err)
	}
}
