-- 000013: pembayaran QRIS DOKU Checkout untuk pesanan dari meja.
--
-- payment_attempts sebelumnya hanya untuk reservasi. Kolom reservation_id
-- dibuat nullable dan ditambah table_order_id; constraint memastikan setiap
-- attempt menargetkan tepat satu reservasi ATAU satu pesanan meja.
--
-- Nominal attempt pesanan meja dijaga FK komposit (table_order_id, amount) ke
-- (table_orders.id, total), sama seperti reservasi. Foreign key reservasi lama
-- tetap berlaku saat reservation_id terisi; saat NULL, PostgreSQL tidak
-- memeriksa FK tersebut (MATCH SIMPLE).
--
-- Tidak ada backfill: pesanan meja lama memakai QRIS statis dan tidak punya
-- payment attempt DOKU.

ALTER TABLE payment_attempts ALTER COLUMN reservation_id DROP NOT NULL;

ALTER TABLE payment_attempts
    ADD COLUMN table_order_id uuid UNIQUE REFERENCES table_orders (id) ON DELETE CASCADE;

ALTER TABLE table_orders
    ADD CONSTRAINT table_orders_id_total_unik UNIQUE (id, total);

ALTER TABLE payment_attempts
    ADD CONSTRAINT payment_attempts_table_order_nominal_sama
    FOREIGN KEY (table_order_id, amount)
    REFERENCES table_orders (id, total) ON DELETE CASCADE;

ALTER TABLE payment_attempts
    ADD CONSTRAINT payment_attempts_target_check
    CHECK ((reservation_id IS NULL) <> (table_order_id IS NULL));

COMMENT ON COLUMN payment_attempts.table_order_id IS
    'Target pesanan dari meja; NULL untuk attempt reservasi atau baris lama';
