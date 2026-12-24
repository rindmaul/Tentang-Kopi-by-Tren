-- 000012: simpan hasil DOKU Checkout (QRIS-only) pada payment attempt.
--
-- Kolom baru bersifat aditif. Baris lama (QRIS Direct) tetap dapat dibaca dan
-- diberi label qris_direct lewat default. Baris baru dari reservasi akan
-- menulis payment_product = 'doku_checkout_qris'.
ALTER TABLE payment_attempts
    ADD COLUMN payment_product text NOT NULL DEFAULT 'qris_direct',
    ADD COLUMN checkout_url text;

ALTER TABLE payment_attempts
    ADD CONSTRAINT payment_attempts_payment_product_check
    CHECK (payment_product IN ('qris_direct', 'doku_checkout_qris'));

COMMENT ON COLUMN payment_attempts.payment_product IS
    'Produk pembayaran: qris_direct (legacy) atau doku_checkout_qris';
COMMENT ON COLUMN payment_attempts.checkout_url IS
    'URL halaman pembayaran DOKU Checkout; null untuk attempt QRIS Direct/mock';
