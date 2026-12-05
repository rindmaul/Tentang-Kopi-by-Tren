-- 000010: paket F&B tanpa biaya ruang, dengan ambang belanja menu.
ALTER TABLE reservation_packages
    ADD COLUMN IF NOT EXISTS min_spend bigint NOT NULL DEFAULT 0
    CHECK (min_spend >= 0);
