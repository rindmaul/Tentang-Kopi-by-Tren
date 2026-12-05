package order

import (
	"github.com/tentang-kopi/backend/internal/model"
	"github.com/tentang-kopi/backend/internal/payments"
)

func customerOf(c *model.Contact) *payments.Customer {
	if c == nil {
		return nil
	}
	return &payments.Customer{Name: c.Name, Email: c.Email, Phone: c.Phone}
}

func channelOf(requested string) string {
	if requested == "" {
		return "va"
	}
	return requested
}
