package doku

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"

	"github.com/tentang-kopi/backend/internal/payments"
)

func (g *Gateway) chargeWallet(ctx context.Context, c payments.Charge) (payments.Result, error) {
	callback, err := url.Parse(g.ReturnURL)
	if err != nil || callback.Host == "" || (callback.Scheme != "https" && callback.Scheme != "http") || g.NotificationURL == "" {
		return payments.Result{}, fmt.Errorf("DOKU Wallet butuh PAYMENT_RETURN_URL dan PUBLIC_BASE_URL")
	}
	query := callback.Query()
	query.Set("orderId", "ord_"+c.InvoiceNo)
	callback.RawQuery = query.Encode()
	req := CheckoutRequest{
		Order: CheckoutOrder{
			Order: Order{InvoiceNumber: c.InvoiceNo, Amount: c.Amount}, Currency: "IDR",
			CallbackURL: callback.String(), CallbackURLResult: callback.String(),
			AutoRedirect: true, DisableRetryPayment: true,
		},
		Payment: CheckoutPayment{DueDate: int(g.expiry.Minutes()), Methods: []string{"EMONEY_DOKU"}},
		Customer: customerFor(c.Customer),
		AdditionalInfo: CheckoutAdditionalInfo{
			WalletNotifyURL: g.NotificationURL, OverrideNotificationURL: g.NotificationURL,
		},
	}
	body, err := json.Marshal(req)
	if err != nil {
		return payments.Result{}, err
	}
	raw, err := g.client.do(ctx, "POST", "/checkout/v1/payment", body)
	if err != nil {
		return payments.Result{}, err
	}
	var out CheckoutResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return payments.Result{}, fmt.Errorf("decode checkout: %w", err)
	}
	if out.Response.Order.InvoiceNumber != c.InvoiceNo || int64(out.Response.Order.Amount) != c.Amount {
		return payments.Result{}, fmt.Errorf("invoice atau nominal respons DOKU tidak cocok")
	}
	method := out.Response.Payment.Methods
	if len(method) > 0 && (len(method) != 1 || method[0] != "EMONEY_DOKU") {
		return payments.Result{}, fmt.Errorf("respons DOKU bukan pembayaran DOKU Wallet")
	}
	paymentURL, err := url.Parse(out.Response.Payment.URL)
	if err != nil || paymentURL.Scheme != "https" || paymentURL.User != nil || !strings.HasSuffix(paymentURL.Hostname(), ".doku.com") {
		return payments.Result{}, fmt.Errorf("URL checkout DOKU tidak valid")
	}
	expiry := expiresAt(out.Response.Payment.ExpiredDate)
	if expiry == "" {
		return payments.Result{}, fmt.Errorf("masa berlaku checkout DOKU tidak valid")
	}
	return payments.Result{RedirectURL: paymentURL.String(), ExpiresAt: expiry}, nil
}
