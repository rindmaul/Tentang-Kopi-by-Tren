package httpapi

import (
	"net/http"

	"github.com/tentang-kopi/backend/internal/config"
	"github.com/tentang-kopi/backend/internal/dokunotify"
)

// NewRouter menyusun seluruh route.
//
// Pola routing memakai prefix literal, bukan wildcard, supaya jelas endpoint
// mana yang ada. Tidak ada route yang dibuat dari input user.
func NewRouter(h *Handler, cfg config.Config, notify *dokunotify.Handler) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", h.Health)
	mux.HandleFunc("GET /metrics", h.Metrics)
	mux.HandleFunc("GET /v1/menu", h.Menu)
	mux.HandleFunc("GET /v1/site", h.Site)
	mux.HandleFunc("GET /v1/reservation-config", h.ReservationConfig)
	mux.HandleFunc("POST /v1/guest-session", h.CreateGuestSession)
	mux.HandleFunc("POST /v1/reservation-quotes", h.CreateQuote)
	mux.HandleFunc("GET /v1/availability", h.Availability)
	mux.HandleFunc("POST /v1/reservations", h.CreateReservation)
	mux.HandleFunc("GET /v1/reservations", h.ListReservations)
	mux.HandleFunc("GET /v1/reservations/{id}", h.GetReservation)
	mux.HandleFunc("POST /v1/reservations/{id}/payment-refresh", h.PaymentRefresh)
	mux.HandleFunc("GET /v1/tables/{token}", h.TableInfo)
	mux.HandleFunc("POST /v1/table-orders", h.CreateTableOrder)
	mux.HandleFunc("GET /v1/table-orders", h.ListTableOrders)
	mux.HandleFunc("GET /v1/table-orders/{id}", h.GetTableOrder)
	mux.HandleFunc("POST /v1/table-orders/{id}/payment-claim", h.ClaimTableOrderPayment)
	mux.HandleFunc("POST /v1/table-orders/{id}/payment-refresh", h.RefreshTableOrderPayment)
	mux.HandleFunc("POST /v1/table-orders/{id}/cancel", h.CancelTableOrder)
	mux.HandleFunc("POST /v1/admin/login", h.AdminLogin)
	mux.HandleFunc("POST /v1/admin/logout", h.AdminLogout)
	mux.HandleFunc("GET /v1/admin/session", h.AdminSessionInfo)
	mux.HandleFunc("GET /v1/admin/reservations", h.AdminListReservations)
	mux.HandleFunc("GET /v1/admin/reservations/{id}", h.AdminGetReservation)
	mux.HandleFunc("POST /v1/admin/reservations/{id}/cancel", h.AdminCancelReservation)
	mux.HandleFunc("POST /v1/admin/reservations/{id}/confirm", h.AdminConfirmReservation)
	mux.HandleFunc("POST /v1/admin/reservations/{id}/reconcile", h.AdminReconcile)
	mux.HandleFunc("GET /v1/admin/blocks", h.AdminListBlocks)
	mux.HandleFunc("POST /v1/admin/blocks", h.AdminCreateBlock)
	mux.HandleFunc("DELETE /v1/admin/blocks/{id}", h.AdminDeleteBlock)
	mux.HandleFunc("GET /v1/admin/payment-reviews", h.AdminListReviews)
	mux.HandleFunc("POST /v1/admin/payments/{paymentId}/refunds", h.AdminRecordRefund)
	mux.HandleFunc("GET /v1/admin/email-failures", h.AdminListEmailFailures)
	mux.HandleFunc("POST /v1/admin/notifications/{notificationId}/retry", h.AdminRetryNotification)
	mux.HandleFunc("GET /v1/admin/table-orders", h.AdminListTableOrders)
	mux.HandleFunc("GET /v1/admin/table-orders/{id}", h.AdminGetTableOrder)
	mux.HandleFunc("POST /v1/admin/table-orders/{id}/confirm-payment", h.AdminConfirmTableOrderPayment)
	mux.HandleFunc("POST /v1/admin/table-orders/{id}/payment-missing", h.AdminMarkTableOrderPaymentMissing)
	mux.HandleFunc("POST /v1/admin/table-orders/{id}/status", h.AdminSetTableOrderStatus)
	mux.HandleFunc("POST /v1/admin/table-orders/{id}/cancel", h.AdminCancelTableOrder)
	mux.HandleFunc("POST /v1/admin/table-orders/{id}/refund", h.AdminRefundTableOrder)
	mux.HandleFunc("GET /v1/admin/tables", h.AdminListTables)
	mux.HandleFunc("POST /v1/admin/tables", h.AdminCreateTables)
	mux.HandleFunc("PATCH /v1/admin/tables/{id}", h.AdminUpdateTable)
	mux.HandleFunc("POST /v1/admin/tables/{id}/rotate-token", h.AdminRotateTableToken)
	mux.HandleFunc("POST /v1/orders", h.CreateOrder)
	mux.HandleFunc("GET /v1/orders/{id}", h.GetOrder)
	// Endpoint uji hanya tersedia pada sandbox DOKU yang aktif.
	if cfg.PaymentEnabled() && cfg.Doku.BaseURL == config.SandboxBaseURL {
		mux.HandleFunc("POST /v1/sandbox/orders", h.CreateOrder)
		mux.HandleFunc("GET /v1/sandbox/orders/{id}", h.GetOrder)
	}
	// Route notifikasi QRIS memakai verifier baru (non-SNAP). Handler lama
	// hanya dipakai bila adapter pembayaran baru tidak aktif.
	if h.Payments != nil {
		mux.HandleFunc("POST /v1/payments/doku/notification", h.DokuNotification)
	} else if notify != nil {
		mux.HandleFunc("POST /v1/payments/doku/notification", notify.Serve)
	}
	var handler http.Handler = logging(cors(mux, cfg.AllowedOrigins))
	if h.RequestDeadline > 0 {
		handler = withRequestDeadline(handler)
	}
	return withRequestID(handler)
}
