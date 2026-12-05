// Package jobs adalah antrean job durabel di PostgreSQL.
//
// Job tidak disimpan di memori: worker yang crash tidak menghilangkan
// pekerjaan, dan dua worker tidak bisa mengambil job yang sama karena klaim
// memakai FOR UPDATE SKIP LOCKED plus lease bertoken.
package jobs

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrStaleLease berarti token lease sudah tidak berlaku. Worker yang telat
// menyelesaikan job tidak boleh menimpa keadaan yang lebih baru.
var ErrStaleLease = errors.New("lease job sudah tidak berlaku")

// ErrNoJob berarti job tidak ditemukan (mis. sudah dihapus).
var ErrNoJob = errors.New("job tidak ditemukan")

// Job adalah satu pekerjaan yang sedang dipegang worker.
type Job struct {
	ID           string
	Kind         string
	EntityID     *string
	DedupeKey    string
	Attempts     int
	LeaseToken   string
	LeaseExpires time.Time
	LastError    string
}

// Queue membaca dan menulis tabel jobs.
type Queue struct {
	pool *pgxpool.Pool
}

// NewQueue membungkus pool.
func NewQueue(pool *pgxpool.Pool) *Queue { return &Queue{pool: pool} }

// Enqueue menambahkan job dengan dedupe key unik.
//
// Kalau job dengan dedupe key itu sudah ada, tidak ada baris baru dan id yang
// dikembalikan kosong. Ini yang membuat klik ganda atau dua request paralel
// tidak menggandakan pekerjaan.
func (q *Queue) Enqueue(ctx context.Context, kind, entityID, dedupeKey string, runAt time.Time) (string, error) {
	var id string
	err := q.pool.QueryRow(ctx, `
		INSERT INTO jobs (kind, entity_id, dedupe_key, run_at)
		VALUES ($1, NULLIF($2, '')::uuid, $3, $4)
		ON CONFLICT (dedupe_key) DO NOTHING
		RETURNING id::text`, kind, entityID, dedupeKey, runAt).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("enqueue job: %w", err)
	}
	return id, nil
}

// Claim mengambil job yang siap dijalankan dan memberinya lease bertoken.
//
// Job yang lease-nya kedaluwarsa (worker mati di tengah jalan) ikut diambil
// ulang; attempts bertambah supaya handler tahu ini percobaan berulang.
func (q *Queue) Claim(ctx context.Context, kinds []string, limit int, lease time.Duration) ([]Job, error) {
	if len(kinds) == 0 || limit <= 0 {
		return nil, nil
	}
	rows, err := q.pool.Query(ctx, `
		WITH kandidat AS (
			SELECT id FROM jobs
			WHERE kind = ANY($1)
			  AND (
				(status IN ('queued', 'failed') AND run_at <= now())
				OR (status = 'leased' AND lease_expires_at < now())
			  )
			ORDER BY run_at
			LIMIT $2
			FOR UPDATE SKIP LOCKED
		)
		UPDATE jobs j
		SET status = 'leased',
		    lease_token = gen_random_uuid(),
		    lease_expires_at = now() + make_interval(secs => $3),
		    attempts = j.attempts + 1,
		    updated_at = now()
		FROM kandidat c
		WHERE j.id = c.id
		RETURNING j.id::text, j.kind, j.entity_id::text, j.dedupe_key,
		          j.attempts, j.lease_token::text, j.lease_expires_at, COALESCE(j.last_error, '')`,
		kinds, limit, lease.Seconds())
	if err != nil {
		return nil, fmt.Errorf("claim job: %w", err)
	}
	defer rows.Close()

	out := make([]Job, 0, limit)
	for rows.Next() {
		var j Job
		if err := rows.Scan(&j.ID, &j.Kind, &j.EntityID, &j.DedupeKey,
			&j.Attempts, &j.LeaseToken, &j.LeaseExpires, &j.LastError); err != nil {
			return nil, fmt.Errorf("scan job: %w", err)
		}
		out = append(out, j)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterasi job: %w", err)
	}
	return out, nil
}

// Complete menandai job selesai. Gagal dengan ErrStaleLease bila token sudah
// tidak berlaku.
func (q *Queue) Complete(ctx context.Context, id, token string) error {
	tag, err := q.pool.Exec(ctx, `
		UPDATE jobs
		SET status = 'done', lease_token = NULL, lease_expires_at = NULL,
		    last_error = NULL, updated_at = now()
		WHERE id = $1::uuid AND lease_token = $2::uuid AND status = 'leased'`,
		id, token)
	if err != nil {
		return fmt.Errorf("selesaikan job: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrStaleLease
	}
	return nil
}

// Fail mencatat kegagalan. Job dijadwalkan ulang dengan backoff, atau menjadi
// 'dead' bila percobaan sudah mencapai batas. Status akhir dikembalikan.
func (q *Queue) Fail(ctx context.Context, id, token string, cause error, maxAttempts int) (string, error) {
	if maxAttempts < 1 {
		maxAttempts = 5
	}
	reason := ""
	if cause != nil {
		reason = cause.Error()
	}
	var status string
	err := q.pool.QueryRow(ctx, `
		UPDATE jobs
		SET status = CASE WHEN attempts >= $4 THEN 'dead' ELSE 'failed' END,
		    run_at = CASE
		        WHEN attempts >= $4 THEN run_at
		        WHEN attempts <= 1 THEN now() + interval '5 seconds'
		        WHEN attempts = 2 THEN now() + interval '30 seconds'
		        WHEN attempts = 3 THEN now() + interval '2 minutes'
		        ELSE now() + interval '10 minutes'
		    END,
		    last_error = $3,
		    lease_token = NULL,
		    lease_expires_at = NULL,
		    updated_at = now()
		WHERE id = $1::uuid AND lease_token = $2::uuid AND status = 'leased'
		RETURNING status`,
		id, token, reason, maxAttempts).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrStaleLease
	}
	if err != nil {
		return "", fmt.Errorf("gagal menandai job: %w", err)
	}
	return status, nil
}

// Backoff menghitung jeda percobaan berikutnya: 5 detik, 30 detik, 2 menit,
// lalu 10 menit. Nilai ini juga tercermin di SQL Fail; keduanya harus sama.
func Backoff(attempts int) time.Duration {
	switch {
	case attempts <= 1:
		return 5 * time.Second
	case attempts == 2:
		return 30 * time.Second
	case attempts == 3:
		return 2 * time.Minute
	default:
		return 10 * time.Minute
	}
}

// Heartbeat mencatat bahwa worker masih hidup.
func (q *Queue) Heartbeat(ctx context.Context, name string, info map[string]any) error {
	if info == nil {
		info = map[string]any{}
	}
	if _, err := q.pool.Exec(ctx, `
		INSERT INTO worker_heartbeats (name, beat_at, info)
		VALUES ($1, now(), $2)
		ON CONFLICT (name) DO UPDATE SET beat_at = now(), info = EXCLUDED.info`,
		name, info); err != nil {
		return fmt.Errorf("heartbeat worker: %w", err)
	}
	return nil
}

// Get membaca satu job; dipakai test dan dashboard staf nanti.
func (q *Queue) Get(ctx context.Context, id string) (Job, error) {
	var j Job
	var status string
	err := q.pool.QueryRow(ctx, `
		SELECT id::text, kind, entity_id::text, dedupe_key, attempts,
		       COALESCE(lease_token::text, ''), COALESCE(lease_expires_at, now()),
		       status, COALESCE(last_error, '')
		FROM jobs WHERE id = $1::uuid`, id).
		Scan(&j.ID, &j.Kind, &j.EntityID, &j.DedupeKey, &j.Attempts,
			&j.LeaseToken, &j.LeaseExpires, &status, &j.LastError)
	if errors.Is(err, pgx.ErrNoRows) {
		return Job{}, ErrNoJob
	}
	if err != nil {
		return Job{}, fmt.Errorf("baca job: %w", err)
	}
	return j, nil
}
