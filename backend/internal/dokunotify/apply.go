package dokunotify

import (
	"fmt"

	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payments"
)

// apply menyimpan status pesanan dari notifikasi.
//
// Notifikasi ulang untuk pesanan yang sudah paid harus diabaikan agar tidak
// menimpa data.
//
// Order yang tidak ditemukan dikembalikan sebagai error, bukan diabaikan:
// DOKU berhenti mencoba ulang setelah menerima 2xx, jadi membalas sukses
// untuk order yang tidak ada membuang pembayaran tanpa jejak.
func (h *Handler) apply(n doku.Notification) error {
	if h.Orders == nil || n.Order.InvoiceNumber == "" {
		return nil
	}
	// DOKU hanya membawa invoice_number, bukan id internal kita.
	o, ok := h.Orders.GetByInvoice(n.Order.InvoiceNumber)
	if !ok {
		return errUnknownOrder(n.Order.InvoiceNumber)
	}
	status := mapStatus(n.Transaction.Status)
	if o.Status == model.StatusPaid || status == model.StatusPending {
		return nil
	}
	if status == model.StatusPaid && !amountMatches(n, o) {
		// Jangan tandai paid kalau nominalnya berbeda. Ini butuh penanganan
		// manusia, jadi laporkan dan biarkan pesanan pending.
		return errAmountMismatch{n.Order.InvoiceNumber, int64(n.Order.Amount), o.Total}
	}
	paidAt := ""
	if status == model.StatusPaid && h.Clock != nil {
		paidAt = h.Clock()
	}
	h.Orders.UpdateStatus(o.ID, status, paidAt)
	return nil
}

// amountMatches membandingkan nominal yang dibayar DOKU dengan total pesanan.
//
// Tanpa ini, notifikasi untuk invoice yang mirip tapi berbeda nominal akan
// menandai pesanan sebagai paid.
func amountMatches(n doku.Notification, o model.Order) bool {
	if n.Order.Amount == 0 {
		// DOKU tidak selalu mengirim nominal. Tidak bisa diverifikasi, tapi
		// menolak akan menggantung order yang pembayarannya benar.
		return true
	}
	return int64(n.Order.Amount) == o.Total
}

// mapStatus menerjemahkan transaction.status DOKU ke status order.
//
// Memakai pemetaan yang sama dengan polling supaya webhook dan polling tidak
// bisa menghasilkan status berbeda untuk pembayaran yang sama.
func mapStatus(dokuStatus string) model.Status {
	switch doku.FromDokuStatus(dokuStatus) {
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

type errUnknownOrder string

func (e errUnknownOrder) Error() string { return "pesanan tidak ditemukan: " + string(e) }

// errAmountMismatch menandai nominal DOKU yang tidak sama dengan total.
type errAmountMismatch struct {
	Invoice string
	Got     int64
	Want    int64
}

func (e errAmountMismatch) Error() string {
	return fmt.Sprintf("nominal tidak cocok untuk %s: doku=%d order=%d", e.Invoice, e.Got, e.Want)
}

func (h *Handler) fail(err error) {
	if h.OnError != nil {
		h.OnError(err)
	}
}
