#!/bin/sh
# Verifikasi domain publik lewat Cloudflare.
#
#   BASE_URL=https://kopi.domain.id sh deploy/check-cloudflare.sh
#
# Bila BASE_URL tidak diberikan, script membaca PUBLIC_BASE_URL dari deploy/.env.
# Fokus: DNS, TLS, header keamanan, cookie Secure, cache HTML, dan rute kritis.
set -u

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

BASE=${BASE_URL:-}
if [ -z "$BASE" ] && [ -f .env ]; then
	set -a
	# shellcheck disable=SC1091
	. ./.env
	set +a
	BASE=${PUBLIC_BASE_URL:-}
fi
BASE=${BASE%/}
if [ -z "$BASE" ]; then
	printf 'BASE_URL atau PUBLIC_BASE_URL wajib diisi\n' >&2
	exit 2
fi
HOST=$(printf '%s' "$BASE" | sed -e 's#^[A-Za-z][A-Za-z0-9+.-]*://##' -e 's#/.*$##')

OK=0
FAILED=0
WARNED=0
pass() { printf 'OK     %s\n' "$*"; OK=$((OK + 1)); }
fail() { printf 'GAGAL  %s\n' "$*" >&2; FAILED=$((FAILED + 1)); }
warn() { printf 'WARN   %s\n' "$*" >&2; WARNED=$((WARNED + 1)); }

status() { curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$@" 2>/dev/null || printf '000'; }
expect_status() {
	label=$1
	expected=$2
	shift 2
	got=$(status "$@")
	if [ "$got" = "$expected" ]; then
		pass "$label ($got)"
	else
		fail "$label (dapat $got, harap $expected)"
	fi
}

printf '== Verifikasi %s ==\n' "$BASE"

# --- DNS --------------------------------------------------------------------
if command -v dig >/dev/null 2>&1; then
	DNS=$(dig +short "$HOST" 2>/dev/null | tr '\n' ' ')
	CNAME=$(dig +short CNAME "$HOST" 2>/dev/null | head -n 1)
	if [ -n "$CNAME" ]; then
		printf 'DNS  CNAME %s\n' "$CNAME"
	elif [ -n "$DNS" ]; then
		printf 'DNS  A/AAAA %s\n' "$DNS"
	else
		fail "DNS $HOST tidak mengembalikan A/CNAME"
	fi
else
	warn "dig tidak tersedia; cek DNS dilewati"
fi

# --- TLS --------------------------------------------------------------------
if command -v openssl >/dev/null 2>&1; then
	ISSUER=$(printf '' | openssl s_client -connect "$HOST:443" -servername "$HOST" 2>/dev/null \
		| openssl x509 -noout -issuer 2>/dev/null || true)
	if [ -n "$ISSUER" ]; then
		printf 'TLS  %s\n' "$ISSUER"
		case "$ISSUER" in
			*Cloudflare*|*Google*|*Let\'s\ Encrypt*|*DigiCert*|*Sectigo*|*ZeroSSL*) pass "sertifikat edge valid" ;;
			*) warn "penerbit sertifikat tidak dikenal: $ISSUER" ;;
		esac
	else
		fail "TLS handshake ke $HOST:443 gagal"
	fi
fi

# --- Rute kritis ------------------------------------------------------------
expect_status "healthz" 200 "$BASE/healthz"
expect_status "metrics tidak publik" 404 "$BASE/metrics"
expect_status "admin API tanpa sesi" 401 "$BASE/v1/admin/reservations"
expect_status "halaman login staf" 200 "$BASE/admin/login"

if curl -sS --max-time 20 "$BASE/v1/menu" 2>/dev/null | grep -q '"categories"'; then
	pass "menu JSON"
else
	fail "menu JSON tidak valid"
fi
if curl -sS --max-time 20 "$BASE/v1/site" 2>/dev/null | grep -q '"name"'; then
	pass "site JSON"
else
	fail "site JSON tidak valid"
fi
if curl -sS --max-time 20 "$BASE/admin/login" 2>/dev/null | grep -q 'Login staf'; then
	pass "konten login staf"
else
	fail "konten login staf tidak ditemukan"
fi

# --- Header keamanan --------------------------------------------------------
HDRS=$(curl -sSI --max-time 20 "$BASE/" 2>/dev/null || true)
check_header() {
	name=$1
	pattern=$2
	if printf '%s' "$HDRS" | grep -iq "^$name:.*$pattern"; then
		pass "header $name"
	else
		fail "header $name tidak sesuai"
	fi
}
check_header "strict-transport-security" "max-age="
check_header "x-content-type-options" "nosniff"
check_header "x-frame-options" "DENY"
check_header "referrer-policy" "strict-origin-when-cross-origin"

if printf '%s' "$HDRS" | grep -iq '^server:.*cloudflare'; then
	pass "respons melewati Cloudflare"
else
	warn "header Server tidak menyebut Cloudflare; pastikan DNS diproksikan"
fi
if printf '%s' "$HDRS" | grep -iq '^cf-ray:'; then
	pass "ada cf-ray"
else
	warn "tidak ada cf-ray; request mungkin tidak lewat Cloudflare"
fi

# --- Cache HTML -------------------------------------------------------------
CACHE_HTML=$(printf '%s' "$HDRS" | grep -i '^cf-cache-status:' | head -n 1 | tr -d '\r' | awk '{print $2}')
case "${CACHE_HTML:-}" in
	HIT) fail "HTML beranda di-cache Cloudflare (bisa menampilkan konten basi)" ;;
	""|DYNAMIC|BYPASS|MISS|EXPIRED|REVALIDATED) pass "HTML tidak di-cache (${CACHE_HTML:-tanpa header})" ;;
	*) warn "cf-cache-status beranda: $CACHE_HTML" ;;
esac
CACHE_MENU=$(curl -sSI --max-time 20 "$BASE/v1/menu" 2>/dev/null | grep -i '^cf-cache-status:' | head -n 1 | tr -d '\r' | awk '{print $2}')
case "${CACHE_MENU:-}" in
	HIT) fail "/v1/menu di-cache Cloudflare; tambahkan cache rule bypass untuk /v1/*" ;;
	*) pass "/v1/menu tidak di-cache (${CACHE_MENU:-tanpa header})" ;;
esac

# --- Redirect HTTP -> HTTPS -------------------------------------------------
PLAIN=$(printf '%s' "$BASE" | sed 's#^https://#http://#')
CODE=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$PLAIN/" 2>/dev/null || printf '000')
case "$CODE" in
	301|302|307|308) pass "HTTP dialihkan ke HTTPS ($CODE)" ;;
	200) fail "HTTP tidak dialihkan ke HTTPS; aktifkan Always Use HTTPS di Cloudflare" ;;
	*) warn "HTTP mengembalikan $CODE" ;;
esac

# --- Cookie sesi tamu -------------------------------------------------------
COOKIE_HEADER=$(curl -sS -D - -o /dev/null -X POST --max-time 20 "$BASE/v1/guest-session" 2>/dev/null \
	| grep -i '^set-cookie:' | head -n 1 | tr -d '\r')
if [ -z "$COOKIE_HEADER" ]; then
	fail "POST /v1/guest-session tidak mengirim cookie sesi"
else
	case "$COOKIE_HEADER" in
		*HttpOnly*|*httponly*) pass "cookie HttpOnly" ;;
		*) fail "cookie sesi bukan HttpOnly" ;;
	esac
	case "$COOKIE_HEADER" in
		*Secure*|*secure*) pass "cookie Secure" ;;
		*) fail "cookie tidak Secure (APP_ENV bukan production?)" ;;
	esac
	case "$COOKIE_HEADER" in
		*SameSite=Lax*|*samesite=lax*) pass "cookie SameSite=Lax" ;;
		*) warn "SameSite cookie tidak Lax" ;;
	esac
fi

# --- HTTP/2 -----------------------------------------------------------------
if curl -sSI --http2 --max-time 20 "$BASE/" >/dev/null 2>&1; then
	pass "HTTP/2 aktif"
else
	warn "HTTP/2 tidak terdeteksi"
fi

# --- Ringkasan --------------------------------------------------------------
printf '\n== Ringkasan: %d lulus, %d gagal, %d peringatan ==\n' "$OK" "$FAILED" "$WARNED"
if [ "$FAILED" -gt 0 ]; then
	exit 1
fi
