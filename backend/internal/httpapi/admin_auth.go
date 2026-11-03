package httpapi

import (
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/tentang-kopi/backend/internal/admin"
	"github.com/tentang-kopi/backend/internal/apierr"
)

const (
	adminCookieName = "tk_admin"
	adminCSRFHeader = "X-CSRF-Token"
)

type adminLoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type adminSessionResponse struct {
	AdminID   string `json:"adminId"`
	Email     string `json:"email"`
	ExpiresAt string `json:"expiresAt"`
	CSRFToken string `json:"csrfToken"`
}

// AdminLogin melayani POST /v1/admin/login.
func (h *Handler) AdminLogin(w http.ResponseWriter, r *http.Request) {
	if h.Admin == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "dashboard staf belum tersedia")
		return
	}
	var req adminLoginRequest
	if !decodeBody(w, r, &req) {
		return
	}
	if req.Email == "" || req.Password == "" {
		writeError(w, r, http.StatusBadRequest, apierr.CodeInvalidBody, "email dan kata sandi wajib")
		return
	}

	limitKey := clientKey(r) + "|" + strings.ToLower(req.Email)
	sess, token, csrf, err := h.Admin.Login(r.Context(), req.Email, req.Password, limitKey)
	switch {
	case errors.Is(err, admin.ErrRateLimited):
		writeError(w, r, http.StatusTooManyRequests, apierr.CodeRateLimited, "terlalu banyak percobaan login")
		return
	case errors.Is(err, admin.ErrInvalidCredentials), errors.Is(err, admin.ErrInactive):
		writeError(w, r, http.StatusUnauthorized, apierr.CodeUnauthorized, "email atau kata sandi salah")
		return
	case err != nil:
		h.log().Error("login staf", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "login belum bisa diproses")
		return
	}

	h.setAdminCookie(w, token, sess.AbsoluteExpiresAt)
	writeJSON(w, http.StatusOK, adminSessionResponse{
		AdminID: sess.AdminID, Email: sess.Email,
		ExpiresAt: sess.AbsoluteExpiresAt.UTC().Format(time.RFC3339),
		CSRFToken: csrf,
	})
}

// AdminLogout melayani POST /v1/admin/logout.
func (h *Handler) AdminLogout(w http.ResponseWriter, r *http.Request) {
	sess, apiErr := h.requireAdmin(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	if !h.adminCSRFOK(w, r, sess) {
		return
	}
	if err := h.Admin.Logout(r.Context(), sess.ID); err != nil {
		h.log().Error("logout staf", "error", err)
	}
	http.SetCookie(w, &http.Cookie{
		Name: adminCookieName, Value: "", Path: "/", HttpOnly: true,
		Secure: h.SecureCookies, SameSite: http.SameSiteLaxMode, MaxAge: -1,
	})
	w.WriteHeader(http.StatusNoContent)
}

// AdminSessionInfo melayani GET /v1/admin/session dan merotasi token CSRF.
func (h *Handler) AdminSessionInfo(w http.ResponseWriter, r *http.Request) {
	if h.Admin == nil {
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "dashboard staf belum tersedia")
		return
	}
	sess, apiErr := h.requireAdmin(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return
	}
	csrf, err := h.Admin.RotateCSRF(r.Context(), sess.ID)
	if err != nil {
		writeError(w, r, http.StatusUnauthorized, apierr.CodeUnauthorized, "sesi tidak valid")
		return
	}
	writeJSON(w, http.StatusOK, adminSessionResponse{
		AdminID: sess.AdminID, Email: sess.Email,
		ExpiresAt: sess.AbsoluteExpiresAt.UTC().Format(time.RFC3339),
		CSRFToken: csrf,
	})
}

// requireAdmin membaca cookie sesi staf.
func (h *Handler) requireAdmin(r *http.Request) (admin.Session, *apierr.Error) {
	if h.Admin == nil {
		return admin.Session{}, apierr.Unavailable("dashboard staf belum tersedia")
	}
	cookie, err := r.Cookie(adminCookieName)
	if err != nil {
		return admin.Session{}, apierr.Unauthorized("sesi staf tidak ditemukan")
	}
	sess, err := h.Admin.Find(r.Context(), cookie.Value)
	if errors.Is(err, admin.ErrNoSession) || errors.Is(err, admin.ErrSessionExpired) {
		return admin.Session{}, apierr.Unauthorized("sesi staf tidak valid atau kedaluwarsa")
	}
	if err != nil {
		h.log().Error("baca sesi staf", "error", err)
		return admin.Session{}, apierr.Unavailable("sesi staf tidak dapat dibaca")
	}
	return sess, nil
}

// requireAdminMutation memeriksa sesi, same-origin, dan CSRF untuk mutasi.
func (h *Handler) requireAdminMutation(w http.ResponseWriter, r *http.Request) (admin.Session, bool) {
	sess, apiErr := h.requireAdmin(r)
	if apiErr != nil {
		writeAPIError(w, r, apiErr)
		return admin.Session{}, false
	}
	if !h.sameOrigin(r) {
		writeError(w, r, http.StatusForbidden, "origin_invalid", "permintaan harus dari origin yang sama")
		return admin.Session{}, false
	}
	if !h.adminCSRFOK(w, r, sess) {
		return admin.Session{}, false
	}
	return sess, true
}

func (h *Handler) adminCSRFOK(w http.ResponseWriter, r *http.Request, sess admin.Session) bool {
	if !admin.VerifyCSRF(sess.CSRFHash, r.Header.Get(adminCSRFHeader)) {
		writeError(w, r, http.StatusForbidden, apierr.CodeCSRFFailed, "token CSRF tidak cocok")
		return false
	}
	return true
}

func (h *Handler) setAdminCookie(w http.ResponseWriter, token string, expires time.Time) {
	http.SetCookie(w, &http.Cookie{
		Name: adminCookieName, Value: token, Path: "/",
		HttpOnly: true, Secure: h.SecureCookies, SameSite: http.SameSiteLaxMode,
		Expires: expires, MaxAge: int(time.Until(expires).Seconds()),
	})
}

// sameOrigin menolak permintaan lintas situs untuk mutasi.
//
// Origin sah bila host-nya sama dengan request, atau terdaftar di
// ALLOWED_ORIGINS. Daftar itu diperlukan karena reverse proxy (rewrite Next
// saat development) mengubah Host yang dilihat API. Klien non-browser tanpa
// header Origin tetap harus lolos CSRF.
func (h *Handler) sameOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" {
		return false
	}
	if strings.EqualFold(u.Host, r.Host) {
		return true
	}
	for _, allowed := range h.AllowedOrigins {
		if a, err := url.Parse(allowed); err == nil && strings.EqualFold(a.Host, u.Host) {
			return true
		}
	}
	return false
}

// clientKey adalah alamat klien untuk rate limit. Header proxy tidak dipercaya
// kecuali nanti dikonfigurasi.
func clientKey(r *http.Request) string {
	host := r.RemoteAddr
	if i := strings.LastIndex(host, ":"); i > 0 {
		host = host[:i]
	}
	return host
}
