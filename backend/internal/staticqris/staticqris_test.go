package staticqris

import (
	"errors"
	"strings"
	"testing"
)

// devPayload adalah QRIS statis contoh untuk dev; tidak bisa dibayar sungguhan.
const devPayload = "00020101021126390016ID.CO.CONTOH.DEV01159360000000000005204581253033605802ID5916TENTANG KOPI DEV6007JAKARTA6304CB49"

// withCRC melengkapi badan payload dengan tag 63 yang benar.
func withCRC(body string) string {
	body += "6304"
	return body + CRC16(body)
}

const account = "26390016ID.CO.CONTOH.DEV0115936000000000000"

func TestCRC16VektorStandar(t *testing.T) {
	if got := CRC16("123456789"); got != "29B1" {
		t.Fatalf("CRC16 = %s, mau 29B1", got)
	}
}

func TestParseContohDev(t *testing.T) {
	got, err := Parse(devPayload)
	if err != nil {
		t.Fatal(err)
	}
	if got.MerchantName != "TENTANG KOPI DEV" || got.MerchantCity != "JAKARTA" || got.Payload != devPayload {
		t.Fatalf("hasil parse salah: %+v", got)
	}
	// CRC huruf kecil tetap diterima.
	lower := devPayload[:len(devPayload)-4] + strings.ToLower(devPayload[len(devPayload)-4:])
	if _, err := Parse(lower); err != nil {
		t.Fatalf("CRC huruf kecil ditolak: %v", err)
	}
}

func TestParseMenolak(t *testing.T) {
	cases := map[string]string{
		"kosong":              "",
		"crc salah":           devPayload[:len(devPayload)-4] + "0000",
		"terpotong":           devPayload[:40],
		"tanpa crc":           "000201010211" + account + "5303360" + "5802ID" + "5904KOPI",
		"bukan 000201":        withCRC("000202010211" + account + "53033605802ID5904KOPI"),
		"dinamis":             withCRC("000201010212" + account + "53033605802ID5904KOPI"),
		"tanpa tag 01":        withCRC("000201" + account + "53033605802ID5904KOPI"),
		"membawa nominal":     withCRC("000201010211" + account + "5303360540550000" + "5802ID5904KOPI"),
		"bukan rupiah":        withCRC("000201010211" + account + "53038405802ID5904KOPI"),
		"bukan indonesia":     withCRC("000201010211" + account + "53033605802SG5904KOPI"),
		"tanpa akun":          withCRC("000201010211" + "53033605802ID5904KOPI"),
		"nama kosong":         withCRC("000201010211" + account + "53033605802ID5903   "),
		"tag ganda":           withCRC("000201010211" + account + "53033605802ID5904KOPI5904KOPI"),
		"karakter non-ascii":  withCRC("000201010211" + account + "53033605802ID5904KOPÍ"),
		"panjang bukan angka": "000201" + "01x211",
		"terlalu panjang":     withCRC("000201010211" + account + "53033605802ID" + "5904KOPI" + strings.Repeat("6299"+strings.Repeat("A", 99), 5)),
	}
	for name, payload := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := Parse(payload); !errors.Is(err, ErrInvalid) {
				t.Fatalf("payload %q seharusnya ditolak, err = %v", payload, err)
			}
		})
	}
}
