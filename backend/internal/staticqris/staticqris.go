// Package staticqris memeriksa QRIS statis milik kafe (format EMVCo
// Merchant-Presented Mode) untuk pesanan dari meja.
//
// Paket ini terpisah dari adapter DOKU (paket qris): QRIS statis tidak punya
// API, pelanggan mengetik nominal sendiri, dan uang yang masuk dicek kasir di
// aplikasi merchant.
//
// QRIS dipasang sekali lewat pengaturan server, bukan diunggah dari panel
// staf, supaya akun staf yang dibobol tidak bisa menukarnya dengan QRIS orang
// lain. Paket ini memastikan teks yang dipasang benar-benar QRIS statis yang
// utuh: halaman bayar tidak boleh menampilkan kode rusak, kode dinamis, atau
// kode yang membawa nominal tetap.
package staticqris

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// MaxLength adalah batas panjang payload EMVCo.
const MaxLength = 512

// ErrInvalid membungkus semua alasan payload ditolak.
var ErrInvalid = errors.New("QRIS tidak valid")

// Code adalah QRIS statis yang sudah diperiksa.
type Code struct {
	// Payload adalah teks QR apa adanya, termasuk CRC.
	Payload string
	// MerchantName adalah nama penerima yang tampil di aplikasi pembayar.
	MerchantName string
	// MerchantCity boleh kosong.
	MerchantCity string
}

type field struct {
	id    string
	value string
	at    int
}

func invalid(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalid, fmt.Sprintf(format, args...))
}

// Parse memeriksa payload QRIS statis lalu mengambil nama dan kota
// penerimanya.
func Parse(payload string) (Code, error) {
	if payload == "" {
		return Code{}, invalid("kosong")
	}
	if len(payload) > MaxLength {
		return Code{}, invalid("lebih dari %d karakter", MaxLength)
	}
	for i := 0; i < len(payload); i++ {
		if c := payload[i]; c < 0x20 || c > 0x7e {
			return Code{}, invalid("ada karakter yang tidak bisa dicetak di posisi %d", i)
		}
	}
	fields, err := split(payload)
	if err != nil {
		return Code{}, err
	}
	if fields[0].id != "00" || fields[0].value != "01" {
		return Code{}, invalid("harus diawali 000201")
	}
	last := fields[len(fields)-1]
	if last.id != "63" || len(last.value) != 4 {
		return Code{}, invalid("harus diakhiri CRC (tag 63)")
	}
	if want := CRC16(payload[:last.at+4]); !strings.EqualFold(want, last.value) {
		return Code{}, invalid("CRC tidak cocok; kemungkinan ada karakter yang salah salin")
	}

	tags := make(map[string]string, len(fields))
	account := false
	for _, f := range fields {
		if _, dup := tags[f.id]; dup {
			return Code{}, invalid("tag %s muncul dua kali", f.id)
		}
		tags[f.id] = f.value
		if n, _ := strconv.Atoi(f.id); n >= 26 && n <= 51 {
			account = true
		}
	}
	switch tags["01"] {
	case "11":
	case "12":
		return Code{}, invalid("ini QRIS dinamis; pakai QRIS statis kafe")
	default:
		return Code{}, invalid("tag 01 harus 11 (QRIS statis)")
	}
	if _, ok := tags["54"]; ok {
		return Code{}, invalid("QRIS statis tidak boleh membawa nominal (tag 54)")
	}
	if tags["53"] != "360" {
		return Code{}, invalid("mata uang harus rupiah (5303360)")
	}
	if tags["58"] != "ID" {
		return Code{}, invalid("kode negara harus ID (5802ID)")
	}
	if !account {
		return Code{}, invalid("tidak ada informasi akun merchant (tag 26 sampai 51)")
	}
	name := strings.TrimSpace(tags["59"])
	if name == "" {
		return Code{}, invalid("nama merchant (tag 59) kosong")
	}
	return Code{
		Payload:      payload,
		MerchantName: name,
		MerchantCity: strings.TrimSpace(tags["60"]),
	}, nil
}

// split memecah payload menjadi tag tingkat atas: dua digit id, dua digit
// panjang, lalu isinya.
func split(payload string) ([]field, error) {
	var out []field
	for i := 0; i < len(payload); {
		if i+4 > len(payload) {
			return nil, invalid("data terpotong di posisi %d", i)
		}
		id := payload[i : i+2]
		n, err := strconv.Atoi(payload[i+2 : i+4])
		if err != nil || !isDigits(id) || !isDigits(payload[i+2:i+4]) {
			return nil, invalid("tag rusak di posisi %d", i)
		}
		if i+4+n > len(payload) {
			return nil, invalid("isi tag %s terpotong", id)
		}
		out = append(out, field{id: id, value: payload[i+4 : i+4+n], at: i})
		i += 4 + n
	}
	return out, nil
}

func isDigits(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return s != ""
}

// CRC16 menghitung CRC-16/CCITT-FALSE (polinom 0x1021, nilai awal 0xFFFF)
// seperti yang diwajibkan EMVCo, dalam empat digit heksadesimal huruf besar.
func CRC16(data string) string {
	crc := uint16(0xFFFF)
	for i := 0; i < len(data); i++ {
		crc ^= uint16(data[i]) << 8
		for bit := 0; bit < 8; bit++ {
			if crc&0x8000 != 0 {
				crc = crc<<1 ^ 0x1021
			} else {
				crc <<= 1
			}
		}
	}
	return fmt.Sprintf("%04X", crc)
}
