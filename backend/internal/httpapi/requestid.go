package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"regexp"
)

type contextKey int

const requestIDKey contextKey = iota

// requestIDPattern membatasi ID dari klien supaya tidak jadi jalur injeksi log.
var requestIDPattern = regexp.MustCompile(`^[A-Za-z0-9._-]{1,64}$`)

// withRequestID memakai X-Request-Id dari klien bila bentuknya aman, atau
// membuat ID baru. ID selalu dikembalikan di header supaya laporan pengguna
// bisa dicocokkan dengan log.
func withRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-Id")
		if !requestIDPattern.MatchString(id) {
			id = newRequestID()
		}
		w.Header().Set("X-Request-Id", id)
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), requestIDKey, id)))
	})
}

// RequestID mengambil ID request dari context. Kosong bila middleware tidak
// terpasang (mis. handler dipanggil langsung di test).
func RequestID(ctx context.Context) string {
	id, _ := ctx.Value(requestIDKey).(string)
	return id
}

// newRequestID menghasilkan 16 karakter hex dari crypto/rand.
func newRequestID() string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return "req-tanpa-entropi"
	}
	return hex.EncodeToString(b)
}
