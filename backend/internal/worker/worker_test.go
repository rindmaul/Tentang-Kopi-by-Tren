package worker_test

import (
	"context"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/jobs"
	"github.com/tentang-kopi/backend/internal/testsupport"
	"github.com/tentang-kopi/backend/internal/worker"
)

const (
	pollSet = 20 * time.Millisecond
)

func newQueue(t *testing.T) (*jobs.Queue, *pgxpool.Pool) {
	t.Helper()
	pool := testsupport.New(t)
	return jobs.NewQueue(pool), pool
}

func waitFor(t *testing.T, timeout time.Duration, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("timeout menunggu %s", what)
}

func jobStatus(t *testing.T, pool *pgxpool.Pool, id string) (string, int) {
	t.Helper()
	var status string
	var attempts int
	if err := pool.QueryRow(context.Background(),
		"SELECT status, attempts FROM jobs WHERE id = $1::uuid", id).Scan(&status, &attempts); err != nil {
		t.Fatalf("status job: %v", err)
	}
	return status, attempts
}

// runWorker menjalankan worker di goroutine dan mengembalikan fungsi berhenti.
func runWorker(t *testing.T, w *worker.Worker) func() error {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	result := make(chan error, 1)
	go func() { result <- w.Run(ctx) }()
	var once sync.Once
	var stopErr error
	stop := func() error {
		once.Do(func() {
			cancel()
			select {
			case stopErr = <-result:
			case <-time.After(15 * time.Second):
				stopErr = context.DeadlineExceeded
			}
		})
		return stopErr
	}
	// Pastikan worker berhenti sebelum pool test ditutup oleh cleanup.
	t.Cleanup(func() { _ = stop() })
	return stop
}

func TestWorkerMemprosesJobDanHeartbeat(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()

	w := worker.New(q, worker.Config{
		Name:              "worker-uji",
		PollInterval:      pollSet,
		HeartbeatInterval: 40 * time.Millisecond,
		LeaseDuration:     2 * time.Second,
		JobTimeout:        2 * time.Second,
	})
	var processed atomic.Int32
	w.Handle("email_send", func(ctx context.Context, job jobs.Job) error {
		processed.Add(1)
		return nil
	})

	stop := runWorker(t, w)
	id, err := q.Enqueue(ctx, "email_send", "", "mail:1", time.Now())
	if err != nil {
		t.Fatalf("enqueue: %v", err)
	}

	waitFor(t, 5*time.Second, "job diproses", func() bool { return processed.Load() == 1 })
	if status, _ := jobStatus(t, pool, id); status != "done" {
		t.Fatalf("status: %s", status)
	}

	waitFor(t, 5*time.Second, "heartbeat", func() bool {
		var beat time.Time
		if err := pool.QueryRow(ctx, "SELECT beat_at FROM worker_heartbeats WHERE name = 'worker-uji'").Scan(&beat); err != nil {
			return false
		}
		return time.Since(beat) < 2*time.Second
	})

	if err := stop(); err != nil {
		t.Fatalf("berhenti: %v", err)
	}
}

// TestWorkerMemulihkanLeaseBasi mensimulasikan worker yang crash setelah
// mengklaim job: worker baru harus mengambil alih setelah lease habis.
func TestWorkerMemulihkanLeaseBasi(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()

	id, err := q.Enqueue(ctx, "payment_generate", "", "gen:1", time.Now())
	if err != nil {
		t.Fatalf("enqueue: %v", err)
	}
	// Worker "crash": klaim lalu tidak pernah menyelesaikan.
	if claimed, err := q.Claim(ctx, []string{"payment_generate"}, 1, 150*time.Millisecond); err != nil || len(claimed) != 1 {
		t.Fatalf("claim awal: %v", err)
	}

	w := worker.New(q, worker.Config{
		Name: "worker-pemulih", PollInterval: pollSet,
		LeaseDuration: 2 * time.Second, JobTimeout: 2 * time.Second,
	})
	var processed atomic.Int32
	w.Handle("payment_generate", func(ctx context.Context, job jobs.Job) error {
		if job.Attempts != 2 {
			t.Errorf("attempts saat pemulihan harus 2, dapat %d", job.Attempts)
		}
		processed.Add(1)
		return nil
	})

	stop := runWorker(t, w)
	waitFor(t, 15*time.Second, "job dipulihkan", func() bool {
		if processed.Load() != 1 {
			return false
		}
		// Handler selesai lebih dulu; tunggu worker menandai job done.
		status, attempts := jobStatus(t, pool, id)
		return status == "done" && attempts == 2
	})
	if err := stop(); err != nil {
		t.Fatalf("berhenti: %v", err)
	}
}

// TestWorkerMembatasiKonkurensi memastikan concurrency per jenis dihormati.
func TestWorkerMembatasiKonkurensi(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()

	const total = 6
	for i := 0; i < total; i++ {
		if _, err := q.Enqueue(ctx, "payment_generate", "", "gen:"+string(rune('a'+i)), time.Now()); err != nil {
			t.Fatalf("enqueue: %v", err)
		}
	}

	w := worker.New(q, worker.Config{
		Name: "worker-batas", PollInterval: pollSet,
		LeaseDuration: 5 * time.Second, JobTimeout: 5 * time.Second,
		Concurrency: map[string]int{"payment_generate": 2},
	})
	var (
		active    atomic.Int32
		maxActive atomic.Int32
		processed atomic.Int32
	)
	w.Handle("payment_generate", func(ctx context.Context, job jobs.Job) error {
		now := active.Add(1)
		for {
			old := maxActive.Load()
			if now <= old || maxActive.CompareAndSwap(old, now) {
				break
			}
		}
		time.Sleep(60 * time.Millisecond)
		active.Add(-1)
		processed.Add(1)
		return nil
	})

	stop := runWorker(t, w)
	waitFor(t, 20*time.Second, "semua job selesai", func() bool { return processed.Load() == total })
	if got := maxActive.Load(); got > 2 {
		t.Fatalf("konkurensi maksimal %d, mau <= 2", got)
	}
	if err := stop(); err != nil {
		t.Fatalf("berhenti: %v", err)
	}

	// Semua job harus selesai (tidak ada yang tertinggal karena batas).
	var n int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM jobs WHERE status = 'done'").Scan(&n); err != nil {
		t.Fatalf("hitung: %v", err)
	}
	if n != total {
		t.Fatalf("job selesai: %d, mau %d", n, total)
	}
}

// TestWorkerMenungguJobSaatShutdown memastikan job yang sedang berjalan tidak
// dipotong saat worker dihentikan.
func TestWorkerMenungguJobSaatShutdown(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()

	w := worker.New(q, worker.Config{
		Name: "worker-shutdown", PollInterval: pollSet,
		LeaseDuration: 5 * time.Second, JobTimeout: 5 * time.Second,
		ShutdownTimeout: 5 * time.Second,
	})
	var started atomic.Bool
	var finished atomic.Bool
	w.Handle("email_send", func(ctx context.Context, job jobs.Job) error {
		started.Store(true)
		time.Sleep(150 * time.Millisecond)
		finished.Store(true)
		return nil
	})

	id, err := q.Enqueue(ctx, "email_send", "", "mail:shutdown", time.Now())
	if err != nil {
		t.Fatalf("enqueue: %v", err)
	}
	stop := runWorker(t, w)
	waitFor(t, 5*time.Second, "job mulai", func() bool { return started.Load() })

	if err := stop(); err != nil {
		t.Fatalf("berhenti: %v", err)
	}
	if !finished.Load() {
		t.Fatal("job harus selesai sebelum worker benar-benar berhenti")
	}
	if status, _ := jobStatus(t, pool, id); status != "done" {
		t.Fatalf("status setelah shutdown: %s", status)
	}
}

// TestWorkerMencatatKegagalan memastikan error handler tercatat dan job
// dijadwalkan ulang, bukan hilang.
func TestWorkerMencatatKegagalan(t *testing.T) {
	q, pool := newQueue(t)
	ctx := context.Background()

	w := worker.New(q, worker.Config{
		Name: "worker-gagal", PollInterval: pollSet,
		LeaseDuration: 2 * time.Second, JobTimeout: 2 * time.Second,
	})
	var attempts int32
	var mu sync.Mutex
	w.Handle("email_send", func(ctx context.Context, job jobs.Job) error {
		mu.Lock()
		attempts++
		mu.Unlock()
		return context.DeadlineExceeded
	})

	id, err := q.Enqueue(ctx, "email_send", "", "mail:gagal", time.Now())
	if err != nil {
		t.Fatalf("enqueue: %v", err)
	}
	stop := runWorker(t, w)
	waitFor(t, 5*time.Second, "job gagal tercatat", func() bool {
		status, _ := jobStatus(t, pool, id)
		return status == "failed"
	})
	stop()

	var lastError string
	if err := pool.QueryRow(ctx, "SELECT COALESCE(last_error, '') FROM jobs WHERE id = $1::uuid", id).Scan(&lastError); err != nil {
		t.Fatalf("baca error: %v", err)
	}
	if lastError == "" {
		t.Fatal("last_error harus diisi")
	}
}
