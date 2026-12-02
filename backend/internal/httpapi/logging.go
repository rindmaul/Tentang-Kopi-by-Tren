package httpapi

import (
	"log/slog"
	"net/http"
	"strings"
	"time"
)

// logging mencatat method, path, status, dan durasi setiap request.
//
// Method, path, dan status aman untuk di-log. Body tidak pernah di-log karena
// bisa memuat data pelanggan.
func logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		slog.Info("http",
			"method", r.Method,
			"path", loggedPath(r.URL.Path),
			"request_id", RequestID(r.Context()),
			"status", rec.status,
			"ms", time.Since(start).Milliseconds(),
		)
	})
}

// loggedPath menyamarkan token QR meja. Token itu cukup untuk memesan atas nama
// sebuah meja, jadi tidak perlu tersimpan di log.
func loggedPath(path string) string {
	if strings.HasPrefix(path, "/v1/tables/") {
		return "/v1/tables/{token}"
	}
	return path
}

// statusRecorder menangkap status code tanpa membungkus ResponseWriter
// dengan atribut tambahan, agar Flush dan Hijack tetap berfungsi.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}
