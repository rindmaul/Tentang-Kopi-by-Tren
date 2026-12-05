package admin

import (
	"sync"
	"time"
)

// Limiter membatasi percobaan login per kunci (ip + email).
//
// Disimpan di memori: cukup untuk satu instance API pada rilis ini, dan
// sengaja sederhana supaya tidak menambah dependensi.
type Limiter struct {
	mu     sync.Mutex
	hits   map[string][]time.Time
	Max    int
	Window time.Duration
	Now    func() time.Time
}

// NewLimiter membuat limiter 5 percobaan per 5 menit.
func NewLimiter() *Limiter {
	return &Limiter{
		hits:   map[string][]time.Time{},
		Max:    5,
		Window: 5 * time.Minute,
		Now:    time.Now,
	}
}

func (l *Limiter) now() time.Time {
	if l.Now != nil {
		return l.Now()
	}
	return time.Now()
}

func (l *Limiter) prune(key string, now time.Time) []time.Time {
	cutoff := now.Add(-l.Window)
	kept := l.hits[key][:0]
	for _, at := range l.hits[key] {
		if at.After(cutoff) {
			kept = append(kept, at)
		}
	}
	l.hits[key] = kept
	return kept
}

// Allowed melaporkan apakah percobaan baru masih boleh dilakukan.
func (l *Limiter) Allowed(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.prune(key, l.now())) < l.Max
}

// Fail mencatat satu percobaan gagal.
func (l *Limiter) Fail(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	l.hits[key] = append(l.prune(key, now), now)
}

// Reset menghapus riwayat setelah login berhasil.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.hits, key)
}
