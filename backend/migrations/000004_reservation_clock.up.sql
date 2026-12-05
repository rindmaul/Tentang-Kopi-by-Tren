-- 000004: lepas check payment_deadline >= created_at pada reservasi.
--
-- Deadline pembayaran ditetapkan dari jam bisnis aplikasi (bisa diinjeksi pada
-- test), sedangkan created_at memakai jam database. Keduanya bisa berbeda
-- tanpa berarti datanya salah. Rentang reservasi tetap dijaga dengan nama
-- eksplisit supaya pesan errornya jelas.
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_check1;
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_check;
ALTER TABLE reservations
    ADD CONSTRAINT reservations_rentang_waktu CHECK (end_at > start_at);
