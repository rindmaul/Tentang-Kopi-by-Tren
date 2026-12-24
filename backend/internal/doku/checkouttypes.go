package doku

import "time"

// CheckoutRequest dipakai untuk DOKU Checkout (Wallet maupun QRIS).
type CheckoutRequest struct {
	Order          CheckoutOrder          `json:"order"`
	Payment        CheckoutPayment        `json:"payment"`
	Customer       *Customer              `json:"customer,omitempty"`
	AdditionalInfo CheckoutAdditionalInfo `json:"additional_info"`
}

type CheckoutOrder struct {
	Order
	Currency            string `json:"currency"`
	CallbackURL         string `json:"callback_url"`
	CallbackURLCancel   string `json:"callback_url_cancel,omitempty"`
	CallbackURLResult   string `json:"callback_url_result"`
	AutoRedirect        bool   `json:"auto_redirect,omitempty"`
	DisableRetryPayment bool   `json:"disable_retry_payment,omitempty"`
}

type CheckoutPayment struct {
	DueDate     int      `json:"payment_due_date"`
	Methods     []string `json:"payment_method_types,omitempty"`
	URL         string   `json:"url,omitempty"`
	ExpiredDate string   `json:"expired_date,omitempty"`
	TokenID     string   `json:"token_id,omitempty"`
}

type CheckoutAdditionalInfo struct {
	WalletNotifyURL         string `json:"doku_wallet_notify_url,omitempty"`
	OverrideNotificationURL string `json:"override_notification_url,omitempty"`
}

// Checkout membungkus URL di response.payment, bukan redirect_url milik VA.
type CheckoutResponse struct {
	Response CheckoutResult `json:"response"`
}

type CheckoutResult struct {
	Order   OrderStatus     `json:"order"`
	Payment CheckoutPayment `json:"payment"`
}

// ExpiresAt mengubah payment.expired_date Checkout (WIB) menjadi waktu UTC.
// Waktu kosong atau format tidak dikenal mengembalikan false agar pemanggil
// dapat memakai deadline reservasi sebagai fallback.
func (p CheckoutPayment) ExpiresAt() (time.Time, bool) {
	if p.ExpiredDate == "" {
		return time.Time{}, false
	}
	t, err := time.ParseInLocation("20060102150405", p.ExpiredDate, wib)
	if err != nil {
		return time.Time{}, false
	}
	return t.UTC(), true
}
