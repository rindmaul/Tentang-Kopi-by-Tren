package admin

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/session"
)

// Error autentikasi staf.
var (
	ErrInvalidCredentials = errors.New("email atau kata sandi salah")
	ErrInactive           = errors.New("akun staf tidak aktif")
	ErrRateLimited        = errors.New("terlalu banyak percobaan login")
	ErrNoSession          = errors.New("sesi staf tidak ditemukan")
	ErrSessionExpired     = errors.New("sesi staf sudah kedaluwarsa")
)

// Session adalah sesi staf aktif.
type Session struct {
	ID                string
	AdminID           string
	Email             string
	CSRFHash          []byte
	IdleExpiresAt     time.Time
	AbsoluteExpiresAt time.Time
}

// Service mengelola login, sesi, dan CSRF staf.
type Service struct {
	Pool        *pgxpool.Pool
	Clock       func() time.Time
	IdleTTL     time.Duration
	AbsoluteTTL time.Duration
	Limiter     *Limiter
}

// New membuat service dengan batas sesi sesuai plan: 30 menit idle, 8 jam
// absolut.
func New(pool *pgxpool.Pool) *Service {
	return &Service{
		Pool:        pool,
		Clock:       time.Now,
		IdleTTL:     30 * time.Minute,
		AbsoluteTTL: 8 * time.Hour,
		Limiter:     NewLimiter(),
	}
}

func (s *Service) now() time.Time {
	if s.Clock != nil {
		return s.Clock()
	}
	return time.Now()
}

// Login memverifikasi kredensial dan membuat sesi baru.
func (s *Service) Login(ctx context.Context, email, password, limitKey string) (Session, string, string, error) {
	if s.Limiter != nil && !s.Limiter.Allowed(limitKey) {
		return Session{}, "", "", ErrRateLimited
	}

	var (
		adminID string
		hash    string
		active  bool
	)
	err := s.Pool.QueryRow(ctx,
		"SELECT id::text, password_hash, active FROM admin_users WHERE lower(email) = lower($1)",
		email).Scan(&adminID, &hash, &active)
	if errors.Is(err, pgx.ErrNoRows) {
		// Tetap verifikasi hash dummy agar waktu respons setara.
		_ = VerifyPassword(dummyHash, password)
		s.fail(limitKey)
		return Session{}, "", "", ErrInvalidCredentials
	}
	if err != nil {
		return Session{}, "", "", fmt.Errorf("baca admin: %w", err)
	}
	if !active {
		s.fail(limitKey)
		return Session{}, "", "", ErrInactive
	}
	if !VerifyPassword(hash, password) {
		s.fail(limitKey)
		return Session{}, "", "", ErrInvalidCredentials
	}
	if s.Limiter != nil {
		s.Limiter.Reset(limitKey)
	}

	token, err := session.RandomToken()
	if err != nil {
		return Session{}, "", "", err
	}
	csrf, err := session.RandomToken()
	if err != nil {
		return Session{}, "", "", err
	}
	now := s.now()
	absolute := now.Add(s.AbsoluteTTL)
	idle := now.Add(s.IdleTTL)

	var id string
	err = s.Pool.QueryRow(ctx, `
		INSERT INTO admin_sessions (admin_id, token_hash, csrf_hash, idle_expires_at, absolute_expires_at)
		VALUES ($1::uuid, $2, $3, $4, $5)
		RETURNING id::text`,
		adminID, hashToken(token), hashToken(csrf), idle, absolute).Scan(&id)
	if err != nil {
		return Session{}, "", "", fmt.Errorf("buat sesi admin: %w", err)
	}
	return Session{
		ID: id, AdminID: adminID, Email: email,
		CSRFHash: hashToken(csrf), IdleExpiresAt: idle, AbsoluteExpiresAt: absolute,
	}, token, csrf, nil
}

func (s *Service) fail(key string) {
	if s.Limiter != nil {
		s.Limiter.Fail(key)
	}
}

// Find mengembalikan sesi yang masih valid dan memperpanjang idle expiry.
func (s *Service) Find(ctx context.Context, token string) (Session, error) {
	if token == "" {
		return Session{}, ErrNoSession
	}
	var sess Session
	err := s.Pool.QueryRow(ctx, `
		SELECT s.id::text, s.admin_id::text, u.email, s.csrf_hash,
		       s.idle_expires_at, s.absolute_expires_at
		FROM admin_sessions s
		JOIN admin_users u ON u.id = s.admin_id
		WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND u.active`,
		hashToken(token)).
		Scan(&sess.ID, &sess.AdminID, &sess.Email, &sess.CSRFHash,
			&sess.IdleExpiresAt, &sess.AbsoluteExpiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Session{}, ErrNoSession
	}
	if err != nil {
		return Session{}, fmt.Errorf("baca sesi admin: %w", err)
	}
	now := s.now()
	if !now.Before(sess.AbsoluteExpiresAt) || !now.Before(sess.IdleExpiresAt) {
		return Session{}, ErrSessionExpired
	}

	idle := now.Add(s.IdleTTL)
	if idle.After(sess.AbsoluteExpiresAt) {
		idle = sess.AbsoluteExpiresAt
	}
	if _, err := s.Pool.Exec(ctx, `
		UPDATE admin_sessions SET last_seen_at = now(), idle_expires_at = $2
		WHERE id = $1::uuid`, sess.ID, idle); err != nil {
		return Session{}, fmt.Errorf("perbarui sesi admin: %w", err)
	}
	sess.IdleExpiresAt = idle
	return sess, nil
}

// RotateCSRF menerbitkan token CSRF baru untuk sesi yang sudah ada.
func (s *Service) RotateCSRF(ctx context.Context, sessionID string) (string, error) {
	csrf, err := session.RandomToken()
	if err != nil {
		return "", err
	}
	tag, err := s.Pool.Exec(ctx,
		"UPDATE admin_sessions SET csrf_hash = $2 WHERE id = $1::uuid AND revoked_at IS NULL",
		sessionID, hashToken(csrf))
	if err != nil {
		return "", fmt.Errorf("perbarui CSRF admin: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return "", ErrNoSession
	}
	return csrf, nil
}

// Logout mencabut sesi.
func (s *Service) Logout(ctx context.Context, sessionID string) error {
	_, err := s.Pool.Exec(ctx,
		"UPDATE admin_sessions SET revoked_at = now() WHERE id = $1::uuid AND revoked_at IS NULL",
		sessionID)
	if err != nil {
		return fmt.Errorf("logout admin: %w", err)
	}
	return nil
}

// VerifyCSRF mencocokkan token header dengan hash sesi secara constant time.
func VerifyCSRF(storedHash []byte, token string) bool {
	if token == "" || len(storedHash) == 0 {
		return false
	}
	got := hashToken(token)
	if len(got) != len(storedHash) {
		return false
	}
	var diff byte
	for i := range got {
		diff |= got[i] ^ storedHash[i]
	}
	return diff == 0
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// NewToken adalah pembungkus untuk CLI (base64url 32 byte).
func NewToken() (string, error) {
	return session.RandomToken()
}

var _ = base64.RawURLEncoding
