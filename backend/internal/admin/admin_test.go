package admin_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

func newPool(t *testing.T) *pgxpool.Pool { return testsupport.New(t) }

func createAdmin(t *testing.T, pool *pgxpool.Pool, email, password string) {
	t.Helper()
	hash, err := admin.HashPassword(password)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	if _, err := pool.Exec(context.Background(),
		"INSERT INTO admin_users (email, password_hash) VALUES (lower($1), $2)", email, hash); err != nil {
		t.Fatalf("buat admin: %v", err)
	}
}

func TestHashPassword(t *testing.T) {
	hash, err := admin.HashPassword("rahasia-staf-123")
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	if !admin.VerifyPassword(hash, "rahasia-staf-123") {
		t.Fatal("kata sandi benar harus cocok")
	}
	if admin.VerifyPassword(hash, "salah") {
		t.Fatal("kata sandi salah tidak boleh cocok")
	}
	if admin.VerifyPassword("bukan-hash", "apa pun") {
		t.Fatal("hash rusak harus ditolak")
	}
	if _, err := admin.HashPassword("pendek"); !errors.Is(err, admin.ErrWeakPassword) {
		t.Fatalf("sandi pendek harus ditolak, dapat %v", err)
	}
}

func TestLimiterMemblokirSetelahBatas(t *testing.T) {
	limiter := admin.NewLimiter()
	now := time.Now()
	limiter.Now = func() time.Time { return now }
	for i := 0; i < 5; i++ {
		if !limiter.Allowed("ip|email") {
			t.Fatalf("percobaan %d harus diizinkan", i+1)
		}
		limiter.Fail("ip|email")
	}
	if limiter.Allowed("ip|email") {
		t.Fatal("percobaan keenam harus diblokir")
	}
	now = now.Add(6 * time.Minute)
	if !limiter.Allowed("ip|email") {
		t.Fatal("setelah jendela lewat harus diizinkan lagi")
	}
}

func TestLoginDanSesi(t *testing.T) {
	pool := newPool(t)
	createAdmin(t, pool, "staf@uji.id", "rahasia-staf-123")
	svc := admin.New(pool)

	sess, token, csrf, err := svc.Login(context.Background(), "staf@uji.id", "rahasia-staf-123", "ip")
	if err != nil {
		t.Fatalf("login: %v", err)
	}
	if sess.Email != "staf@uji.id" || token == "" || csrf == "" {
		t.Fatalf("sesi tidak lengkap: %+v", sess)
	}
	found, err := svc.Find(context.Background(), token)
	if err != nil {
		t.Fatalf("find: %v", err)
	}
	if found.ID != sess.ID {
		t.Fatalf("sesi berbeda: %s vs %s", found.ID, sess.ID)
	}
	if !admin.VerifyCSRF(found.CSRFHash, csrf) {
		t.Fatal("CSRF harus cocok")
	}

	if _, _, _, err := svc.Login(context.Background(), "staf@uji.id", "salah-sekali", "ip"); !errors.Is(err, admin.ErrInvalidCredentials) {
		t.Fatalf("sandi salah: %v", err)
	}
	if _, _, _, err := svc.Login(context.Background(), "tidak-ada@uji.id", "rahasia-staf-123", "ip2"); !errors.Is(err, admin.ErrInvalidCredentials) {
		t.Fatalf("email tidak dikenal: %v", err)
	}
}

func TestSesiKedaluwarsaIdleDanAbsolut(t *testing.T) {
	pool := newPool(t)
	createAdmin(t, pool, "staf@uji.id", "rahasia-staf-123")
	svc := admin.New(pool)
	now := time.Date(2026, 11, 3, 9, 0, 0, 0, time.UTC)
	svc.Clock = func() time.Time { return now }
	svc.Limiter = nil

	_, token, _, err := svc.Login(context.Background(), "staf@uji.id", "rahasia-staf-123", "ip")
	if err != nil {
		t.Fatalf("login: %v", err)
	}

	now = now.Add(31 * time.Minute)
	if _, err := svc.Find(context.Background(), token); !errors.Is(err, admin.ErrSessionExpired) {
		t.Fatalf("idle 31 menit harus kedaluwarsa, dapat %v", err)
	}

	_, token2, _, err := svc.Login(context.Background(), "staf@uji.id", "rahasia-staf-123", "ip")
	if err != nil {
		t.Fatalf("login kedua: %v", err)
	}
	now = now.Add(9 * time.Hour)
	if _, err := svc.Find(context.Background(), token2); !errors.Is(err, admin.ErrSessionExpired) {
		t.Fatalf("batas absolut harus berlaku, dapat %v", err)
	}
}

func TestLogoutDanRotasiCSRF(t *testing.T) {
	pool := newPool(t)
	createAdmin(t, pool, "staf@uji.id", "rahasia-staf-123")
	svc := admin.New(pool)

	sess, token, csrf, err := svc.Login(context.Background(), "staf@uji.id", "rahasia-staf-123", "ip")
	if err != nil {
		t.Fatalf("login: %v", err)
	}
	newCSRF, err := svc.RotateCSRF(context.Background(), sess.ID)
	if err != nil {
		t.Fatalf("rotasi: %v", err)
	}
	if newCSRF == csrf {
		t.Fatal("token CSRF harus berubah")
	}
	updated, err := svc.Find(context.Background(), token)
	if err != nil {
		t.Fatalf("find: %v", err)
	}
	if admin.VerifyCSRF(updated.CSRFHash, csrf) || !admin.VerifyCSRF(updated.CSRFHash, newCSRF) {
		t.Fatal("hash CSRF harus mengikuti token baru")
	}

	if err := svc.Logout(context.Background(), sess.ID); err != nil {
		t.Fatalf("logout: %v", err)
	}
	if _, err := svc.Find(context.Background(), token); !errors.Is(err, admin.ErrNoSession) {
		t.Fatalf("sesi tercabut harus ditolak, dapat %v", err)
	}
}
