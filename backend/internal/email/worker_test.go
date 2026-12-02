package email_test

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/email"
	"github.com/tentang-kopi/backend/internal/jobs"
	"github.com/tentang-kopi/backend/internal/testsupport"
	"github.com/tentang-kopi/backend/internal/worker"
)

func waitUntil(t *testing.T, timeout time.Duration, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatal("timeout menunggu kondisi")
}

// TestWorkerMengirimEmailDariAntrean menyambungkan antrean job ke dispatcher
// email seperti di cmd/worker.
func TestWorkerMengirimEmailDariAntrean(t *testing.T) {
	pool := testsupport.New(t)
	notifID, _ := seedNotification(t, pool, "customer", "reservation_confirmed", "queued")
	ctx := context.Background()

	queue := jobs.NewQueue(pool)
	if _, err := queue.Enqueue(ctx, "email_send", notifID, "email:"+notifID+":1", time.Now()); err != nil {
		t.Fatalf("enqueue: %v", err)
	}
	dir := t.TempDir()
	dispatcher := &email.Dispatcher{
		Pool: pool, Sender: email.NewCapture(dir),
		From: "Tentang Kopi <reservasi@example.com>", StaffTo: []string{"staf@example.com"},
	}
	w := worker.New(queue, worker.Config{
		Name: "email-test", PollInterval: 20 * time.Millisecond,
		HeartbeatInterval: 50 * time.Millisecond, LeaseDuration: 2 * time.Second,
		JobTimeout: 2 * time.Second,
	})
	w.Handle("email_send", func(ctx context.Context, job jobs.Job) error {
		if job.EntityID == nil {
			return nil
		}
		return dispatcher.Send(ctx, *job.EntityID)
	})

	runCtx, cancel := context.WithCancel(ctx)
	done := make(chan error, 1)
	go func() { done <- w.Run(runCtx) }()

	waitUntil(t, 10*time.Second, func() bool {
		status, _, _, _ := statusOf(t, pool, notifID)
		return status == "accepted"
	})
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("worker berhenti: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("worker tidak berhenti")
	}

	files, err := os.ReadDir(dir)
	if err != nil || len(files) != 1 {
		t.Fatalf("capture: %v (%d)", err, len(files))
	}
}
