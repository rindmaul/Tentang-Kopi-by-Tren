package tableorder

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/tentang-kopi/backend/internal/reservation"
)

// Batas pesanan. Nilai yang sama dikirim ke klien lewat GET /v1/tables/{token}
// supaya form dan server tidak punya dua salinan aturan.
const (
	MaxLines       = 30
	MaxQuantity    = 20
	MaxAddOns      = 5
	MaxNoteLength  = 120
	MaxNameLength  = 40
	MaxTableNumber = 999
	MaxAreaLength  = 40

	// MaxOpenPerSession membatasi pesanan yang belum dibayar per sesi tamu.
	MaxOpenPerSession = 3
	// MaxPerTable dan TableWindow membatasi banjir pesanan dari satu meja.
	MaxPerTable = 12
	TableWindow = 10 * time.Minute

	maxReasonLength    = 500
	maxReferenceLength = 120
)

// TableTokenPattern adalah bentuk token meja yang sah (base64url).
const (
	minTokenLength = 16
	maxTokenLength = 64
)

// ValidToken memeriksa bentuk token tanpa menyentuh database.
func ValidToken(token string) bool {
	if len(token) < minTokenLength || len(token) > maxTokenLength {
		return false
	}
	for _, r := range token {
		ok := r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' || r == '_'
		if !ok {
			return false
		}
	}
	return true
}

// NewTableToken membuat token acak 128 bit untuk QR meja.
//
// Token disimpan apa adanya karena harus bisa dicetak ulang. Ia tidak memberi
// hak apa pun selain memesan ke satu meja, dan staf bisa menggantinya.
func NewTableToken() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("token meja: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

// TableLabel adalah nama meja yang ditampilkan, mis. "Meja 07".
func TableLabel(number int) string { return fmt.Sprintf("Meja %02d", number) }

// DisplayNumber adalah nomor pesanan tiga digit, mis. "021".
func DisplayNumber(no int) string { return fmt.Sprintf("%03d", no) }

// addOnRule menentukan tambahan yang ditawarkan untuk sekelompok item.
// Aturan dengan itemIDs didahulukan dari aturan kategori.
//
// Ini tebakan produk yang sengaja dipusatkan di satu tempat: katalog belum
// menandai tambahan mana yang cocok untuk menu apa.
type addOnRule struct {
	itemIDs    []string
	categories []string
	addOns     []string
}

var addOnRules = []addOnRule{
	{
		// Minuman panas non-kopi tidak memakai shot espresso.
		itemIDs: []string{
			"minuman-panas-hot-chocolate",
			"minuman-panas-hot-red-velvet",
			"minuman-panas-hot-green-matcha",
		},
		addOns: []string{"tambahan-gula-cair"},
	},
	{
		categories: []string{"minuman-panas"},
		addOns:     []string{"tambahan-extra-shoot-espresso", "tambahan-gula-aren", "tambahan-gula-cair"},
	},
	{
		categories: []string{"kopi-dingin"},
		addOns:     []string{"tambahan-extra-shoot-espresso", "tambahan-gula-aren", "tambahan-vanilla-ice-cream"},
	},
	{
		categories: []string{"non-kopi"},
		addOns:     []string{"tambahan-gula-cair", "tambahan-vanilla-ice-cream"},
	},
	{
		categories: []string{"makanan"},
		addOns:     []string{"tambahan-telor-ceplok-atau-dadar", "tambahan-nasi-putih", "tambahan-varian-sambal"},
	},
	{
		categories: []string{"camilan"},
		addOns:     []string{"tambahan-sauce", "tambahan-varian-sambal"},
	},
}

// orderableCategories adalah kategori yang bisa dipesan dari meja.
var orderableCategories = map[string]bool{
	"kopi-dingin": true, "minuman-panas": true, "non-kopi": true,
	"makanan": true, "camilan": true, "tambahan": true,
}

// AllowedAddOns mengembalikan id tambahan yang sah untuk satu item.
func AllowedAddOns(itemID, categoryID string) []string {
	for _, rule := range addOnRules {
		for _, id := range rule.itemIDs {
			if id == itemID {
				return rule.addOns
			}
		}
	}
	for _, rule := range addOnRules {
		for _, category := range rule.categories {
			if category == categoryID {
				return rule.addOns
			}
		}
	}
	return nil
}

// AddOnRulesFor menyusun peta item → tambahan untuk klien. Hanya item yang
// benar-benar ada di katalog aktif yang dimasukkan.
func AddOnRulesFor(items map[string]Item) map[string][]string {
	out := map[string][]string{}
	for id, item := range items {
		if !orderableCategories[item.CategoryID] || item.CategoryID == "tambahan" {
			continue
		}
		allowed := make([]string, 0, MaxAddOns)
		for _, addOn := range AllowedAddOns(id, item.CategoryID) {
			if target, ok := items[addOn]; ok && target.Active && target.MaxPrice == nil {
				allowed = append(allowed, addOn)
			}
		}
		if len(allowed) > 0 {
			out[id] = allowed
		}
	}
	return out
}

// normalize merapikan spasi dan memotong karakter kontrol.
func normalizeText(v string) string {
	v = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return ' '
		}
		return r
	}, v)
	return strings.Join(strings.Fields(v), " ")
}

func validText(v string, max int) bool {
	return utf8.ValidString(v) && utf8.RuneCountInString(v) <= max
}

// normalizeInput merapikan permintaan dan memeriksa bentuknya tanpa melihat
// katalog. Kesalahan dikumpulkan sekaligus.
func normalizeInput(in CreateInput) (CreateInput, *ValidationError) {
	verr := &ValidationError{}
	in.CustomerName = normalizeText(in.CustomerName)
	if in.CustomerName == "" {
		verr.Add("customerName", "nama pemesan wajib diisi")
	} else if !validText(in.CustomerName, MaxNameLength) {
		verr.Add("customerName", fmt.Sprintf("nama maksimal %d karakter", MaxNameLength))
	}
	if in.PaymentMethod != MethodQRIS && in.PaymentMethod != MethodCashier {
		verr.Add("paymentMethod", "pilih QRIS atau kasir")
	}
	if len(in.Lines) == 0 {
		verr.Add("lines", "pesanan masih kosong")
	} else if len(in.Lines) > MaxLines {
		verr.Add("lines", fmt.Sprintf("maksimal %d baris pesanan", MaxLines))
	}
	if in.ExpectedTotal < 0 {
		verr.Add("expectedTotal", "total tidak valid")
	}
	lines := make([]LineInput, 0, len(in.Lines))
	for i, line := range in.Lines {
		if i >= MaxLines {
			break
		}
		field := fmt.Sprintf("lines[%d].", i)
		line.Note = normalizeText(line.Note)
		if line.ItemID == "" {
			verr.Add(field+"itemId", "item wajib diisi")
		}
		if line.Quantity < 1 || line.Quantity > MaxQuantity {
			verr.Add(field+"quantity", fmt.Sprintf("jumlah harus 1-%d", MaxQuantity))
		}
		if !validText(line.Note, MaxNoteLength) {
			verr.Add(field+"note", fmt.Sprintf("catatan maksimal %d karakter", MaxNoteLength))
		}
		seen := map[string]bool{}
		for _, id := range line.AddOns {
			if seen[id] {
				verr.Add(field+"addOns", "tambahan tidak boleh ganda")
				break
			}
			seen[id] = true
		}
		if len(line.AddOns) > MaxAddOns {
			verr.Add(field+"addOns", fmt.Sprintf("maksimal %d tambahan", MaxAddOns))
		}
		sorted := append([]string(nil), line.AddOns...)
		sort.Strings(sorted)
		line.AddOns = sorted
		lines = append(lines, line)
	}
	in.Lines = lines
	if len(verr.Fields) > 0 {
		return in, verr
	}
	return in, nil
}

// price menghitung harga setiap baris dari katalog. Kesalahan dikumpulkan
// supaya klien bisa menandai semua baris bermasalah sekaligus.
func price(lines []LineInput, items map[string]Item) ([]Line, int64, *ValidationError) {
	verr := &ValidationError{}
	out := make([]Line, 0, len(lines))
	var total int64
	for i, line := range lines {
		field := fmt.Sprintf("lines[%d].", i)
		item, ok := items[line.ItemID]
		if !ok || !item.Active || !orderableCategories[item.CategoryID] {
			verr.Add(field+"itemId", "menu tidak tersedia")
			continue
		}
		if item.MaxPrice != nil || item.Price <= 0 {
			verr.Add(field+"itemId", "harga menu ini bervariasi, pesan di kasir")
			continue
		}
		allowed := setOf(AllowedAddOns(line.ItemID, item.CategoryID))
		addOns := make([]AddOn, 0, len(line.AddOns))
		unit := item.Price
		bad := false
		for _, id := range line.AddOns {
			target, ok := items[id]
			if !ok || !allowed[id] || !target.Active || target.MaxPrice != nil {
				verr.Add(field+"addOns", "tambahan tidak tersedia untuk menu ini")
				bad = true
				break
			}
			addOns = append(addOns, AddOn{ItemID: id, Name: target.Name, Price: target.Price})
			unit += target.Price
		}
		if bad {
			continue
		}
		lineTotal := unit * int64(line.Quantity)
		total += lineTotal
		out = append(out, Line{
			ItemID: line.ItemID, Name: item.Name, Serving: item.Serving,
			Quantity: line.Quantity, BasePrice: item.Price, UnitPrice: unit, LineTotal: lineTotal,
			AddOns: addOns, Note: line.Note,
		})
	}
	if len(verr.Fields) > 0 {
		return nil, 0, verr
	}
	return out, total, nil
}

func setOf(values []string) map[string]bool {
	m := make(map[string]bool, len(values))
	for _, v := range values {
		m[v] = true
	}
	return m
}

// referencedItems mengumpulkan id item dan tambahan yang perlu dibaca.
func referencedItems(lines []LineInput) []string {
	set := map[string]bool{}
	for _, line := range lines {
		set[line.ItemID] = true
		for _, id := range line.AddOns {
			set[id] = true
		}
	}
	ids := make([]string, 0, len(set))
	for id := range set {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	return ids
}

// RequestHash adalah sidik jari kanonis permintaan untuk idempotency. Urutan
// baris dipertahankan karena urutan itu bagian dari pesanan.
func RequestHash(in CreateInput) []byte {
	canonical := struct {
		TableToken    string      `json:"tableToken"`
		CustomerName  string      `json:"customerName"`
		PaymentMethod string      `json:"paymentMethod"`
		ExpectedTotal int64       `json:"expectedTotal"`
		Lines         []LineInput `json:"lines"`
	}{in.TableToken, in.CustomerName, in.PaymentMethod, in.ExpectedTotal, in.Lines}
	raw, err := json.Marshal(canonical)
	if err != nil {
		return nil
	}
	sum := sha256.Sum256(raw)
	return sum[:]
}

// Hours adalah jam buka satu hari ISO (Senin=1 ... Minggu=7).
type Hours struct {
	Weekday int    `json:"weekday"`
	Open    string `json:"open"`
	Close   string `json:"close"`
}

// OpenState adalah status buka kedai pada satu saat.
type OpenState struct {
	Open  bool
	Opens string
	Close string
}

// openState menentukan apakah kedai buka pada now. Pesanan diterima sejak jam
// buka sampai sebelum jam tutup.
func openState(now time.Time, loc *time.Location, hours []Hours) (OpenState, error) {
	local := now.In(loc)
	weekday := reservation.ISOWeekday(local)
	for _, h := range hours {
		if h.Weekday != weekday {
			continue
		}
		openHour, openMinute, err := reservation.ParseClock(h.Open)
		if err != nil {
			return OpenState{}, err
		}
		closeHour, closeMinute, err := reservation.ParseClock(h.Close)
		if err != nil {
			return OpenState{}, err
		}
		opens := time.Date(local.Year(), local.Month(), local.Day(), openHour, openMinute, 0, 0, loc)
		closes := time.Date(local.Year(), local.Month(), local.Day(), closeHour, closeMinute, 0, 0, loc)
		return OpenState{
			Open:  !local.Before(opens) && local.Before(closes),
			Opens: h.Open,
			Close: h.Close,
		}, nil
	}
	return OpenState{}, nil
}
