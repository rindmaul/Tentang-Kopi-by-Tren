// Package worker menjalankan job durabel dari antrean PostgreSQL.
//
// Batasan yang dijaga:
//   - tidak ada goroutine tak terbatas: jumlah job berjalan dibatasi semaphore
//     per jenis;
//   - job diklaim dengan lease 30 detik, dan hasil hanya boleh ditulis bila
//     token lease masih sama;
//   - worker berhenti dengan rapi: job yang sedang berjalan diberi waktu
//     menyelesaikan diri sebelum proses keluar.
package worker

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/tentang-kopi/backend/internal/jobs"
)

// Handler menjalankan satu job. Error apa pun dianggap kegagalan yang bisa
// dicoba ulang sesuai jadwal backoff.
type Handler func(ctx context.Context, job jobs.Job) error

// Config adalah parameter worker.
type Config struct {
	Name              string
	LeaseDuration     time.Duration
	PollInterval      time.Duration
	HeartbeatInterval time.Duration
	JobTimeout        time.Duration
	ShutdownTimeout   time.Duration
	MaxAttempts       int
	Concurrency       map[string]int
}

// DefaultConfig mengisi nilai aman; field yang kosong tidak menimpa nilai ini.
func DefaultConfig(name string) Config {
	return Config{
		Name:              name,
		LeaseDuration:     30 * time.Second,
		PollInterval:      500 * time.Millisecond,
		HeartbeatInterval: 10 * time.Second,
		JobTimeout:        20 * time.Second,
		ShutdownTimeout:   20 * time.Second,
		MaxAttempts:       5,
		Concurrency:       map[string]int{},
	}
}

// Worker mengambil job dan menjalankan handler terdaftar.
type Worker struct {
	queue    *jobs.Queue
	cfg      Config
	handlers map[string]Handler
	runCtx   context.Context
}

// New membuat worker dan mengisi default yang kosong.
func New(queue *jobs.Queue, cfg Config) *Worker {
	defaults := DefaultConfig(cfg.Name)
	if cfg.LeaseDuration == 0 {
		cfg.LeaseDuration = defaults.LeaseDuration
	}
	if cfg.PollInterval == 0 {
		cfg.PollInterval = defaults.PollInterval
	}
	if cfg.HeartbeatInterval == 0 {
		cfg.HeartbeatInterval = defaults.HeartbeatInterval
	}
	if cfg.JobTimeout == 0 {
		cfg.JobTimeout = defaults.JobTimeout
	}
	if cfg.ShutdownTimeout == 0 {
		cfg.ShutdownTimeout = defaults.ShutdownTimeout
	}
	if cfg.MaxAttempts == 0 {
		cfg.MaxAttempts = defaults.MaxAttempts
	}
	if cfg.Concurrency == nil {
		cfg.Concurrency = map[string]int{}
	}
	return &Worker{queue: queue, cfg: cfg, handlers: map[string]Handler{}}
}

// Handle mendaftarkan handler untuk satu jenis job.
func (w *Worker) Handle(kind string, h Handler) { w.handlers[kind] = h }

// Kinds mengembalikan jenis job yang punya handler.
func (w *Worker) Kinds() []string {
	out := make([]string, 0, len(w.handlers))
	for kind := range w.handlers {
		out = append(out, kind)
	}
	return out
}

// Run menjalankan loop sampai ctx dibatalkan.
func (w *Worker) Run(ctx context.Context) error {
	w.runCtx = ctx
	kinds := w.Kinds()
	slog.Info("worker mulai", "name", w.cfg.Name, "kinds", kinds, "lease", w.cfg.LeaseDuration)

	if err := w.queue.Heartbeat(ctx, w.cfg.Name, w.heartbeatInfo(0)); err != nil {
		return err
	}

	poll := time.NewTicker(w.cfg.PollInterval)
	defer poll.Stop()
	beat := time.NewTicker(w.cfg.HeartbeatInterval)
	defer beat.Stop()

	sems := make(map[string]chan struct{}, len(kinds))
	for _, kind := range kinds {
		sems[kind] = make(chan struct{}, w.capacity(kind))
	}

	var wg sync.WaitGroup
	inflight := func() int {
		total := 0
		for _, sem := range sems {
			total += len(sem)
		}
		return total
	}

	running := true
	for running {
		select {
		case <-ctx.Done():
			running = false
		case <-poll.C:
			w.claim(ctx, kinds, sems, &wg)
		case <-beat.C:
			if err := w.queue.Heartbeat(ctx, w.cfg.Name, w.heartbeatInfo(inflight())); err != nil {
				slog.Warn("heartbeat gagal", "name", w.cfg.Name, "error", err)
			}
		}
	}

	return w.drain(&wg)
}

// drain menunggu job yang sedang berjalan selesai, dengan batas waktu.
func (w *Worker) drain(wg *sync.WaitGroup) error {
	done := make(chan struct{})
	go func() { wg.Wait(); close(done) }()
	select {
	case <-done:
		slog.Info("worker berhenti rapi", "name", w.cfg.Name)
		return nil
	case <-time.After(w.cfg.ShutdownTimeout):
		return fmt.Errorf("worker %s berhenti paksa: job masih berjalan setelah %s", w.cfg.Name, w.cfg.ShutdownTimeout)
	}
}

func (w *Worker) claim(ctx context.Context, kinds []string, sems map[string]chan struct{}, wg *sync.WaitGroup) {
	for _, kind := range kinds {
		sem := sems[kind]
		free := cap(sem) - len(sem)
		if free <= 0 {
			continue
		}
		fetched, err := w.queue.Claim(ctx, []string{kind}, free, w.cfg.LeaseDuration)
		if err != nil {
			if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
				return
			}
			slog.Warn("klaim job gagal", "kind", kind, "error", err)
			continue
		}
		for _, job := range fetched {
			sem <- struct{}{}
			wg.Add(1)
			go func(job jobs.Job) {
				defer func() {
					<-sem
					wg.Done()
				}()
				w.execute(job)
			}(job)
		}
	}
}

// execute menjalankan satu job dan menyimpan hasilnya memakai lease token.
func (w *Worker) execute(job jobs.Job) {
	handler, ok := w.handlers[job.Kind]
	if !ok {
		return
	}

	// Job yang sudah mulai tidak dibatalkan oleh shutdown: beri kesempatan
	// selesai, tetapi tetap dibatasi JobTimeout.
	base := context.WithoutCancel(w.runCtx)
	jobCtx, cancel := context.WithTimeout(base, w.cfg.JobTimeout)
	defer cancel()

	var err error
	func() {
		defer func() {
			if r := recover(); r != nil {
				err = fmt.Errorf("panic saat menjalankan job: %v", r)
			}
		}()
		err = handler(jobCtx, job)
	}()

	if err == nil {
		if cerr := w.queue.Complete(jobCtx, job.ID, job.LeaseToken); cerr != nil {
			slog.Warn("selesaikan job gagal", "job", job.ID, "kind", job.Kind, "error", cerr)
		}
		return
	}

	status, ferr := w.queue.Fail(jobCtx, job.ID, job.LeaseToken, err, w.cfg.MaxAttempts)
	switch {
	case errors.Is(ferr, jobs.ErrStaleLease):
		slog.Warn("lease sudah hilang, hasil diabaikan", "job", job.ID, "error", err)
	case ferr != nil:
		slog.Error("tandai job gagal", "job", job.ID, "error", ferr)
	case status == "dead":
		slog.Error("job menyerah setelah percobaan maksimal", "job", job.ID, "kind", job.Kind, "error", err)
	default:
		slog.Warn("job akan dicoba ulang", "job", job.ID, "kind", job.Kind, "error", err)
	}
}

func (w *Worker) capacity(kind string) int {
	if n, ok := w.cfg.Concurrency[kind]; ok && n > 0 {
		return n
	}
	return 1
}

func (w *Worker) heartbeatInfo(inflight int) map[string]any {
	return map[string]any{
		"kinds":    w.Kinds(),
		"inflight": inflight,
	}
}
