-- 000002: jam buka terstruktur untuk perhitungan ketersediaan.
--
-- site_settings.hours menyimpan teks untuk ditampilkan ("Senin–Kamis",
-- "10.00–21.00"). Perhitungan slot butuh jam numerik per hari, jadi disimpan
-- terpisah supaya tampilan dan aturan tidak perlu saling menebak.
ALTER TABLE site_settings
    ADD COLUMN booking_hours jsonb NOT NULL DEFAULT '[]'::jsonb;
