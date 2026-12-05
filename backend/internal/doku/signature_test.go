package doku

import (
	"strings"
	"testing"
)

// TestDigest menghasilkan digest stabil untuk body yang sama.
func TestDigest(t *testing.T) {
	body := []byte(`{"order":{"id":"INV-1","amount":20000}}`)
	want := Digest(body)
	if want == "" {
		t.Fatal("digest body tidak boleh kosong")
	}
	if got := Digest([]byte(`{"order":{"id":"INV-1","amount":20000}}`)); got != want {
		t.Fatalf("digest harus deterministik: %s != %s", got, want)
	}
	if got := Digest(nil); got != "" {
		t.Fatalf("digest body kosong harus string kosong, dapat %q", got)
	}
	if Digest(body) == Digest([]byte(`{"order":{"id":"INV-2"}}`)) {
		t.Fatal("digest body berbeda harus berbeda")
	}
}

// TestStringToSign memakai contoh komponen dari dokumentasi DOKU.
func TestStringToSign(t *testing.T) {
	c := New(nil, "", "MCH-0001-10791114622547", "secret", "newline")
	got := c.StringToSign(
		"cc682442-6c22-493e-8121-b9ef6b3fa728",
		"2020-08-11T08:45:42Z",
		"/doku-virtual-account/v2/payment-code",
		"5WIYK2TJg6iiZ0d5v4IXSR0EkYEkYOezJIma3Ufli5s=",
	)
	want := strings.Join([]string{
		"Client-Id:MCH-0001-10791114622547",
		"Request-Id:cc682442-6c22-493e-8121-b9ef6b3fa728",
		"Request-Timestamp:2020-08-11T08:45:42Z",
		"Request-Target:/doku-virtual-account/v2/payment-code",
		"Digest:5WIYK2TJg6iiZ0d5v4IXSR0EkYEkYOezJIma3Ufli5s=",
	}, "\n")
	if got != want {
		t.Fatalf("stringToSign salah:\ndapat %q\n_expect %q", got, want)
	}
	if strings.HasSuffix(got, "\n") {
		t.Fatal("stringToSign tidak boleh berakhir dengan baris baru")
	}
}

// TestSignShape memastikan awalan dan konsistensi signature.
func TestSignShape(t *testing.T) {
	c := New(nil, "", "client", "secret", "newline")
	sig := c.Sign("rid", "ts", "/path", "digest")
	if !strings.HasPrefix(sig, "HMACSHA256=") {
		t.Fatalf("signature harus berawalan HMACSHA256=, dapat %q", sig)
	}
	if sig != c.Sign("rid", "ts", "/path", "digest") {
		t.Fatal("signature harus deterministik untuk input sama")
	}
	if sig == c.Sign("rid", "ts", "/path", "lain") {
		t.Fatal("digest berbeda harus menghasilkan signature berbeda")
	}
}

// TestVerifyNotification menolak signature yang salah dan menerima yang benar.
func TestVerifyNotification(t *testing.T) {
	c := New(nil, "", "client", "secret", "newline")
	body := []byte(`{"order":{"id":"INV-1"}}`)
	target := "/v1/payments/doku/notification"
	good := c.Sign("rid", "ts", target, Digest(body))
	if err := c.VerifyNotification("rid", "ts", target, body, good); err != nil {
		t.Fatalf("signature benar harus diterima: %v", err)
	}
	if err := c.VerifyNotification("rid", "ts", target, body, "HMACSHA256=palsu"); err == nil {
		t.Fatal("signature palsu harus ditolak")
	}
	// Body yang dimodifikasi harus gagal walau header tidak berubah.
	if err := c.VerifyNotification("rid", "ts", target, []byte(`{"order":{"id":"INV-9"}}`), good); err == nil {
		t.Fatal("body berbeda harus menolak signature lama")
	}
}

// TestSeparatorMode memastikan mode concat tidak memakai baris baru.
func TestSeparatorMode(t *testing.T) {
	concat := New(nil, "", "c", "s", "concat")
	got := concat.StringToSign("rid", "ts", "/p", "d")
	if strings.Contains(got, "\n") {
		t.Fatalf("mode concat tidak boleh memakai baris baru: %q", got)
	}
}
