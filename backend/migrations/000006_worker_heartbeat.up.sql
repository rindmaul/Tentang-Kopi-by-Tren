-- 000006: worker heartbeat dan indeks klaim job.
--
-- Heartbeat dipakai monitoring untuk membedakan "tidak ada job" dari "worker
-- mati". Indeks klaim mempercepat query SKIP LOCKED per jenis job.
CREATE TABLE worker_heartbeats (
    name    text PRIMARY KEY,
    beat_at timestamptz NOT NULL DEFAULT now(),
    info    jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX jobs_claim_idx ON jobs (kind, run_at);
