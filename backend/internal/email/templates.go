package email

import (
	"errors"
	"fmt"
	"html"
	"strings"
	"time"
)

// ErrTemplateUnknown berarti pasangan penerima/event tidak punya template.
var ErrTemplateUnknown = errors.New("template email tidak dikenal")

// jakarta dipakai untuk semua tampilan waktu. Jakarta tidak memakai DST.
var jakarta = time.FixedZone("WIB", 7*3600)

// Item adalah satu baris menu pada struk.
type Item struct {
	Name      string
	Quantity  int
	LineTotal int64
}

// Snapshot adalah data reservasi yang sudah commit; email hanya memakai ini.
type Snapshot struct {
	SiteName      string
	Address       string
	Code          string
	CustomerName  string
	CustomerEmail string
	StartAt       time.Time
	EndAt         time.Time
	TableLayout   string
	GuestCount    int
	Total         int64
	Items         []Item
}

// Rendered adalah hasil render siap kirim.
type Rendered struct {
	Subject string
	Text    string
	HTML    string
}

// Render menghasilkan email untuk pasangan penerima + event.
func Render(recipient, event string, snap Snapshot) (Rendered, error) {
	switch {
	case recipient == "customer" && event == "reservation_confirmed":
		return customerReceipt(snap), nil
	case recipient == "staff" && event == "reservation_confirmed":
		return staffAlert("Reservasi baru terkonfirmasi", snap), nil
	case recipient == "staff" && event == "payment_review":
		return staffReview(snap), nil
	case recipient == "staff" && event == "refund_due":
		return staffRefund(snap), nil
	default:
		return Rendered{}, fmt.Errorf("%w: %s/%s", ErrTemplateUnknown, recipient, event)
	}
}

func when(snap Snapshot) string {
	return snap.StartAt.In(jakarta).Format("Senin, 2 Januari 2006") +
		" · " + snap.StartAt.In(jakarta).Format("15:04") +
		"–" + snap.EndAt.In(jakarta).Format("15:04") + " WIB"
}

func rupiah(v int64) string {
	s := fmt.Sprintf("%d", v)
	var out []byte
	for i, c := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			out = append(out, '.')
		}
		out = append(out, byte(c))
	}
	return "Rp" + string(out)
}

func itemLines(snap Snapshot) string {
	var b strings.Builder
	for _, item := range snap.Items {
		if item.Quantity <= 0 {
			continue
		}
		if item.LineTotal > 0 {
			b.WriteString(fmt.Sprintf("- %d× %s — %s\n", item.Quantity, item.Name, rupiah(item.LineTotal)))
		} else {
			b.WriteString(fmt.Sprintf("- %d× %s (termasuk paket)\n", item.Quantity, item.Name))
		}
	}
	if b.Len() == 0 {
		return "- (tidak ada item)\n"
	}
	return b.String()
}

func customerReceipt(snap Snapshot) Rendered {
	subject := fmt.Sprintf("Reservasi %s terkonfirmasi — %s", snap.Code, snap.SiteName)
	text := strings.Join([]string{
		"Terima kasih, " + snap.CustomerName + ".",
		"",
		"Pembayaran reservasi Anda sudah diverifikasi.",
		"Kode reservasi: " + snap.Code,
		"Jadwal: " + when(snap),
		fmt.Sprintf("Tamu: %d orang · %s", snap.GuestCount, snap.TableLayout),
		"",
		"Menu:",
		itemLines(snap),
		"Total dibayar: " + rupiah(snap.Total),
		"",
		"Alamat: " + snap.Address,
		"Masuk lewat kedai, lalu naik ke lantai meeting.",
		"",
		snap.SiteName,
	}, "\n")
	return Rendered{Subject: subject, Text: text, HTML: htmlFromText(text)}
}

func staffAlert(title string, snap Snapshot) Rendered {
	subject := fmt.Sprintf("[Staf] %s — %s", title, snap.Code)
	text := strings.Join([]string{
		title,
		"Kode: " + snap.Code,
		"Pelanggan: " + snap.CustomerName + " <" + snap.CustomerEmail + ">",
		"Jadwal: " + when(snap),
		fmt.Sprintf("Tamu: %d orang · %s", snap.GuestCount, snap.TableLayout),
		"Total: " + rupiah(snap.Total),
		"",
		"Menu:",
		itemLines(snap),
	}, "\n")
	return Rendered{Subject: subject, Text: text, HTML: htmlFromText(text)}
}

func staffReview(snap Snapshot) Rendered {
	subject := fmt.Sprintf("[Staf] Pembayaran perlu ditelaah — %s", snap.Code)
	text := strings.Join([]string{
		"Ada pembayaran yang perlu ditindaklanjuti di dashboard staf.",
		"Kode: " + snap.Code,
		"Pelanggan: " + snap.CustomerName + " <" + snap.CustomerEmail + ">",
		"Jadwal: " + when(snap),
		"Total: " + rupiah(snap.Total),
		"",
		"Buka /admin/reviews untuk memeriksa bukti dan mengambil keputusan.",
	}, "\n")
	return Rendered{Subject: subject, Text: text, HTML: htmlFromText(text)}
}

func staffRefund(snap Snapshot) Rendered {
	subject := fmt.Sprintf("[Staf] Refund diperlukan — %s", snap.Code)
	text := strings.Join([]string{
		"Reservasi berbayar telah dibatalkan; refund manual perlu dicatat.",
		"Kode: " + snap.Code,
		"Pelanggan: " + snap.CustomerName + " <" + snap.CustomerEmail + ">",
		"Total dibayar: " + rupiah(snap.Total),
		"",
		"Catat refund di detail reservasi setelah dana dikembalikan.",
	}, "\n")
	return Rendered{Subject: subject, Text: text, HTML: htmlFromText(text)}
}

// htmlFromText membuat HTML sederhana yang aman (semua isi di-escape).
func htmlFromText(text string) string {
	escaped := html.EscapeString(text)
	escaped = strings.ReplaceAll(escaped, "\n", "<br>")
	return "<div style=\"font-family:system-ui,sans-serif;font-size:15px;line-height:1.6\">" + escaped + "</div>"
}
