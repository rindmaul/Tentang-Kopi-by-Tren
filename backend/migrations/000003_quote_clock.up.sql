-- 000003: hapus check expires_at > created_at pada quote.
--
-- Masa berlaku quote dihitung dari jam aplikasi (yang bisa diinjeksi pada
-- test), sedangkan created_at memakai jam database. Dua sumber waktu ini bisa
-- berbeda tanpa berarti datanya salah. Rentang reservasi (end_at > start_at)
-- tetap dijaga karena itu fakta bisnis, bukan soal jam.
ALTER TABLE reservation_quotes DROP CONSTRAINT IF EXISTS reservation_quotes_check1;
ALTER TABLE reservation_quotes DROP CONSTRAINT IF EXISTS reservation_quotes_check;
ALTER TABLE reservation_quotes
    ADD CONSTRAINT reservation_quotes_rentang_waktu CHECK (end_at > start_at);
