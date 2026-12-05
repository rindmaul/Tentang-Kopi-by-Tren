-- 000001_init: skema dasar reservasi, pembayaran, pekerjaan, dan staf.
--
-- Aturan yang ditegakkan database (bukan hanya kode):
--  * tidak ada dua klaim aktif yang tumpang tindih untuk resource yang sama
--    (EXCLUDE USING gist + btree_gist);
--  * nominal pembayaran harus sama dengan total reservasi (FK komposit);
--  * satu sesi tamu hanya boleh punya satu reservasi awaiting_payment;
--  * satu payment attempt per reservasi;
--  * satu notifikasi otomatis per reservasi, penerima, dan event;
--  * semua timestamp timestamptz, semua uang bigint rupiah.

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE menu_categories (
    id          text PRIMARY KEY,
    label       text NOT NULL,
    description text NOT NULL DEFAULT '',
    sort_order  integer NOT NULL,
    revision    bigint NOT NULL DEFAULT 1,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE menu_items (
    id             text PRIMARY KEY,
    category_id    text NOT NULL REFERENCES menu_categories (id) ON DELETE RESTRICT,
    name           text NOT NULL,
    price          bigint NOT NULL CHECK (price >= 0),
    max_price      bigint CHECK (max_price IS NULL OR max_price >= price),
    drink_eligible boolean NOT NULL DEFAULT false,
    extra_eligible boolean NOT NULL DEFAULT false,
    active         boolean NOT NULL DEFAULT true,
    presentation   jsonb NOT NULL DEFAULT '{}'::jsonb,
    revision       bigint NOT NULL DEFAULT 1,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX menu_items_category_idx ON menu_items (category_id, name);

CREATE TABLE site_settings (
    id           smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    name         text NOT NULL,
    address      text NOT NULL,
    instagram    text NOT NULL,
    whatsapp     text,
    maps         text,
    timezone     text NOT NULL DEFAULT 'Asia/Jakarta',
    hours        jsonb NOT NULL DEFAULT '[]'::jsonb,
    featured_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
    revision     bigint NOT NULL DEFAULT 1,
    updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reservation_packages (
    id               text PRIMARY KEY,
    price            bigint NOT NULL CHECK (price >= 0),
    currency         text NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
    duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
    max_guests       integer NOT NULL CHECK (max_guests > 0),
    included_drinks  integer NOT NULL CHECK (included_drinks >= 0),
    included_platters integer NOT NULL CHECK (included_platters >= 0),
    revision         bigint NOT NULL DEFAULT 1,
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reservation_options (
    kind       text NOT NULL CHECK (kind IN ('room_preference', 'table_layout', 'purpose')),
    id         text NOT NULL,
    label      text NOT NULL,
    sort_order integer NOT NULL,
    active     boolean NOT NULL DEFAULT true,
    PRIMARY KEY (kind, id)
);

CREATE TABLE resources (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name       text NOT NULL,
    active     boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX resources_satu_aktif ON resources (active) WHERE active;

CREATE TABLE guest_sessions (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash   bytea NOT NULL UNIQUE,
    csrf_hash    bytea NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL,
    CHECK (expires_at > created_at)
);
CREATE INDEX guest_sessions_expiry_idx ON guest_sessions (expires_at);

CREATE TABLE reservation_quotes (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id        uuid NOT NULL REFERENCES guest_sessions (id) ON DELETE CASCADE,
    resource_id       uuid NOT NULL REFERENCES resources (id),
    request           jsonb NOT NULL,
    pricing           jsonb NOT NULL,
    total             bigint NOT NULL CHECK (total >= 0),
    currency          text NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
    config_revision   bigint NOT NULL,
    start_at          timestamptz NOT NULL,
    end_at            timestamptz NOT NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    expires_at        timestamptz NOT NULL,
    consumed_at       timestamptz,
    CHECK (end_at > start_at),
    CHECK (expires_at > created_at)
);
CREATE INDEX reservation_quotes_session_idx ON reservation_quotes (session_id, created_at DESC);

CREATE TABLE reservations (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code                  text NOT NULL UNIQUE,
    session_id            uuid NOT NULL REFERENCES guest_sessions (id) ON DELETE RESTRICT,
    resource_id           uuid NOT NULL REFERENCES resources (id),
    customer_name         text NOT NULL,
    customer_email        text NOT NULL,
    customer_phone        text NOT NULL,
    customer_organization text,
    notes                 text,
    start_at              timestamptz NOT NULL,
    end_at                timestamptz NOT NULL,
    room_preference       text NOT NULL,
    table_layout          text NOT NULL,
    purpose               text NOT NULL,
    guest_count           integer NOT NULL CHECK (guest_count BETWEEN 1 AND 25),
    status                text NOT NULL CHECK (status IN (
                              'awaiting_payment', 'confirmed', 'expired',
                              'payment_failed', 'payment_review', 'cancelled')),
    total                 bigint NOT NULL CHECK (total >= 0),
    currency              text NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
    package_snapshot      jsonb NOT NULL,
    payment_deadline      timestamptz NOT NULL,
    version               integer NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    confirmed_at          timestamptz,
    cancelled_at          timestamptz,
    cancel_reason         text,
    CHECK (end_at > start_at),
    CHECK (payment_deadline >= created_at),
    -- dipakai FK komposit dari payment_attempts supaya nominal wajib sama
    CONSTRAINT reservations_id_total_key UNIQUE (id, total)
);
CREATE INDEX reservations_schedule_idx ON reservations (start_at, end_at);
CREATE INDEX reservations_status_idx ON reservations (status, start_at);
CREATE INDEX reservations_session_idx ON reservations (session_id, created_at DESC);
CREATE UNIQUE INDEX reservations_satu_belum_bayar
    ON reservations (session_id) WHERE status = 'awaiting_payment';

CREATE TABLE reservation_items (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id    uuid NOT NULL REFERENCES reservations (id) ON DELETE CASCADE,
    item_id           text NOT NULL,
    name              text NOT NULL,
    selection         text NOT NULL CHECK (selection IN ('drink', 'platter', 'extra')),
    quantity          integer NOT NULL CHECK (quantity >= 0),
    included_quantity integer NOT NULL CHECK (included_quantity >= 0),
    charged_quantity  integer NOT NULL CHECK (charged_quantity >= 0),
    unit_price        bigint NOT NULL CHECK (unit_price >= 0),
    line_total        bigint NOT NULL CHECK (line_total >= 0),
    UNIQUE (reservation_id, item_id, selection)
);

CREATE TABLE staff_blocks (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id uuid NOT NULL REFERENCES resources (id),
    start_at    timestamptz NOT NULL,
    end_at      timestamptz NOT NULL,
    reason      text NOT NULL,
    created_by  text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (end_at > start_at)
);
CREATE INDEX staff_blocks_range_idx ON staff_blocks (start_at, end_at);

CREATE TABLE resource_claims (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id    uuid NOT NULL REFERENCES resources (id),
    start_at       timestamptz NOT NULL,
    end_at         timestamptz NOT NULL,
    active         boolean NOT NULL DEFAULT true,
    reservation_id uuid REFERENCES reservations (id) ON DELETE CASCADE,
    staff_block_id uuid REFERENCES staff_blocks (id) ON DELETE CASCADE,
    created_at     timestamptz NOT NULL DEFAULT now(),
    released_at    timestamptz,
    CHECK (end_at > start_at),
    CHECK ((reservation_id IS NULL) <> (staff_block_id IS NULL)),
    CONSTRAINT resource_claims_tanpa_tumpang_tindih EXCLUDE USING gist (
        resource_id WITH =,
        tstzrange(start_at, end_at, '[)') WITH &&
    ) WHERE (active)
);
CREATE INDEX resource_claims_reservation_idx ON resource_claims (reservation_id);
CREATE INDEX resource_claims_range_idx ON resource_claims (start_at, end_at) WHERE active;

CREATE TABLE payment_attempts (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id      uuid NOT NULL UNIQUE,
    merchant_reference  text NOT NULL UNIQUE,
    external_request_id text UNIQUE,
    provider_reference  text,
    request_body        jsonb,
    amount              bigint NOT NULL CHECK (amount >= 0),
    status              text NOT NULL CHECK (status IN (
                            'queued', 'creating', 'pending', 'unknown',
                            'paid', 'failed', 'expired')),
    qr_content          text,
    expires_at          timestamptz NOT NULL,
    attempt_started_at  timestamptz,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payment_attempts_nominal_sama FOREIGN KEY (reservation_id, amount)
        REFERENCES reservations (id, total) ON DELETE CASCADE
);
CREATE INDEX payment_attempts_status_idx ON payment_attempts (status, updated_at);

CREATE TABLE payment_events (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_attempt_id uuid NOT NULL REFERENCES payment_attempts (id) ON DELETE CASCADE,
    source            text NOT NULL CHECK (source IN ('webhook', 'query', 'staff')),
    status            text NOT NULL,
    amount            bigint NOT NULL CHECK (amount >= 0),
    provider_reference text,
    payload           jsonb NOT NULL DEFAULT '{}'::jsonb,
    observed_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_events_attempt_idx ON payment_events (payment_attempt_id, observed_at);

CREATE TABLE webhook_inbox (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider        text NOT NULL,
    merchant_id     text NOT NULL,
    request_id      text NOT NULL,
    body_hash       bytea NOT NULL,
    payload         jsonb NOT NULL,
    signature_valid boolean NOT NULL,
    status          text NOT NULL DEFAULT 'received' CHECK (status IN (
                        'received', 'processing', 'processed', 'quarantined', 'failed')),
    error           text,
    received_at     timestamptz NOT NULL DEFAULT now(),
    processed_at    timestamptz,
    UNIQUE (provider, merchant_id, request_id)
);
CREATE INDEX webhook_inbox_status_idx ON webhook_inbox (status, received_at);

CREATE TABLE jobs (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind           text NOT NULL,
    entity_id      uuid,
    dedupe_key     text NOT NULL UNIQUE,
    run_at         timestamptz NOT NULL DEFAULT now(),
    lease_token    uuid,
    lease_expires_at timestamptz,
    attempts       integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    status         text NOT NULL DEFAULT 'queued' CHECK (status IN (
                       'queued', 'leased', 'done', 'failed', 'dead')),
    last_error     text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CHECK (status <> 'leased' OR (lease_token IS NOT NULL AND lease_expires_at IS NOT NULL))
);
CREATE INDEX jobs_due_idx ON jobs (run_at) WHERE status IN ('queued', 'failed');
CREATE INDEX jobs_lease_idx ON jobs (lease_expires_at) WHERE status = 'leased';
CREATE INDEX jobs_entity_idx ON jobs (kind, entity_id);

CREATE TABLE notifications (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id   uuid NOT NULL REFERENCES reservations (id) ON DELETE CASCADE,
    recipient_kind   text NOT NULL CHECK (recipient_kind IN ('customer', 'staff')),
    event            text NOT NULL,
    template_version text NOT NULL,
    status           text NOT NULL DEFAULT 'queued' CHECK (status IN (
                         'queued', 'sending', 'accepted', 'failed', 'disabled')),
    provider_id      text,
    attempts         integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    last_error       text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (reservation_id, recipient_kind, event)
);

CREATE TABLE admin_users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    active        boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_sessions (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id           uuid NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
    token_hash         bytea NOT NULL UNIQUE,
    csrf_hash          bytea NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now(),
    last_seen_at       timestamptz NOT NULL DEFAULT now(),
    idle_expires_at    timestamptz NOT NULL,
    absolute_expires_at timestamptz NOT NULL,
    revoked_at         timestamptz,
    CHECK (absolute_expires_at > created_at)
);
CREATE INDEX admin_sessions_admin_idx ON admin_sessions (admin_id);

CREATE TABLE audit_log (
    id          bigserial PRIMARY KEY,
    actor       text NOT NULL,
    action      text NOT NULL,
    entity_type text NOT NULL,
    entity_id   text NOT NULL,
    before      jsonb,
    after       jsonb,
    reason      text,
    request_id  text,
    at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_entity_idx ON audit_log (entity_type, entity_id, at DESC);

CREATE TABLE manual_refunds (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_attempt_id uuid NOT NULL REFERENCES payment_attempts (id),
    amount             bigint NOT NULL CHECK (amount > 0),
    external_reference text NOT NULL,
    actor              text NOT NULL,
    reason             text NOT NULL,
    recorded_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX manual_refunds_payment_idx ON manual_refunds (payment_attempt_id);

CREATE TABLE idempotency_keys (
    owner_id      uuid NOT NULL,
    operation     text NOT NULL,
    key           text NOT NULL,
    request_hash  bytea NOT NULL,
    resource_type text,
    resource_id   uuid,
    response      jsonb,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (owner_id, operation, key)
);
CREATE INDEX idempotency_keys_created_idx ON idempotency_keys (created_at);

-- updated_at otomatis untuk tabel yang memilikinya.
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tabel text;
BEGIN
    FOREACH tabel IN ARRAY ARRAY[
        'menu_categories', 'menu_items', 'site_settings', 'reservation_packages',
        'reservations', 'payment_attempts', 'jobs', 'notifications'
    ]
    LOOP
        EXECUTE format(
            'CREATE TRIGGER %I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
            tabel, tabel);
    END LOOP;
END;
$$;
