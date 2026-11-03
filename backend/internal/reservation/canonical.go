package reservation

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"sort"
	"time"
)

// codeAlphabet sengaja tanpa huruf/angka mirip (I, O, 0, 1) supaya kode
// reservasi tidak salah dibaca saat disalin dari layar atau WhatsApp.
const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

// newBookingCode membuat kode seperti TK-1103-K7M.
func newBookingCode(now time.Time, loc *time.Location) (string, error) {
	buf := make([]byte, 3)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("kode reservasi: %w", err)
	}
	suffix := make([]byte, len(buf))
	for i, b := range buf {
		suffix[i] = codeAlphabet[int(b)%len(codeAlphabet)]
	}
	return fmt.Sprintf("TK-%s-%s", now.In(loc).Format("0102"), suffix), nil
}

// RequestHash menghasilkan sidik jari kanonis untuk idempotency.
//
// Urutan pilihan diurutkan dulu supaya dua request yang isinya sama tetapi
// urutan array berbeda tetap dianggap payload yang sama.
func RequestHash(req Request) []byte {
	drinks := append([]Selection(nil), req.Drinks...)
	extras := append([]Selection(nil), req.Extras...)
	sortSelections(drinks)
	sortSelections(extras)

	canonical := struct {
		Date            string      `json:"date"`
		StartHour       int         `json:"startHour"`
		RoomPreference  string      `json:"roomPreference"`
		GuestCount      int         `json:"guestCount"`
		TableLayout     string      `json:"tableLayout"`
		Purpose         string      `json:"purpose"`
		CustomerName    string      `json:"customerName"`
		CustomerEmail   string      `json:"customerEmail"`
		CustomerPhone   string      `json:"customerPhone"`
		Organization    string      `json:"organization"`
		Notes           string      `json:"notes"`
		PlatterQuantity int         `json:"platterQuantity"`
		Drinks          []Selection `json:"drinks"`
		Extras          []Selection `json:"extras"`
	}{
		Date: req.Date, StartHour: req.StartHour, RoomPreference: req.RoomPreference,
		GuestCount: req.GuestCount, TableLayout: req.TableLayout, Purpose: req.Purpose,
		CustomerName: req.Customer.Name, CustomerEmail: req.Customer.Email,
		CustomerPhone: req.Customer.Phone, Organization: req.Customer.Organization,
		Notes: req.Notes, PlatterQuantity: req.PlatterQuantity,
		Drinks: drinks, Extras: extras,
	}
	raw, err := json.Marshal(canonical)
	if err != nil {
		return nil
	}
	sum := sha256.Sum256(raw)
	return sum[:]
}

func sortSelections(s []Selection) {
	sort.SliceStable(s, func(i, j int) bool {
		if s[i].ItemID != s[j].ItemID {
			return s[i].ItemID < s[j].ItemID
		}
		return s[i].Quantity < s[j].Quantity
	})
}
