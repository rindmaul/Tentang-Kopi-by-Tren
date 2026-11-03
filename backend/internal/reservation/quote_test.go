package reservation_test

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/tentang-kopi/backend/internal/reservation"
)

// jakartaTime membuat waktu pada zona bisnis supaya test tidak bergantung TZ
// mesin yang menjalankan.
func jakartaTime(t *testing.T, value string) time.Time {
	t.Helper()
	loc, err := reservation.LoadLocation()
	if err != nil {
		t.Fatalf("zona: %v", err)
	}
	parsed, err := time.ParseInLocation("2006-01-02 15:04", value, loc)
	if err != nil {
		t.Fatalf("parse waktu: %v", err)
	}
	return parsed
}

func testConfig(t *testing.T) reservation.Config {
	t.Helper()
	loc, err := reservation.LoadLocation()
	if err != nil {
		t.Fatalf("zona: %v", err)
	}
	varMax := int64(30000)
	return reservation.Config{
		Revision: 7,
		Timezone: reservation.TimezoneName,
		Location: loc,
		Package: reservation.Package{
			ID: "meeting-room-2-jam", Price: 500_000, Currency: "IDR",
			DurationMinutes: 120, MaxGuests: 25, IncludedDrinks: 5, IncludedPlatters: 3,
			Revision: 7,
		},
		OpeningHours: []reservation.Hours{
			{Weekday: 1, Open: "10:00", Close: "21:00"},
			{Weekday: 2, Open: "10:00", Close: "21:00"},
			{Weekday: 3, Open: "10:00", Close: "21:00"},
			{Weekday: 4, Open: "10:00", Close: "21:00"},
			{Weekday: 5, Open: "10:00", Close: "22:00"},
			{Weekday: 6, Open: "08:00", Close: "22:00"},
			{Weekday: 7, Open: "08:00", Close: "21:00"},
		},
		Options: map[string][]reservation.Option{
			"room_preference": {{Kind: "room_preference", ID: "indoor"}, {Kind: "room_preference", ID: "outdoor"}},
			"table_layout":    {{Kind: "table_layout", ID: "Boardroom"}},
			"purpose":         {{Kind: "purpose", ID: "Rapat / meeting"}},
		},
		Items: map[string]reservation.Item{
			"kopi-a":      {ID: "kopi-a", Name: "Americano", CategoryID: "kopi-dingin", Price: 20_000, DrinkEligible: true, ExtraEligible: true, Active: true},
			"kopi-b":      {ID: "kopi-b", Name: "Latte", CategoryID: "kopi-dingin", Price: 22_000, DrinkEligible: true, ExtraEligible: true, Active: true},
			"kopi-c":      {ID: "kopi-c", Name: "Cappuccino", CategoryID: "kopi-dingin", Price: 21_000, DrinkEligible: true, Active: true},
			"kopi-d":      {ID: "kopi-d", Name: "Mocha", CategoryID: "kopi-dingin", Price: 23_000, DrinkEligible: true, Active: true},
			"kopi-e":      {ID: "kopi-e", Name: "Espresso", CategoryID: "kopi-dingin", Price: 18_000, DrinkEligible: true, Active: true},
			"fries":       {ID: "fries", Name: "French Fries", CategoryID: "camilan", Price: 25_000, ExtraEligible: true, Active: true},
			"nasi":        {ID: "nasi", Name: "Nasi Goreng", CategoryID: "makanan", Price: 30_000, ExtraEligible: true, Active: true},
			"nonaktif":    {ID: "nonaktif", Name: "Menu Lama", CategoryID: "makanan", Price: 10_000, ExtraEligible: true, Active: false},
			"variabel":    {ID: "variabel", Name: "Pastry", CategoryID: "makanan", Price: 15_000, MaxPrice: &varMax, ExtraEligible: true, Active: true},
			"bukan-drink": {ID: "bukan-drink", Name: "Kentang", CategoryID: "camilan", Price: 20_000, ExtraEligible: true, Active: true},
		},
		ResourceID:    "11111111-1111-1111-1111-111111111111",
		ResourceLabel: "Meeting room",
	}
}

func validRequest() reservation.Request {
	return reservation.Request{
		Date:           "2026-11-10",
		StartHour:      10,
		RoomPreference: "indoor",
		GuestCount:     8,
		TableLayout:    "Boardroom",
		Purpose:        "Rapat / meeting",
		Customer: reservation.Customer{
			Name:  "Rani Putri",
			Email: "rani@example.com",
			Phone: "0812-3456-7890",
		},
		PlatterQuantity: 1,
		Drinks: []reservation.Selection{
			{ItemID: "kopi-a", Quantity: 2},
			{ItemID: "kopi-b", Quantity: 2},
			{ItemID: "kopi-c", Quantity: 1},
		},
	}
}

func fieldOf(t *testing.T, err error) string {
	t.Helper()
	var verr *reservation.ValidationError
	if !errors.As(err, &verr) {
		t.Fatalf("error harus ValidationError, dapat %T: %v", err, err)
	}
	return verr.Fields[0].Field
}

func TestQuoteHargaDasarTanpaTambahan(t *testing.T) {
	now := jakartaTime(t, "2026-11-03 16:30")
	q, err := reservation.Build(testConfig(t), validRequest(), now)
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	if q.Total != 500_000 {
		t.Fatalf("total harus 500000, dapat %d", q.Total)
	}
	if q.ConfigRevision != 7 {
		t.Errorf("revisi konfigurasi: %d", q.ConfigRevision)
	}
	if !q.ExpiresAt.Equal(now.Add(2 * time.Minute)) {
		t.Errorf("quote harus berlaku 2 menit: %v vs %v", q.ExpiresAt, now.Add(2*time.Minute))
	}
	if len(q.Lines) != 4 { // 3 minuman + 1 platter
		t.Fatalf("jumlah baris: %d", len(q.Lines))
	}
	for _, l := range q.Lines {
		if l.LineTotal != 0 {
			t.Errorf("baris %s termasuk paket tidak boleh menambah total", l.ItemID)
		}
	}
}

func TestQuoteMenuTambahanBerbayar(t *testing.T) {
	req := validRequest()
	req.Extras = []reservation.Selection{
		{ItemID: "fries", Quantity: 2},
		{ItemID: "nasi", Quantity: 1},
	}
	q, err := reservation.Build(testConfig(t), req, jakartaTime(t, "2026-11-03 16:30"))
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	// 500.000 + 2*25.000 + 30.000
	if q.Total != 580_000 {
		t.Fatalf("total: %d, mau 580000", q.Total)
	}
	for _, l := range q.Lines {
		if l.Selection == "extra" && l.ItemID == "fries" {
			if l.ChargedQuantity != 2 || l.LineTotal != 50_000 {
				t.Errorf("baris fries salah: %+v", l)
			}
		}
	}
}

func TestPlatterMaksimalTiga(t *testing.T) {
	req := validRequest()
	req.PlatterQuantity = 3
	if _, err := reservation.Build(testConfig(t), req, jakartaTime(t, "2026-11-03 16:30")); err != nil {
		t.Fatalf("3 platter harus diterima: %v", err)
	}

	req.PlatterQuantity = 4
	_, err := reservation.Build(testConfig(t), req, jakartaTime(t, "2026-11-03 16:30"))
	if err == nil {
		t.Fatal("4 platter harus ditolak")
	}
	if field := fieldOf(t, err); field != "platterQuantity" {
		t.Fatalf("field: %s", field)
	}
}

func TestMinumanHarusTepatLima(t *testing.T) {
	cases := []struct {
		name    string
		drinks  []reservation.Selection
		wantErr bool
	}{
		{"empat", []reservation.Selection{{ItemID: "kopi-a", Quantity: 4}}, true},
		{"enam", []reservation.Selection{{ItemID: "kopi-a", Quantity: 5}, {ItemID: "kopi-b", Quantity: 1}}, true},
		{"lima", []reservation.Selection{{ItemID: "kopi-a", Quantity: 5}}, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := validRequest()
			req.Drinks = tc.drinks
			_, err := reservation.Build(testConfig(t), req, jakartaTime(t, "2026-11-03 16:30"))
			if (err != nil) != tc.wantErr {
				t.Fatalf("err=%v, wantErr=%v", err, tc.wantErr)
			}
		})
	}
}

func TestPilihanTidakValidDitolak(t *testing.T) {
	now := jakartaTime(t, "2026-11-03 16:30")
	cases := []struct {
		name   string
		mutate func(*reservation.Request)
		field  string
	}{
		{"minuman duplikat", func(r *reservation.Request) {
			r.Drinks = []reservation.Selection{{ItemID: "kopi-a", Quantity: 3}, {ItemID: "kopi-a", Quantity: 2}}
		}, "drinks[1].itemId"},
		{"minuman tidak dikenal", func(r *reservation.Request) {
			r.Drinks = []reservation.Selection{{ItemID: "tidak-ada", Quantity: 5}}
		}, "drinks[0].itemId"},
		{"minuman nonaktif", func(r *reservation.Request) {
			r.Drinks = []reservation.Selection{{ItemID: "nonaktif", Quantity: 5}}
		}, "drinks[0].itemId"},
		{"bukan kategori minuman", func(r *reservation.Request) {
			r.Drinks = []reservation.Selection{{ItemID: "bukan-drink", Quantity: 5}}
		}, "drinks[0].itemId"},
		{"tambahan duplikat", func(r *reservation.Request) {
			r.Extras = []reservation.Selection{{ItemID: "fries", Quantity: 1}, {ItemID: "fries", Quantity: 1}}
		}, "extras[1].itemId"},
		{"tambahan harga bervariasi", func(r *reservation.Request) {
			r.Extras = []reservation.Selection{{ItemID: "variabel", Quantity: 1}}
		}, "extras[0].itemId"},
		{"tambahan melebihi 20", func(r *reservation.Request) {
			r.Extras = []reservation.Selection{{ItemID: "fries", Quantity: 21}}
		}, "extras[0].quantity"},
		{"ruang tidak dikenal", func(r *reservation.Request) { r.RoomPreference = "atap" }, "roomPreference"},
		{"tamu nol", func(r *reservation.Request) { r.GuestCount = 0 }, "guestCount"},
		{"tamu 26", func(r *reservation.Request) { r.GuestCount = 26 }, "guestCount"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := validRequest()
			tc.mutate(&req)
			_, err := reservation.Build(testConfig(t), req, now)
			if err == nil {
				t.Fatal("harus ditolak")
			}
			if field := fieldOf(t, err); !strings.HasPrefix(field, tc.field) {
				t.Fatalf("field %q, mau %q", field, tc.field)
			}
		})
	}
}

func TestKuantitasTambahanDuaPuluhDiterima(t *testing.T) {
	req := validRequest()
	req.Extras = []reservation.Selection{{ItemID: "fries", Quantity: 20}}
	q, err := reservation.Build(testConfig(t), req, jakartaTime(t, "2026-11-03 16:30"))
	if err != nil {
		t.Fatalf("20 item harus diterima: %v", err)
	}
	if q.Total != 500_000+20*25_000 {
		t.Fatalf("total: %d", q.Total)
	}
}

func TestJendelaPemesanan(t *testing.T) {
	now := jakartaTime(t, "2026-11-03 16:30")
	cases := []struct {
		date    string
		wantErr bool
	}{
		{"2026-11-01", true},  // kemarin
		{"2026-11-02", true},  // kemarin
		{"2026-11-03", true},  // hari ini: minimal besok
		{"2026-11-04", false}, // besok
		{"2027-01-02", false}, // 60 hari
		{"2027-01-03", true},  // 61 hari
	}
	for _, tc := range cases {
		t.Run(tc.date, func(t *testing.T) {
			req := validRequest()
			req.Date = tc.date
			_, err := reservation.Build(testConfig(t), req, now)
			if (err != nil) != tc.wantErr {
				t.Fatalf("err=%v, mau error=%v", err, tc.wantErr)
			}
		})
	}
}

func TestJamBukaDanTutup(t *testing.T) {
	now := jakartaTime(t, "2026-11-03 16:30")
	cases := []struct {
		name      string
		date      string
		startHour int
		wantErr   bool
	}{
		{"senin sebelum buka", "2026-11-09", 9, true},
		{"senin pas buka", "2026-11-09", 10, false},
		{"senin selesai tepat tutup", "2026-11-09", 19, false},
		{"senin lewat tutup", "2026-11-09", 20, true},
		{"jumat malam", "2026-11-13", 20, false},
		{"jumat lewat", "2026-11-13", 21, true},
		{"sabtu pagi", "2026-11-14", 8, false},
		{"minggu pagi", "2026-11-15", 8, false},
		{"minggu lewat", "2026-11-15", 20, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := validRequest()
			req.Date = tc.date
			req.StartHour = tc.startHour
			_, err := reservation.Build(testConfig(t), req, now)
			if (err != nil) != tc.wantErr {
				t.Fatalf("err=%v, mau error=%v", err, tc.wantErr)
			}
		})
	}
}

func TestDataPemesan(t *testing.T) {
	now := jakartaTime(t, "2026-11-03 16:30")
	cases := []struct {
		name   string
		mutate func(*reservation.Request)
		field  string
	}{
		{"nama pendek", func(r *reservation.Request) { r.Customer.Name = "Ra" }, "customer.name"},
		{"nama kosong", func(r *reservation.Request) { r.Customer.Name = "   " }, "customer.name"},
		{"email salah", func(r *reservation.Request) { r.Customer.Email = "bukan-email" }, "customer.email"},
		{"email kosong", func(r *reservation.Request) { r.Customer.Email = "" }, "customer.email"},
		{"telepon salah", func(r *reservation.Request) { r.Customer.Phone = "12345" }, "customer.phone"},
		{"instansi panjang", func(r *reservation.Request) { r.Customer.Organization = strings.Repeat("a", 121) }, "customer.organization"},
		{"catatan panjang", func(r *reservation.Request) { r.Notes = strings.Repeat("a", 1001) }, "notes"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := validRequest()
			tc.mutate(&req)
			_, err := reservation.Build(testConfig(t), req, now)
			if err == nil {
				t.Fatal("harus ditolak")
			}
			if field := fieldOf(t, err); field != tc.field {
				t.Fatalf("field %q, mau %q", field, tc.field)
			}
		})
	}
}

func TestNormalisasiTelepon(t *testing.T) {
	cases := map[string]string{
		"081234567890":      "+6281234567890",
		"0812-3456-7890":    "+6281234567890",
		"6281234567890":     "+6281234567890",
		"+62 812 3456 7890": "+6281234567890",
		"81234567890":       "+6281234567890",
	}
	for input, want := range cases {
		got, err := reservation.NormalizePhone(input)
		if err != nil {
			t.Fatalf("%q: %v", input, err)
		}
		if got != want {
			t.Errorf("%q -> %q, mau %q", input, got, want)
		}
	}
	for _, bad := range []string{"", "123", "+1 555 0100", "abc"} {
		if _, err := reservation.NormalizePhone(bad); err == nil {
			t.Errorf("%q harus ditolak", bad)
		}
	}
}

func TestJamMulaiHarusValid(t *testing.T) {
	req := validRequest()
	req.StartHour = 24
	if _, err := reservation.Build(testConfig(t), req, jakartaTime(t, "2026-11-03 16:30")); err == nil {
		t.Fatal("jam 24 harus ditolak")
	}
}
