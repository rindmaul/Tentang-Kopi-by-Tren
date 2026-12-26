-- Rollback 000013. Attempt pembayaran milik pesanan meja dihapus karena skema
-- lama tidak dapat menyimpannya; reservasi tidak tersentuh.

DELETE FROM payment_attempts WHERE table_order_id IS NOT NULL;

ALTER TABLE payment_attempts DROP CONSTRAINT IF EXISTS payment_attempts_target_check;
ALTER TABLE payment_attempts DROP CONSTRAINT IF EXISTS payment_attempts_table_order_nominal_sama;
ALTER TABLE payment_attempts DROP COLUMN IF EXISTS table_order_id;
ALTER TABLE table_orders DROP CONSTRAINT IF EXISTS table_orders_id_total_unik;

ALTER TABLE payment_attempts ALTER COLUMN reservation_id SET NOT NULL;
