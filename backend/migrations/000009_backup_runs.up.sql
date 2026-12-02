-- 000009: riwayat backup untuk metrik umur backup dan alert.
CREATE TABLE backup_runs (
    id bigserial PRIMARY KEY,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    size_bytes bigint,
    status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed')),
    location text
);

CREATE INDEX backup_runs_finished_idx ON backup_runs (finished_at DESC)
    WHERE status = 'success';
