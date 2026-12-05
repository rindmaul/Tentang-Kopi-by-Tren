// Package session menyimpan sesi tamu opaque di PostgreSQL.
//
// Yang disimpan hanya hash SHA-256 dari token; token asli hanya ada di cookie
// browser. Kebocoran database tidak memberi penyerang token yang bisa dipakai.
package session

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// TTL adalah umur sesi tamu.
const TTL = 7 * 24 * time.Hour

// ErrNotFound berarti cookie tidak cocok dengan sesi aktif mana pun.
var ErrNotFound = errors.New("sesi tidak ditemukan")

// Guest adalah sesi yang sedang aktif.
type Guest struct {
	ID        string
	CSRFHash  []byte
	ExpiresAt time.Time
}

// Store membaca dan menulis guest_sessions.
type Store struct{ pool *pgxpool.Pool }

// NewStore membungkus pool.
func NewStore(pool *pgxpool.Pool) *Store { return &Store{pool: pool} }

// Create menyimpan sesi baru dan mengembalikan token serta token CSRF asli.
func (s *Store) Create(ctx context.Context) (Guest, string, string, error) {
	token, err := RandomToken()
	if err != nil {
		return Guest{}, "", "", err
	}
	csrf, err := RandomToken()
	if err != nil {
		return Guest{}, "", "", err
	}
	var g Guest
	err = s.pool.QueryRow(ctx, `
		INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at)
		VALUES ($1, $2, now() + $3::interval)
		RETURNING id::text, expires_at`,
		Hash(token), Hash(csrf), interval(TTL)).Scan(&g.ID, &g.ExpiresAt)
	if err != nil {
		return Guest{}, "", "", fmt.Errorf("buat sesi tamu: %w", err)
	}
	return g, token, csrf, nil
}

// Find mencari sesi aktif berdasarkan token cookie.
func (s *Store) Find(ctx context.Context, token string) (Guest, error) {
	var g Guest
	err := s.pool.QueryRow(ctx, `
		SELECT id::text, csrf_hash, expires_at FROM guest_sessions
		WHERE token_hash = $1 AND expires_at > now()`, Hash(token)).
		Scan(&g.ID, &g.CSRFHash, &g.ExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Guest{}, ErrNotFound
	}
	if err != nil {
		return Guest{}, fmt.Errorf("baca sesi tamu: %w", err)
	}
	return g, nil
}

// RotateCSRF mengganti token CSRF sesi dan memperbarui last_seen_at.
//
// Token CSRF tidak disimpan mentah, jadi setiap kali sesi dipakai ulang kita
// menerbitkan token baru dan menyimpan hash-nya.
func (s *Store) RotateCSRF(ctx context.Context, id string) (string, time.Time, error) {
	csrf, err := RandomToken()
	if err != nil {
		return "", time.Time{}, err
	}
	var expires time.Time
	err = s.pool.QueryRow(ctx, `
		UPDATE guest_sessions
		SET csrf_hash = $2, last_seen_at = now()
		WHERE id = $1::uuid AND expires_at > now()
		RETURNING expires_at`, id, Hash(csrf)).Scan(&expires)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", time.Time{}, ErrNotFound
	}
	if err != nil {
		return "", time.Time{}, fmt.Errorf("perbarui CSRF: %w", err)
	}
	return csrf, expires, nil
}

// VerifyCSRF membandingkan token dari header dengan hash yang tersimpan.
func VerifyCSRF(storedHash []byte, token string) bool {
	if token == "" || len(storedHash) == 0 {
		return false
	}
	got := Hash(token)
	if len(got) != len(storedHash) {
		return false
	}
	var diff byte
	for i := range got {
		diff |= got[i] ^ storedHash[i]
	}
	return diff == 0
}

// Hash mengembalikan SHA-256 dari token.
func Hash(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// RandomToken membuat 32 byte acak dalam base64url tanpa padding.
func RandomToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("token acak: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func interval(d time.Duration) string {
	return fmt.Sprintf("%d seconds", int(d.Seconds()))
}
