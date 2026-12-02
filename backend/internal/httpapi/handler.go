// Package httpapi berisi handler HTTP. Setiap file satu handler, SHORT.
package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/apierr"
	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payment"
	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/session"
	"github.com/tentang-kopi/backend/internal/tableorder"
)

// Handler adalah kumpulan handler yang dipakai router.
type Handler struct {
	Pool            *pgxpool.Pool
	StartedAt       time.Time
	RequestDeadline time.Duration
	Catalog         catalog.Repository
	Orders          OrderCreator
	Reservations    *reservation.Service
	Sessions        *session.Store
	Payments        *payment.Service
	TableOrders     *tableorder.Service
	Admin           *admin.Service
	SecureCookies   bool
	AllowedOrigins  []string
	Log             *slog.Logger
}

// log mengembalikan logger yang selalu bisa dipakai.
//
// Log boleh dikosongkan di test. Memanggil method pada *slog.Logger nil
// memunculkan panic, jadi harus diganti di sini, bukan di setiap call site.
func (h *Handler) log() *slog.Logger {
	if h.Log == nil {
		return slog.Default()
	}
	return h.Log
}

// OrderCreator membuat pesanan. Dipisah sebagai interface supaya handler
// tidak menguji logika pembayaran secara langsung.
type OrderCreator interface {
	Create(ctx context.Context, req model.CreateOrderRequest) (model.CreateOrderResponse, error)
	Get(ctx context.Context, id string) (model.CreateOrderResponse, error)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if body == nil {
		return
	}
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Error("encode response", "error", err)
	}
}

// decodeBody membaca JSON dengan batas ukuran dan prohibits unknown field
// supaya salah kirim field langsung ketahuan.
//
// Setelah satu objek terbaca, decoder harus menemukan EOF. Tanpa cek ini dua
// JSON berurutan diterima dan hanya yang pertama dipakai.
func decodeBody(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		code := apierr.CodeInvalidBody
		if strings.Contains(err.Error(), "unknown field") {
			code = apierr.CodeUnknownField
		}
		writeError(w, r, http.StatusBadRequest, code, "body tidak valid: "+err.Error())
		return false
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeError(w, r, http.StatusBadRequest, apierr.CodeInvalidBody, "body harus berisi tepat satu objek JSON")
		return false
	}
	return true
}
