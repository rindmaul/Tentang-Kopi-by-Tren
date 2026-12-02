package doku

import (
	"context"
	"strings"

	"github.com/tentang-kopi/backend/internal/payments"
)

// Status menerjemahkan status non-SNAP untuk VA maupun DOKU Wallet.
func (g *Gateway) Status(ctx context.Context, invoiceNo string) (payments.Status, error) {
	res, err := g.client.CheckStatus(ctx, invoiceNo)
	if err != nil {
		return payments.StatusUnknown, err
	}
	return FromDokuStatus(latestStatus(res)), nil
}

// Expiry membaca masa berlaku VA yang dilaporkan DOKU.
func (g *Gateway) Expiry(ctx context.Context, invoiceNo string) string {
	res, err := g.client.CheckStatus(ctx, invoiceNo)
	if err != nil {
		return ""
	}
	return res.VirtualAccountInfo.ExpiresAt()
}

func latestStatus(res *StatusResponse) string {
	if res == nil {
		return ""
	}
	return res.Transaction.Status
}

// TIMEOUT dan REDIRECT belum final; keduanya tetap pending.
func FromDokuStatus(status string) payments.Status {
	switch strings.ToUpper(strings.TrimSpace(status)) {
	case DokuStatusSuccess:
		return payments.StatusPaid
	case DokuStatusPending, DokuStatusTimeout, DokuStatusRedirect:
		return payments.StatusPending
	case DokuStatusExpired:
		return payments.StatusExpired
	case DokuStatusFailed:
		return payments.StatusFailed
	case DokuStatusRefunded:
		return payments.StatusRefunded
	default:
		return payments.StatusUnknown
	}
}
