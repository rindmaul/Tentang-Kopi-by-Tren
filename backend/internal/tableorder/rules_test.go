package tableorder

import (
	"bytes"
	"strings"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/catalog"
	"github.com/tentang-kopi/backend/internal/reservation"
)

func katalogUji(t *testing.T) map[string]Item {
	t.Helper()
	menu, err := catalog.SeedMenu()
	if err != nil {
		t.Fatalf("seed menu: %v", err)
	}
	items := map[string]Item{}
	for _, category := range menu {
		for _, it := range category.Items {
			items[it.ID] = Item{
				ID: it.ID, Name: it.Name, CategoryID: category.ID,
				Price: it.Price, MaxPrice: it.MaxPrice, Active: true,
			}
		}
	}
	return items
}

func inputUji(lines ...LineInput) CreateInput {
	return CreateInput{
		TableToken: strings.Repeat("a", 22), CustomerName: "Rina",
		PaymentMethod: MethodCashier, Lines: lines,
	}
}

func TestHargaMenghitungTambahanDanJumlah(t *testing.T) {
	items := katalogUji(t)
	lines, total, verr := price([]LineInput{
		{ItemID: "kopi-dingin-cafe-latte", Quantity: 2, AddOns: []string{"tambahan-extra-shoot-espresso"}},
		{ItemID: "makanan-nasi-ayam-lombok-ijo", Quantity: 1, AddOns: []string{"tambahan-telor-ceplok-atau-dadar"}},
		{ItemID: "tambahan-nasi-putih", Quantity: 3},
	}, items)
	if verr != nil {
		t.Fatalf("harga: %v", verr)
	}
	// (20.500 + 7.000) × 2 + (35.000 + 5.000) + 6.000 × 3
	if want := int64(55_000 + 40_000 + 18_000); total != want {
		t.Fatalf("total %d, mau %d", total, want)
	}
	if lines[0].BasePrice != 20_500 || lines[0].UnitPrice != 27_500 || lines[0].LineTotal != 55_000 {
		t.Fatalf("baris pertama salah: %+v", lines[0])
	}
	if len(lines[0].AddOns) != 1 || lines[0].AddOns[0].Name != "Extra Shot Espresso" {
		t.Fatalf("tambahan harus memakai nama katalog: %+v", lines[0].AddOns)
	}
}

func TestHargaMenolakPilihanTidakSah(t *testing.T) {
	items := katalogUji(t)
	nonaktif := items["kopi-dingin-americano"]
	nonaktif.Active = false
	items["kopi-dingin-americano"] = nonaktif
	rentang := items["camilan-dimsum"]
	maks := rentang.Price + 5_000
	rentang.MaxPrice = &maks
	items["camilan-dimsum"] = rentang

	cases := map[string]struct {
		line  LineInput
		field string
	}{
		"item tidak ada":                {LineInput{ItemID: "tidak-ada", Quantity: 1}, "lines[0].itemId"},
		"item nonaktif":                 {LineInput{ItemID: "kopi-dingin-americano", Quantity: 1}, "lines[0].itemId"},
		"harga bervariasi":              {LineInput{ItemID: "camilan-dimsum", Quantity: 1}, "lines[0].itemId"},
		"tambahan bukan untuk menu ini": {LineInput{ItemID: "makanan-chiken-katsu", Quantity: 1, AddOns: []string{"tambahan-gula-aren"}}, "lines[0].addOns"},
		"es krim pada minuman panas":    {LineInput{ItemID: "minuman-panas-cafe-latte", Quantity: 1, AddOns: []string{"tambahan-vanilla-ice-cream"}}, "lines[0].addOns"},
		"espresso pada cokelat hangat":  {LineInput{ItemID: "minuman-panas-hot-chocolate", Quantity: 1, AddOns: []string{"tambahan-extra-shoot-espresso"}}, "lines[0].addOns"},
		"menu biasa sebagai tambahan":   {LineInput{ItemID: "kopi-dingin-cafe-latte", Quantity: 1, AddOns: []string{"camilan-french-fries"}}, "lines[0].addOns"},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			_, _, verr := price([]LineInput{tc.line}, items)
			if verr == nil || len(verr.Fields) != 1 || verr.Fields[0].Field != tc.field {
				t.Fatalf("harus gagal di %s, dapat %+v", tc.field, verr)
			}
		})
	}
}

func TestSemuaTambahanAdaDiKatalog(t *testing.T) {
	items := katalogUji(t)
	for i, rule := range addOnRules {
		for _, id := range rule.addOns {
			item, ok := items[id]
			if !ok || item.CategoryID != "tambahan" {
				t.Errorf("aturan %d memakai tambahan yang bukan kategori tambahan: %s", i, id)
			}
		}
		for _, id := range rule.itemIDs {
			if _, ok := items[id]; !ok {
				t.Errorf("aturan %d memakai item yang tidak ada: %s", i, id)
			}
		}
		if len(rule.addOns) > MaxAddOns {
			t.Errorf("aturan %d melebihi batas %d tambahan", i, MaxAddOns)
		}
	}
}

func TestAturanTambahanUntukKlien(t *testing.T) {
	rules := AddOnRulesFor(katalogUji(t))
	if got := len(rules["kopi-dingin-americano"]); got != 3 {
		t.Errorf("kopi dingin harus punya 3 tambahan, dapat %d", got)
	}
	if got := rules["minuman-panas-hot-chocolate"]; len(got) != 1 || got[0] != "tambahan-gula-cair" {
		t.Errorf("cokelat hangat hanya gula cair, dapat %v", got)
	}
	if _, ok := rules["tambahan-nasi-putih"]; ok {
		t.Error("item tambahan tidak punya tambahan lagi")
	}
}

func TestNormalisasiMengumpulkanSemuaKesalahan(t *testing.T) {
	in := inputUji(
		LineInput{ItemID: "", Quantity: 0},
		LineInput{ItemID: "kopi-dingin-americano", Quantity: 21, Note: strings.Repeat("x", MaxNoteLength+1)},
		LineInput{ItemID: "kopi-dingin-americano", Quantity: 1, AddOns: []string{"a", "a"}},
	)
	in.CustomerName = "   "
	in.PaymentMethod = "transfer"
	_, verr := normalizeInput(in)
	if verr == nil {
		t.Fatal("input rusak harus ditolak")
	}
	fields := map[string]bool{}
	for _, f := range verr.Fields {
		fields[f.Field] = true
	}
	for _, want := range []string{
		"customerName", "paymentMethod", "lines[0].itemId", "lines[0].quantity",
		"lines[1].quantity", "lines[1].note", "lines[2].addOns",
	} {
		if !fields[want] {
			t.Errorf("kesalahan %s tidak dilaporkan: %+v", want, verr.Fields)
		}
	}
}

func TestNormalisasiMerapikanTeks(t *testing.T) {
	in := inputUji(LineInput{ItemID: "kopi-dingin-americano", Quantity: 1, Note: "  es \n sedikit\t", AddOns: []string{"b", "a"}})
	in.CustomerName = "  Rina \u0007 Putri "
	out, verr := normalizeInput(in)
	if verr != nil {
		t.Fatalf("normalisasi: %v", verr)
	}
	if out.CustomerName != "Rina Putri" || out.Lines[0].Note != "es sedikit" {
		t.Fatalf("teks tidak rapi: %q %q", out.CustomerName, out.Lines[0].Note)
	}
	if out.Lines[0].AddOns[0] != "a" {
		t.Fatal("tambahan harus diurutkan supaya sidik jari stabil")
	}
}

func TestSidikJariMembedakanIsi(t *testing.T) {
	a := inputUji(LineInput{ItemID: "x", Quantity: 1})
	b := inputUji(LineInput{ItemID: "x", Quantity: 2})
	if !bytes.Equal(RequestHash(a), RequestHash(a)) {
		t.Fatal("sidik jari harus stabil")
	}
	if bytes.Equal(RequestHash(a), RequestHash(b)) {
		t.Fatal("isi berbeda harus punya sidik jari berbeda")
	}
}

func TestStatusBukaMengikutiJamHariItu(t *testing.T) {
	loc, err := reservation.LoadLocation()
	if err != nil {
		t.Fatalf("zona: %v", err)
	}
	hours := []Hours{{Weekday: 6, Open: "08:00", Close: "22:00"}}
	cases := []struct {
		at   time.Time
		open bool
	}{
		{time.Date(2026, 11, 28, 7, 59, 59, 0, loc), false},
		{time.Date(2026, 11, 28, 8, 0, 0, 0, loc), true},
		{time.Date(2026, 11, 28, 21, 59, 59, 0, loc), true},
		{time.Date(2026, 11, 28, 22, 0, 0, 0, loc), false},
		{time.Date(2026, 11, 29, 12, 0, 0, 0, loc), false}, // Minggu tidak terdaftar
	}
	for _, tc := range cases {
		// Dikirim dalam UTC supaya konversi zona ikut teruji.
		got, err := openState(tc.at.UTC(), loc, hours)
		if err != nil {
			t.Fatalf("openState: %v", err)
		}
		if got.Open != tc.open {
			t.Errorf("%s: buka=%v, mau %v", tc.at, got.Open, tc.open)
		}
	}
}

func TestTokenMejaAcakDanSah(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 200; i++ {
		token, err := NewTableToken()
		if err != nil {
			t.Fatalf("token: %v", err)
		}
		if !ValidToken(token) || seen[token] {
			t.Fatalf("token tidak sah atau berulang: %q", token)
		}
		seen[token] = true
	}
	for _, bad := range []string{"", "7", "07", strings.Repeat("a", 15), strings.Repeat("a", 65), "aaaaaaaaaaaaaaaa/../x", "aaaaaaaaaaaaaaaa'--"} {
		if ValidToken(bad) {
			t.Errorf("token %q harus ditolak", bad)
		}
	}
}

func TestLabelDanNomor(t *testing.T) {
	if TableLabel(7) != "Meja 07" || TableLabel(120) != "Meja 120" {
		t.Error("label meja salah")
	}
	if DisplayNumber(21) != "021" || DisplayNumber(1204) != "1204" {
		t.Error("nomor pesanan salah")
	}
}
