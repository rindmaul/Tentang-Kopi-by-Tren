package config

import (
	"crypto/rsa"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/tentang-kopi/backend/internal/staticqris"
)

// validate mengumpulkan semua kesalahan konfigurasi sekaligus supaya operator
// tidak memperbaiki satu per satu.
func (c Config) validate() error {
	var errs []error
	add := func(format string, args ...any) { errs = append(errs, fmt.Errorf(format, args...)) }

	if c.Env != EnvDevelopment && c.Env != EnvTest && c.Env != EnvProduction {
		add("APP_ENV harus development, test, atau production (dapat %q)", string(c.Env))
	}

	if port, err := strconv.Atoi(c.Port); err != nil || port < 1 || port > 65535 {
		add("PORT harus angka 1-65535 (dapat %q)", c.Port)
	}

	if err := c.validateDatabase(); err != nil {
		errs = append(errs, err)
	}
	if err := c.validateReservations(); err != nil {
		errs = append(errs, err)
	}
	if err := c.validateOrdering(); err != nil {
		errs = append(errs, err)
	}
	if err := c.validatePayment(); err != nil {
		errs = append(errs, err)
	}
	if err := c.validateEmail(); err != nil {
		errs = append(errs, err)
	}
	errs = append(errs, c.validateURLs()...)

	if len(errs) > 0 {
		return fmt.Errorf("konfigurasi tidak valid:\n%w", errors.Join(errs...))
	}
	return nil
}

func (c Config) validateDatabase() error {
	if c.Database.URL == "" {
		if c.Env == EnvTest {
			return nil
		}
		return errors.New("DATABASE_URL wajib diisi (kecuali APP_ENV=test)")
	}
	u, err := url.Parse(c.Database.URL)
	if err != nil || (u.Scheme != "postgres" && u.Scheme != "postgresql") || u.Host == "" {
		return errors.New("DATABASE_URL harus URL postgres://user:pass@host:port/db yang valid")
	}
	if u.Fragment != "" {
		return errors.New("DATABASE_URL tidak boleh memuat fragment")
	}
	// Di produksi password wajib. Kluster development lokal biasanya memakai
	// trust auth tanpa password.
	if c.Env == EnvProduction {
		if u.User == nil {
			return errors.New("DATABASE_URL wajib memuat user dan password pada APP_ENV=production")
		}
		if _, ok := u.User.Password(); !ok {
			return errors.New("DATABASE_URL harus memuat password pada APP_ENV=production")
		}
	}
	if c.Database.APIPoolMax < 1 || c.Database.APIPoolMax > 50 {
		return fmt.Errorf("DB_API_POOL_MAX harus antara 1 dan 50 (dapat %d)", c.Database.APIPoolMax)
	}
	if c.Database.WorkerPoolMax < 1 || c.Database.WorkerPoolMax > 20 {
		return fmt.Errorf("DB_WORKER_POOL_MAX harus antara 1 dan 20 (dapat %d)", c.Database.WorkerPoolMax)
	}
	if c.Database.StatementTimeout < 10*time.Millisecond || c.Database.StatementTimeout > 5*time.Second {
		return fmt.Errorf("DB_STATEMENT_TIMEOUT_MS harus antara 10 dan 5000 (dapat %d)", c.Database.StatementTimeout/time.Millisecond)
	}
	return nil
}

func (c Config) validateReservations() error {
	if c.Reservations.PaymentMinutes < 5 || c.Reservations.PaymentMinutes > 60 {
		return fmt.Errorf("PAYMENT_MINUTES harus antara 5 dan 60 (dapat %d)", c.Reservations.PaymentMinutes)
	}
	if c.Reservations.GraceMinutes < 0 || c.Reservations.GraceMinutes > 10 {
		return fmt.Errorf("PAYMENT_GRACE_MINUTES harus antara 0 dan 10 (dapat %d)", c.Reservations.GraceMinutes)
	}
	if c.OrderExpiryHour < 1 || c.OrderExpiryHour > 24 {
		return fmt.Errorf("ORDER_EXPIRY_HOUR harus antara 1 dan 24 (dapat %d)", c.OrderExpiryHour)
	}
	return nil
}

func (c Config) validateOrdering() error {
	if c.Ordering.PaymentMinutes < 5 || c.Ordering.PaymentMinutes > 180 {
		return fmt.Errorf("ORDER_PAYMENT_MINUTES harus antara 5 dan 180 (dapat %d)", c.Ordering.PaymentMinutes)
	}
	if c.Ordering.CashierTTLMinute < 15 || c.Ordering.CashierTTLMinute > 1440 {
		return fmt.Errorf("ORDER_CASHIER_TTL_MINUTES harus antara 15 dan 1440 (dapat %d)", c.Ordering.CashierTTLMinute)
	}
	// QRIS yang rusak lebih baik menghentikan server daripada tampil di
	// halaman bayar lalu ditolak aplikasi pembayar pelanggan.
	if c.Ordering.QRISPayload != "" {
		if _, err := staticqris.Parse(c.Ordering.QRISPayload); err != nil {
			return fmt.Errorf("ORDER_QRIS_PAYLOAD: %w", err)
		}
	}
	return nil
}

// StaticQRIS mengembalikan QRIS statis kafe yang sudah diperiksa, atau nil
// bila belum dipasang.
func (c Config) StaticQRIS() (*staticqris.Code, error) {
	if c.Ordering.QRISPayload == "" {
		return nil, nil
	}
	st, err := staticqris.Parse(c.Ordering.QRISPayload)
	if err != nil {
		return nil, fmt.Errorf("ORDER_QRIS_PAYLOAD: %w", err)
	}
	return &st, nil
}

func (c Config) validatePayment() error {
	switch c.Payment.Mode {
	case PaymentModeMock:
		return nil
	case PaymentModeSandbox:
	default:
		return fmt.Errorf("PAYMENT_MODE harus mock atau sandbox (dapat %q)", c.Payment.Mode)
	}

	missing := make([]string, 0, 5)
	for _, f := range []struct{ name, value string }{
		{"DOKU_CLIENT_ID", c.Doku.ClientID},
		{"DOKU_SECRET_KEY", c.Doku.SecretKey},
		{"DOKU_MERCHANT_ID", c.Doku.MerchantID},
		{"DOKU_TERMINAL_ID", c.Doku.TerminalID},
		{"DOKU_PRIVATE_KEY", c.Doku.PrivateKey},
	} {
		if strings.TrimSpace(f.value) == "" {
			missing = append(missing, f.name)
		}
	}
	if len(missing) > 0 {
		return fmt.Errorf("PAYMENT_MODE=sandbox butuh %s", strings.Join(missing, ", "))
	}

	// Rilis ini hanya boleh memakai sandbox. Menolak produksi secara eksplisit
	// mencegah transaksi nyata tidak sengaja.
	if c.Doku.BaseURL != SandboxBaseURL {
		return fmt.Errorf("DOKU_BASE_URL harus %s; endpoint lain (termasuk produksi) ditolak pada rilis ini (dapat %q)", SandboxBaseURL, c.Doku.BaseURL)
	}

	if _, err := parseRSAPrivateKey(c.Doku.PrivateKey); err != nil {
		return fmt.Errorf("DOKU_PRIVATE_KEY tidak valid: %w", err)
	}

	if len(c.Doku.PostalCode) != 5 || strings.Trim(c.Doku.PostalCode, "0123456789") != "" {
		return fmt.Errorf("DOKU_POSTAL_CODE wajib 5 digit (dapat %q)", c.Doku.PostalCode)
	}
	if c.Doku.SignatureSep != "newline" && c.Doku.SignatureSep != "concat" {
		return fmt.Errorf("DOKU_SIGNATURE_SEPARATOR harus newline atau concat (dapat %q)", c.Doku.SignatureSep)
	}
	if c.Doku.Timeout < 1*time.Second || c.Doku.Timeout > 30*time.Second {
		return fmt.Errorf("DOKU_TIMEOUT_SECONDS harus antara 1 dan 30 (dapat %d)", c.Doku.Timeout/time.Second)
	}
	return nil
}

func (c Config) validateEmail() error {
	switch c.Email.Provider {
	case EmailDisabled, EmailCapture:
		return nil
	case EmailResend:
		if c.Email.APIKey == "" {
			return errors.New("EMAIL_PROVIDER=resend butuh RESEND_API_KEY")
		}
		if c.Email.From == "" {
			return errors.New("EMAIL_PROVIDER=resend butuh EMAIL_FROM")
		}
		if _, err := mail.ParseAddress(c.Email.From); err != nil {
			return fmt.Errorf("EMAIL_FROM bukan alamat email valid: %w", err)
		}
		if c.Email.StaffTo == "" {
			return errors.New("EMAIL_PROVIDER=resend butuh STAFF_EMAIL untuk alert staf")
		}
		for _, addr := range strings.Split(c.Email.StaffTo, ",") {
			if _, err := mail.ParseAddress(strings.TrimSpace(addr)); err != nil {
				return fmt.Errorf("STAFF_EMAIL bukan alamat email valid: %w", err)
			}
		}
		return nil
	default:
		return fmt.Errorf("EMAIL_PROVIDER harus disabled, capture, atau resend (dapat %q)", c.Email.Provider)
	}
}

func (c Config) validateURLs() []error {
	var errs []error
	check := func(key, value string) *url.URL {
		if value == "" {
			return nil
		}
		u, err := url.Parse(value)
		if err != nil || u.Host == "" || u.User != nil || u.Fragment != "" || (u.Scheme != "http" && u.Scheme != "https") {
			errs = append(errs, fmt.Errorf("%s harus URL http(s) absolut tanpa kredensial atau fragment", key))
			return nil
		}
		if key == "PUBLIC_BASE_URL" && (u.RawQuery != "" || (u.Path != "" && u.Path != "/")) {
			errs = append(errs, errors.New("PUBLIC_BASE_URL harus origin tanpa path atau query"))
			return nil
		}
		return u
	}

	pub := check("PUBLIC_BASE_URL", c.PublicBaseURL)
	check("PAYMENT_RETURN_URL", c.PaymentReturnURL)

	if c.Env == EnvProduction {
		if c.PublicBaseURL == "" {
			errs = append(errs, errors.New("PUBLIC_BASE_URL wajib diisi pada APP_ENV=production"))
		} else if pub != nil && pub.Scheme != "https" {
			errs = append(errs, errors.New("PUBLIC_BASE_URL harus https pada APP_ENV=production"))
		}
	}
	return errs
}

// parseRSAPrivateKey memakai PKCS#8 atau PKCS#1 dan menolak kunci yang terlalu
// pendek untuk RSA-SHA256 DOKU.
func parseRSAPrivateKey(raw string) (*rsa.PrivateKey, error) {
	block, _ := pem.Decode([]byte(raw))
	if block == nil {
		return nil, errors.New("bukan PEM yang valid")
	}
	if key, err := x509.ParsePKCS8PrivateKey(block.Bytes); err == nil {
		rsaKey, ok := key.(*rsa.PrivateKey)
		if !ok {
			return nil, errors.New("kunci bukan RSA")
		}
		return rsaKey, checkRSAKey(rsaKey)
	}
	key, err := x509.ParsePKCS1PrivateKey(block.Bytes)
	if err != nil {
		return nil, errors.New("tidak bisa dibaca sebagai PKCS#8 atau PKCS#1")
	}
	return key, checkRSAKey(key)
}

func checkRSAKey(key *rsa.PrivateKey) error {
	if key.N.BitLen() < 2048 {
		return fmt.Errorf("kunci RSA minimal 2048 bit (dapat %d)", key.N.BitLen())
	}
	return nil
}

// ParseRSAPrivateKey mem-parsing ulang kunci yang sudah divalidasi Load.
// Dipakai wiring adapter DOKU; nilai mentahnya boleh disimpan di Config.
func ParseRSAPrivateKey(raw string) (*rsa.PrivateKey, error) { return parseRSAPrivateKey(raw) }
