package httpapi

import (
	"errors"
	"io"
	"net/http"

	"github.com/tentang-kopi/backend/internal/apierr"
	"github.com/tentang-kopi/backend/internal/payment"
)

// maxNotificationBody membatasi body notifikasi menjadi 256 KiB.
const maxNotificationBody = 256 << 10

// DokuNotification melayani POST /v1/payments/doku/notification.
//
// Handler hanya membaca body sekali, memverifikasi lewat service, lalu
// membalas 200 setelah baris inbox dan job tersimpan (commit). Bila database
// gagal, balasan 503 supaya DOKU mengirim ulang.
func (h *Handler) DokuNotification(w http.ResponseWriter, r *http.Request) {
	if h.Payments == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodePaymentDisabled, "pembayaran belum aktif")
		return
	}
	limited := http.MaxBytesReader(w, r.Body, maxNotificationBody)
	body, err := io.ReadAll(limited)
	if err != nil {
		writeError(w, r, http.StatusRequestEntityTooLarge, "body_too_large", "body notifikasi melebihi 256 KiB")
		return
	}

	status, err := h.Payments.Ingest(r.Context(), r.Header, body)
	if err != nil {
		if errors.Is(err, payment.ErrInvalidSignature) {
			h.log().Warn("notifikasi ditolak", "error", err)
			writeError(w, r, http.StatusUnauthorized, "invalid_signature", "tanda tangan notifikasi tidak valid")
			return
		}
		h.log().Error("penerimaan notifikasi gagal", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "bukti pembayaran belum tersimpan")
		return
	}

	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]string{"status": string(status)})
}

// PaymentRefresh melayani POST /v1/reservations/{id}/payment-refresh.
//
// Ini hanya mengantrekan job rekonsiliasi; tidak pernah menyentuh DOKU dari
// request pelanggan.
func (h *Handler) PaymentRefresh(w http.ResponseWriter, r *http.Request) {
	if h.Payments == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "reservasi belum tersedia")
		return
	}
	guest, apiErr := h.requireGuest(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	if !isCSRFValid(r, guest) {
		writeError(w, r, http.StatusForbidden, apierr.CodeCSRFFailed, "token CSRF tidak cocok")
		return
	}
	id := r.PathValue("id")
	if !uuidPattern.MatchString(id) {
		writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "reservasi tidak ditemukan")
		return
	}

	queued, err := h.Payments.QueueRefresh(r.Context(), id, guest.ID)
	if err != nil {
		if errors.Is(err, payment.ErrNotFound) {
			writeError(w, r, http.StatusNotFound, apierr.CodeNotFound, "reservasi tidak ditemukan")
			return
		}
		h.log().Error("antre rekonsiliasi", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "status pembayaran belum bisa diperiksa")
		return
	}
	_ = queued
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusAccepted, map[string]any{"status": "queued", "retryAfterSeconds": 10})
}
