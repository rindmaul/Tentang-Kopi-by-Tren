// Package dokunotify menangani notifikasi pembayaran dari DOKU.
//
// Ini handler HTTP, bukan domain. Validasi signature ada di package doku;
// package ini hanya menerjemahkan payload menjadi aksi pada order.
package dokunotify

import (
	"io"
	"net/http"

	"github.com/tentang-kopi/backend/internal/doku"
	"github.com/tentang-kopi/backend/internal/model"
)

// Handler menerima notifikasi DOKU.
type Handler struct {
	Verify  SignatureVerifier
	Orders  OrderStore
	Clock   func() string
	OnError func(error)
}

// SignatureVerifier mengecek signature notifikasi.
type SignatureVerifier interface {
	VerifyNotification(requestID, timestamp, target string, body []byte, got string) error
}

// OrderStore menyimpan status pesanan.
//
// GetByInvoice wajib ada karena DOKU hanya mengirim invoice_number di
// notifikasi, bukan id internal yang kita buat sendiri.
type OrderStore interface {
	GetByInvoice(invoiceNo string) (model.Order, bool)
	UpdateStatus(id string, status model.Status, paidAt string)
}

// Serve menerima POST dari DOKU pada notification URL.
//
// Urutan wajib: baca body sekali, verifikasi signature dulu, baru parse dan
// simpan. Ganti urutan ini dan notifikasi palsu bisa mengubah status order.
func (h *Handler) Serve(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 256<<10))
	if err != nil {
		h.fail(err)
		writeAck(w, http.StatusBadRequest, "4000700", "bad_request")
		return
	}
	// Header DOKU non-SNAP tidak berawalan X-.
	err = h.Verify.VerifyNotification(
		r.Header.Get("Request-Id"),
		r.Header.Get("Request-Timestamp"),
		r.URL.Path,
		body,
		r.Header.Get("Signature"),
	)
	if err != nil {
		h.fail(err)
		writeAck(w, http.StatusUnauthorized, "4000701", "invalid_signature")
		return
	}
	var notif doku.Notification
	if err := decode(body, &notif); err != nil {
		h.fail(err)
		writeAck(w, http.StatusBadRequest, "4000702", "invalid_payload")
		return
	}
	if err := h.apply(notif); err != nil {
		h.fail(err)
		// 503 dengan 5000700 supaya DOKU mencoba lagi. 200 di sini berarti
		// pembayaran hilang tanpa pernah tersimpan.
		writeAck(w, http.StatusServiceUnavailable, "5000700", "processing_failed")
		return
	}
	writeAck(w, http.StatusOK, "2000700", "success")
}
