package jobs_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/jobs"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

func newQueue(t *testing.T) (*jobs.Queue, *pgxpool.Pool) {
	t.Helper()
	pool := testsupport.New(t)
	return jobs.NewQueue(pool), pool
}

func statusOf(t *testing.T, pool *pgxpool.Pool, id string) (string, string, int) {
	t.Helper()
	var status, lastError string
	var attempts int
	if err := pool.QueryRow(context.Background(),
		"SELECT status, COALESCE(last_error, ''), attempts FROM jobs WHERE id = $1::uuid", id).
		Scan(&status, &lastError, &attempts); err != nil {
		t.Fatalf("baca status job: %v", err)
	}
	return status, lastError, attempts
}

func TestEnqueueDedupe(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()

	first, err := q.Enqueue(ctx, "payment_generate", "", "gen:1", time.Now())
	if err != nil {
		t.Fatalf("enqueue: %v", err)
	}
	second, err := q.Enqueue(ctx, "payment_generate", "", "gen:1", time.Now())
	if err != nil {
		t.Fatalf("enqueue kedua: %v", err)
	}
	if first == "" {
		t.Fatal("enqueue pertama harus mengembalikan id")
	}
	if second != "" {
		t.Fatalf("dedupe harus menolak job kedua, dapat %q", second)
	}
	var n int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM jobs").Scan(&n); err != nil {
		t.Fatalf("hitung: %v", err)
	}
	if n != 1 {
		t.Fatalf("job: %d, mau 1", n)
	}
}

func TestClaimTidakBerbagi(t *testing.T) {
	q, _ := newQueue(t)
	ctx := context.Background()
	for i := 0; i < 2; i++ {
		if _, err := q.Enqueue(ctx, "email_send", "", "mail:"+string(rune('a'+i)), time.Now()); err != nil {
			t.Fatalf("enqueue: %v", err)
		}
	}

	first, err := q.Claim(ctx, []string{"email_send"}, 1, time.Second)
	if err != nil || len(first) != 1 {
		t.Fatalf("claim pertama: %v (%d)", err, len(first))
	}
	second, err := q.Claim(ctx, []string{"email_send"}, 1, time.Second)
	if err != nil || len(second) != 1 {
		t.Fatalf("claim kedua: %v (%d)", err, len(second))
	}
	if first[0].ID == second[0].ID {
		t.Fatal("dua claim tidak boleh mendapat job yang sama")
	}
	third, err := q.Claim(ctx, []string{"email_send"}, 1, time.Second)
	if err != nil {
		t.Fatalf("claim ketiga: %v", err)
	}
	if len(third) != 0 {
		t.Fatalf("harus tidak ada job tersisa, dapat %d", len(third))
	}
}

// TestLeaseKedaluwarsaDiambilUlang mensimulasikan worker yang mati setelah
// mengklaim: job harus bisa diambil worker lain setelah leasenya habis.
func TestLeaseKedaluwarsaDiambilUlang(t *testing.T) {
	q, _ := newQueue(t)
	ctx := context.Background()
	id, err := q.Enqueue(ctx, "payment_generate", "", "gen:lease", time.Now())
	if err != nil {
		t.Fatalf("enqueue: %v", err)
	}

	first, err := q.Claim(ctx, []string{"payment_generate"}, 1, 100*time.Millisecond)
	if err != nil || len(first) != 1 {
		t.Fatalf("claim: %v", err)
	}
	time.Sleep(150 * time.Millisecond)

	again, err := q.Claim(ctx, []string{"payment_generate"}, 1, time.Second)
	if err != nil || len(again) != 1 {
		t.Fatalf("claim ulang: %v (%d)", err, len(again))
	}
	if again[0].ID != id {
		t.Fatalf("job yang diambil ulang harus sama: %s vs %s", again[0].ID, id)
	}
	if again[0].Attempts != 2 {
		t.Fatalf("attempts harus 2, dapat %d", again[0].Attempts)
	}
	if again[0].LeaseToken == first[0].LeaseToken {
		t.Fatal("lease token harus berbeda")
	}
}

func TestCompleteTokenBasiDitolak(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()
	if _, err := q.Enqueue(ctx, "payment_generate", "", "gen:stale", time.Now()); err != nil {
		t.Fatalf("enqueue: %v", err)
	}
	first, _ := q.Claim(ctx, []string{"payment_generate"}, 1, 100*time.Millisecond)
	time.Sleep(150 * time.Millisecond)
	second, _ := q.Claim(ctx, []string{"payment_generate"}, 1, time.Second)

	if err := q.Complete(ctx, second[0].ID, first[0].LeaseToken); !errors.Is(err, jobs.ErrStaleLease) {
		t.Fatalf("token lama harus ditolak, dapat %v", err)
	}
	status, _, _ := statusOf(t, pool, second[0].ID)
	if status != "leased" {
		t.Fatalf("status tidak boleh berubah, dapat %s", status)
	}
	if err := q.Complete(ctx, second[0].ID, second[0].LeaseToken); err != nil {
		t.Fatalf("token aktif harus diterima: %v", err)
	}
	status, _, _ = statusOf(t, pool, second[0].ID)
	if status != "done" {
		t.Fatalf("status akhir: %s", status)
	}
}

func TestFailMenjadwalkanUlangDenganBackoff(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()
	id, _ := q.Enqueue(ctx, "email_send", "", "mail:retry", time.Now())

	claim, _ := q.Claim(ctx, []string{"email_send"}, 1, time.Second)
	status, err := q.Fail(ctx, claim[0].ID, claim[0].LeaseToken, errors.New("smtp sibuk"), 5)
	if err != nil {
		t.Fatalf("fail: %v", err)
	}
	if status != "failed" {
		t.Fatalf("status: %s", status)
	}
	dbStatus, lastErr, attempts := statusOf(t, pool, id)
	if dbStatus != "failed" || lastErr != "smtp sibuk" || attempts != 1 {
		t.Fatalf("status=%s err=%q attempts=%d", dbStatus, lastErr, attempts)
	}

	// Belum boleh diambil sebelum backoff 5 detik.
	if again, err := q.Claim(ctx, []string{"email_send"}, 1, time.Second); err != nil || len(again) != 0 {
		t.Fatalf("job tidak boleh langsung diambil: %v (%d)", err, len(again))
	}

	// Paksa run_at ke masa lalu untuk menguji percobaan kedua.
	if _, err := pool.Exec(ctx, "UPDATE jobs SET run_at = now() - interval '1 second' WHERE id = $1::uuid", id); err != nil {
		t.Fatalf("mundurkan run_at: %v", err)
	}
	second, err := q.Claim(ctx, []string{"email_send"}, 1, time.Second)
	if err != nil || len(second) != 1 {
		t.Fatalf("claim kedua: %v (%d)", err, len(second))
	}
	if second[0].Attempts != 2 {
		t.Fatalf("attempts: %d", second[0].Attempts)
	}
}

func TestFailSampaiDead(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()
	id, _ := q.Enqueue(ctx, "email_send", "", "mail:dead", time.Now())

	var lastStatus string
	for i := 0; i < 5; i++ {
		if _, err := pool.Exec(ctx, "UPDATE jobs SET run_at = now() - interval '1 second' WHERE id = $1::uuid", id); err != nil {
			t.Fatalf("siapkan: %v", err)
		}
		claim, err := q.Claim(ctx, []string{"email_send"}, 1, time.Second)
		if err != nil || len(claim) != 1 {
			t.Fatalf("claim %d: %v (%d)", i+1, err, len(claim))
		}
		lastStatus, err = q.Fail(ctx, claim[0].ID, claim[0].LeaseToken, errors.New("gagal"), 5)
		if err != nil {
			t.Fatalf("fail %d: %v", i+1, err)
		}
	}
	if lastStatus != "dead" {
		t.Fatalf("percobaan kelima harus dead, dapat %s", lastStatus)
	}
	dbStatus, _, attempts := statusOf(t, pool, id)
	if dbStatus != "dead" || attempts != 5 {
		t.Fatalf("status=%s attempts=%d", dbStatus, attempts)
	}
}

func TestHeartbeatTersimpan(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()
	if err := q.Heartbeat(ctx, "worker-uji", map[string]any{"inflight": 2}); err != nil {
		t.Fatalf("heartbeat: %v", err)
	}
	if err := q.Heartbeat(ctx, "worker-uji", map[string]any{"inflight": 3}); err != nil {
		t.Fatalf("heartbeat kedua: %v", err)
	}
	var n int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM worker_heartbeats WHERE name = 'worker-uji'").Scan(&n); err != nil {
		t.Fatalf("hitung: %v", err)
	}
	if n != 1 {
		t.Fatalf("heartbeat harus upsert, dapat %d baris", n)
	}
}

func TestBackoffSesuaiPlan(t *testing.T) {
	cases := map[int]time.Duration{
		1: 5 * time.Second,
		2: 30 * time.Second,
		3: 2 * time.Minute,
		4: 10 * time.Minute,
		9: 10 * time.Minute,
	}
	for attempts, want := range cases {
		if got := jobs.Backoff(attempts); got != want {
			t.Errorf("attempts %d: %s, mau %s", attempts, got, want)
		}
	}
}
