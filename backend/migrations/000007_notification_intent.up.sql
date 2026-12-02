-- 000007: niat pengiriman email (delivery intent).
--
-- Retry otomatis memakai idempotency key yang sama supaya Resend tidak
-- mengirim duplikat. Kirim ulang manual oleh staf menaikkan delivery_intent
-- sehingga memakai key baru dan benar-benar mengirim lagi.
ALTER TABLE notifications
    ADD COLUMN delivery_intent integer NOT NULL DEFAULT 1
    CHECK (delivery_intent >= 1);

CREATE INDEX notifications_retry_idx ON notifications (status, updated_at)
    WHERE status IN ('queued', 'failed');
