-- 000011: pesanan dari meja (scan QR). Semula 000010; dinomori ulang karena main
-- memakai 000010_package_min_spend.
--
-- Pembayaran QRIS memakai QRIS statis kafe: pelanggan mengetik nominal sendiri,
-- jadi tidak ada data gateway yang bisa dicocokkan otomatis. Uang dinyatakan
-- masuk hanya oleh staf yang melihat aplikasi merchant.
--
-- Aturan yang ditegakkan database (bukan hanya kode):
--  * nomor meja dan token meja unik; token acak, tidak bisa ditebak dari nomor;
--  * nomor pesanan harian unik per tanggal bisnis;
--  * satu sesi tamu paling banyak satu pesanan QRIS yang belum lunas, baik
--    yang menunggu dibayar maupun yang sedang dicek kasir;
--  * pesanan QRIS wajib punya batas waktu bayar, pesanan kasir tidak;
--  * status "dicek kasir" hanya untuk QRIS yang sudah diklaim pelanggan.
--
-- Semua timestamp timestamptz, semua uang bigint rupiah.

CREATE TABLE dining_tables (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    number     integer NOT NULL CHECK (number BETWEEN 1 AND 999),
    area       text NOT NULL DEFAULT '' CHECK (char_length(area) <= 40),
    token      text NOT NULL UNIQUE CHECK (char_length(token) BETWEEN 16 AND 64),
    active     boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT dining_tables_nomor_unik UNIQUE (number)
);

-- Nomor pesanan diulang tiap hari supaya mudah dipanggil ("pesanan 021").
CREATE TABLE table_order_counters (
    business_date date PRIMARY KEY,
    last_no       integer NOT NULL DEFAULT 0 CHECK (last_no >= 0)
);

CREATE TABLE table_orders (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_date      date NOT NULL,
    order_no           integer NOT NULL CHECK (order_no > 0),
    table_id           uuid NOT NULL REFERENCES dining_tables (id) ON DELETE RESTRICT,
    session_id         uuid NOT NULL REFERENCES guest_sessions (id) ON DELETE RESTRICT,
    customer_name      text NOT NULL CHECK (char_length(customer_name) BETWEEN 1 AND 40),
    payment_method     text NOT NULL CHECK (payment_method IN ('qris', 'cashier')),
    status             text NOT NULL CHECK (status IN (
                           'awaiting_payment', 'awaiting_cashier', 'payment_review', 'queued',
                           'preparing', 'delivering', 'completed', 'cancelled', 'expired')),
    total              bigint NOT NULL CHECK (total > 0),
    currency           text NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
    -- Batas bayar QRIS yang belum pernah diklaim. Setelah pelanggan menekan
    -- "Saya sudah bayar", hanya staf yang boleh mengakhiri pesanannya.
    payment_deadline   timestamptz,
    -- Terakhir pelanggan menekan "Saya sudah bayar".
    payment_claimed_at timestamptz,
    -- Terakhir kasir menandai uangnya belum masuk.
    payment_missing_at timestamptz,
    paid_at            timestamptz,
    paid_by            text,
    queued_at          timestamptz,
    preparing_at       timestamptz,
    delivering_at      timestamptz,
    completed_at       timestamptz,
    cancelled_at       timestamptz,
    cancel_reason      text,
    refund_required    boolean NOT NULL DEFAULT false,
    refunded_at        timestamptz,
    refund_reference   text,
    version            integer NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT table_orders_nomor_harian_unik UNIQUE (business_date, order_no),
    CONSTRAINT table_orders_deadline_sesuai_metode
        CHECK ((payment_method = 'qris') = (payment_deadline IS NOT NULL)),
    CONSTRAINT table_orders_dicek_hanya_qris_diklaim
        CHECK (status <> 'payment_review'
               OR (payment_method = 'qris' AND payment_claimed_at IS NOT NULL)),
    CONSTRAINT table_orders_belum_masuk_setelah_klaim
        CHECK (payment_missing_at IS NULL OR payment_claimed_at IS NOT NULL)
);
CREATE INDEX table_orders_status_idx ON table_orders (status, created_at);
CREATE INDEX table_orders_table_idx ON table_orders (table_id, created_at DESC);
CREATE INDEX table_orders_session_idx ON table_orders (session_id, created_at DESC);
CREATE INDEX table_orders_tanggal_idx ON table_orders (business_date, created_at DESC);
CREATE UNIQUE INDEX table_orders_satu_qris_belum_bayar
    ON table_orders (session_id) WHERE status IN ('awaiting_payment', 'payment_review');

CREATE TABLE table_order_items (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id   uuid NOT NULL REFERENCES table_orders (id) ON DELETE CASCADE,
    line_no    integer NOT NULL CHECK (line_no >= 1),
    item_id    text NOT NULL,
    name       text NOT NULL,
    -- Cafe Latte dingin dan hangat bernama sama di katalog; tanpa kolom ini
    -- barista tidak bisa membedakannya.
    serving    text NOT NULL DEFAULT '' CHECK (serving IN ('', 'iced', 'hot')),
    quantity   integer NOT NULL CHECK (quantity BETWEEN 1 AND 20),
    base_price bigint NOT NULL CHECK (base_price >= 0),
    unit_price bigint NOT NULL CHECK (unit_price >= base_price),
    line_total bigint NOT NULL CHECK (line_total = unit_price * quantity),
    add_ons    jsonb NOT NULL DEFAULT '[]'::jsonb,
    note       text NOT NULL DEFAULT '' CHECK (char_length(note) <= 120),
    UNIQUE (order_id, line_no)
);

DO $$
DECLARE
    tabel text;
BEGIN
    FOREACH tabel IN ARRAY ARRAY['dining_tables', 'table_orders']
    LOOP
        EXECUTE format(
            'CREATE TRIGGER %I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
            tabel, tabel);
    END LOOP;
END;
$$;
