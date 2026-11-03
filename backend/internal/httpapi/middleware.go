package httpapi

import (
	"context"
	"net/http"
	"time"
)

// RequestDeadline adalah batas waktu setiap request API sinkron.
//
// Plan menetapkan 350 ms untuk aplikasi dan 450 ms di proxy. Nilai ini juga
// menjadi deadline context sehingga query PostgreSQL ikut dibatalkan, bukan
// hanya koneksi HTTP yang diputus.
const RequestDeadline = 350 * time.Millisecond

// withRequestDeadline membungkus mux. Bila handler belum menulis apa pun
// sampai deadline, klien menerima 503 yang terkontrol.
func withRequestDeadline(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), RequestDeadline)
		defer cancel()

		dw := &deadlineWriter{ResponseWriter: w}
		next.ServeHTTP(dw, r.WithContext(ctx))
		if !dw.wrote && ctx.Err() != nil {
			writeError(w, r, http.StatusServiceUnavailable, "request_timeout", "permintaan melebihi batas waktu")
		}
	})
}

type deadlineWriter struct {
	http.ResponseWriter
	wrote bool
}

func (w *deadlineWriter) WriteHeader(code int) {
	w.wrote = true
	w.ResponseWriter.WriteHeader(code)
}

func (w *deadlineWriter) Write(b []byte) (int, error) {
	w.wrote = true
	return w.ResponseWriter.Write(b)
}
