-- 000005: waktu pembayaran terverifikasi pada payment attempt.
--
-- Reservation response memuat payment.paidAt, dan nilainya hanya diisi setelah
-- bukti pembayaran terverifikasi (fase 7). Nullable karena attempt baru dibuat
-- sebelum pembayaran ada.
ALTER TABLE payment_attempts ADD COLUMN paid_at timestamptz;
