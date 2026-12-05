package doku

// CheckoutRequest dipakai untuk DOKU Wallet lewat /checkout/v1/payment.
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
	CallbackURLResult   string `json:"callback_url_result"`
	AutoRedirect        bool   `json:"auto_redirect"`
	DisableRetryPayment bool   `json:"disable_retry_payment"`
}

type CheckoutPayment struct {
	DueDate     int      `json:"payment_due_date"`
	Methods     []string `json:"payment_method_types,omitempty"`
	URL         string   `json:"url,omitempty"`
	ExpiredDate string   `json:"expired_date,omitempty"`
}

type CheckoutAdditionalInfo struct {
	WalletNotifyURL         string `json:"doku_wallet_notify_url"`
	OverrideNotificationURL string `json:"override_notification_url"`
}

// Checkout membungkus URL di response.payment, bukan redirect_url milik VA.
type CheckoutResponse struct {
	Response CheckoutResult `json:"response"`
}

type CheckoutResult struct {
	Order   OrderStatus     `json:"order"`
	Payment CheckoutPayment `json:"payment"`
}
