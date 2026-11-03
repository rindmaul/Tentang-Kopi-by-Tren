// Package reservation berisi aturan bisnis reservasi meeting room.
//
// Semua uang adalah integer rupiah. Semua keputusan waktu memakai zona bisnis
// Asia/Jakarta; fungsi di sini menerima `now` supaya bisa diuji deterministik.
package reservation

import (
	"fmt"
	"strconv"
	"time"

	// tzdata di-embed supaya container tanpa /usr/share/zoneinfo tetap benar.
	_ "time/tzdata"
)

const (
	// TimezoneName adalah zona bisnis yang dipakai semua perhitungan.
	TimezoneName = "Asia/Jakarta"

	// Jendela pemesanan: besok sampai 60 hari kalender ke depan.
	MinDaysAhead = 1
	MaxDaysAhead = 60
)

// LoadLocation memuat zona bisnis.
func LoadLocation() (*time.Location, error) {
	loc, err := time.LoadLocation(TimezoneName)
	if err != nil {
		return nil, fmt.Errorf("zona %s tidak tersedia: %w", TimezoneName, err)
	}
	return loc, nil
}

// TodayIn mengembalikan awal hari ini (00:00) menurut zona bisnis.
func TodayIn(now time.Time, loc *time.Location) time.Time {
	local := now.In(loc)
	return time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, loc)
}

// ParseDate mengubah "YYYY-MM-DD" menjadi tengah malam di zona bisnis.
func ParseDate(value string, loc *time.Location) (time.Time, error) {
	day, err := time.ParseInLocation("2006-01-02", value, loc)
	if err != nil {
		return time.Time{}, fmt.Errorf("tanggal harus berformat YYYY-MM-DD")
	}
	return day, nil
}

// BookingWindow mengembalikan tanggal paling awal dan paling akhir yang boleh
// dipesan, keduanya sebagai tengah malam zona bisnis.
func BookingWindow(now time.Time, loc *time.Location) (earliest, latest time.Time) {
	today := TodayIn(now, loc)
	return today.AddDate(0, 0, MinDaysAhead), today.AddDate(0, 0, MaxDaysAhead)
}

// ValidateBookingDate memastikan tanggal berada di jendela pemesanan.
func ValidateBookingDate(date, now time.Time, loc *time.Location) error {
	earliest, latest := BookingWindow(now, loc)
	day := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, loc)
	if day.Before(earliest) {
		return fmt.Errorf("reservasi paling cepat besok (%s)", earliest.Format("2006-01-02"))
	}
	if day.After(latest) {
		return fmt.Errorf("reservasi paling lambat %d hari ke depan (%s)", MaxDaysAhead, latest.Format("2006-01-02"))
	}
	return nil
}

// ISOWeekday mengubah time.Weekday menjadi ISO (Senin=1 ... Minggu=7).
func ISOWeekday(t time.Time) int {
	return ((int(t.Weekday()) + 6) % 7) + 1
}

// ParseClock membaca "HH:MM" menjadi jam dan menit.
func ParseClock(value string) (hour, minute int, err error) {
	if len(value) != 5 || value[2] != ':' {
		return 0, 0, fmt.Errorf("jam %q harus berformat HH:MM", value)
	}
	hour, err = strconv.Atoi(value[0:2])
	if err != nil {
		return 0, 0, fmt.Errorf("jam %q tidak valid", value)
	}
	minute, err = strconv.Atoi(value[3:5])
	if err != nil {
		return 0, 0, fmt.Errorf("jam %q tidak valid", value)
	}
	if hour < 0 || hour > 23 || minute < 0 || minute > 59 {
		return 0, 0, fmt.Errorf("jam %q di luar rentang", value)
	}
	return hour, minute, nil
}
