-- 000008: indeks untuk jalur baca yang diukur pada uji performa.
--
-- 1. Dashboard staf memakai cursor (created_at, id) DESC tanpa filter status.
-- 2. Ketersediaan memeriksa klaim aktif per resource pada rentang waktu.
CREATE INDEX reservations_created_idx ON reservations (created_at DESC, id DESC);
CREATE INDEX resource_claims_resource_range_idx
    ON resource_claims (resource_id, start_at, end_at) WHERE active;
