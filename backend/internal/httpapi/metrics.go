package httpapi

import (
	"context"
	"fmt"
	"net/http"
	"time"
)

// Metrics menyajikan metrik Prometheus untuk jaringan internal.
//
// Endpoint ini sengaja tidak diarahkan oleh Caddy ke publik. Isinya hanya
// angka agregat: tidak ada kode reservasi, email, atau isi QR.
func (h *Handler) Metrics(w http.ResponseWriter, r *http.Request) {
	if h.Pool == nil {
		http.NotFound(w, r)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 300*time.Millisecond)
	defer cancel()

	var (
		jobsQueued, jobsFailed, jobsStale int
		reviews, notifFailed, pendingLate int
		heartbeatAge, backupAge           float64
	)
	err := h.Pool.QueryRow(ctx, `
		SELECT
			(SELECT count(*) FROM jobs WHERE status = 'queued'),
			(SELECT count(*) FROM jobs WHERE status = 'failed'),
			(SELECT count(*) FROM jobs WHERE status = 'queued' AND run_at < now() - interval '10 minutes'),
			(SELECT count(*) FROM reservations WHERE status = 'payment_review'),
			(SELECT count(*) FROM notifications WHERE status = 'failed'),
			(SELECT count(*) FROM payment_attempts
			  WHERE status IN ('pending', 'unknown') AND expires_at < now()),
			COALESCE((SELECT EXTRACT(EPOCH FROM now() - max(beat_at))
			          FROM worker_heartbeats), 0),
			COALESCE((SELECT EXTRACT(EPOCH FROM now() - max(finished_at))
			          FROM backup_runs WHERE status = 'success'), -1)`).
		Scan(&jobsQueued, &jobsFailed, &jobsStale, &reviews, &notifFailed, &pendingLate, &heartbeatAge, &backupAge)
	if err != nil {
		writeError(w, r, http.StatusServiceUnavailable, "metrics_unavailable", "metrik tidak tersedia")
		return
	}

	stats := h.Pool.Stat()
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	fmt.Fprintf(w, "# HELP kopi_up Aplikasi berjalan.\n# TYPE kopi_up gauge\nkopi_up 1\n")
	if !h.StartedAt.IsZero() {
		fmt.Fprintf(w, "# HELP kopi_uptime_seconds Umur proses.\n# TYPE kopi_uptime_seconds gauge\nkopi_uptime_seconds %.0f\n",
			time.Since(h.StartedAt).Seconds())
	}
	fmt.Fprintf(w, "# HELP kopi_db_pool_connections Koneksi pool saat ini.\n# TYPE kopi_db_pool_connections gauge\n")
	fmt.Fprintf(w, "kopi_db_pool_connections{state=\"acquired\"} %d\n", stats.AcquiredConns())
	fmt.Fprintf(w, "kopi_db_pool_connections{state=\"idle\"} %d\n", stats.IdleConns())
	fmt.Fprintf(w, "kopi_db_pool_connections{state=\"total\"} %d\n", stats.TotalConns())
	fmt.Fprintf(w, "# HELP kopi_db_pool_acquire_total Total akuisisi koneksi.\n# TYPE kopi_db_pool_acquire_total counter\nkopi_db_pool_acquire_total %d\n", stats.AcquireCount())
	fmt.Fprintf(w, "# HELP kopi_jobs Jumlah job per keadaan.\n# TYPE kopi_jobs gauge\n")
	fmt.Fprintf(w, "kopi_jobs{state=\"queued\"} %d\n", jobsQueued)
	fmt.Fprintf(w, "kopi_jobs{state=\"failed\"} %d\n", jobsFailed)
	fmt.Fprintf(w, "kopi_jobs{state=\"stale\"} %d\n", jobsStale)
	fmt.Fprintf(w, "# HELP kopi_payment_reviews Reservasi menunggu telaah.\n# TYPE kopi_payment_reviews gauge\nkopi_payment_reviews %d\n", reviews)
	fmt.Fprintf(w, "# HELP kopi_email_failed Notifikasi gagal.\n# TYPE kopi_email_failed gauge\nkopi_email_failed %d\n", notifFailed)
	fmt.Fprintf(w, "# HELP kopi_payments_past_deadline Pembayaran pending melewati batas.\n# TYPE kopi_payments_past_deadline gauge\nkopi_payments_past_deadline %d\n", pendingLate)
	fmt.Fprintf(w, "# HELP kopi_worker_heartbeat_age_seconds Umur heartbeat worker terakhir.\n# TYPE kopi_worker_heartbeat_age_seconds gauge\nkopi_worker_heartbeat_age_seconds %.1f\n", heartbeatAge)
	fmt.Fprintf(w, "# HELP kopi_backup_age_seconds Umur backup sukses terakhir; -1 bila belum ada.\n# TYPE kopi_backup_age_seconds gauge\nkopi_backup_age_seconds %.0f\n", backupAge)
}
