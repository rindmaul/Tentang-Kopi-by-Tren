#!/bin/sh
# Preflight konfigurasi deploy Tentang Kopi.
#
#   sh deploy/preflight.sh [--mode tunnel|public]
#
# Memeriksa deploy/.env, rahasia backup, Docker, dan DNS sebelum deploy.
# Tidak mengubah apa pun (kecuali chmod 600 pada .env bila memungkinkan).
set -u

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

MODE=tunnel
while [ $# -gt 0 ]; do
	case "$1" in
		--mode) MODE=${2:-}; shift 2 ;;
		--mode=*) MODE=${1#*=}; shift ;;
		-h|--help)
			printf 'penggunaan: sh deploy/preflight.sh [--mode tunnel|public]\n'
			exit 0
			;;
		*)
			printf 'argumen tidak dikenal: %s\n' "$1" >&2
			exit 2
			;;
	esac
done
case "$MODE" in
	tunnel|public) ;;
	*)
		printf 'mode harus tunnel atau public (dapat %s)\n' "$MODE" >&2
		exit 2
		;;
esac

ERRORS=0
WARNINGS=0
fail() { printf 'GAGAL      %s\n' "$*" >&2; ERRORS=$((ERRORS + 1)); }
warn() { printf 'PERINGATAN %s\n' "$*" >&2; WARNINGS=$((WARNINGS + 1)); }
pass() { printf 'OK         %s\n' "$*"; }

printf '== Preflight deploy (mode %s) ==\n' "$MODE"

# --- Kesiapan host ----------------------------------------------------------
ARCH=$(uname -m 2>/dev/null || printf 'unknown')
case "$ARCH" in
	x86_64|aarch64|arm64) ;;
	*) warn "arsitektur $ARCH belum diuji (target x86_64/aarch64)" ;;
esac
if [ -r /proc/meminfo ]; then
	MEM_MB=$(awk '/^MemTotal:/ { printf "%d", $2 / 1024 }' /proc/meminfo 2>/dev/null || printf '0')
	MEM_MB=${MEM_MB:-0}
	if [ "$MEM_MB" -gt 0 ] && [ "$MEM_MB" -lt 3500 ]; then
		warn "RAM terdeteksi ${MEM_MB} MB; build Next butuh ~2 GB, sebaiknya >=4 GB"
	else
		pass "host $ARCH, RAM ${MEM_MB} MB"
	fi
fi
if command -v df >/dev/null 2>&1; then
	DISK_MB=$(df -Pm . 2>/dev/null | awk 'NR == 2 { printf "%d", $4 }')
	DISK_MB=${DISK_MB:-0}
	if [ "$DISK_MB" -gt 0 ] && [ "$DISK_MB" -lt 15000 ]; then
		warn "disk bebas ${DISK_MB} MB; sisakan >=15 GB untuk image, DB, dan backup lokal"
	else
		pass "disk bebas ${DISK_MB} MB"
	fi
fi
if ! command -v curl >/dev/null 2>&1; then
	fail "curl tidak ada di PATH (dibutuhkan smoke test)"
fi

if [ ! -f .env ]; then
	fail "deploy/.env belum ada; jalankan: cp deploy/.env.example deploy/.env"
	exit 1
fi
if grep -q "$(printf '\r')" .env 2>/dev/null; then
	fail "deploy/.env memakai CRLF; jalankan: sed -i 's/\r$//' deploy/.env"
fi
chmod 600 .env 2>/dev/null || true

set -a
# shellcheck disable=SC1091
. ./.env
set +a

DOMAIN=${DOMAIN:-}
ACME_EMAIL=${ACME_EMAIL:-}
IMAGE_TAG=${IMAGE_TAG:-}
CF_TUNNEL_TOKEN=${CF_TUNNEL_TOKEN:-}
CF_TUNNEL_ID=${CF_TUNNEL_ID:-}
POSTGRES_DB=${POSTGRES_DB:-}
POSTGRES_USER=${POSTGRES_USER:-}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD:-}
DATABASE_URL=${DATABASE_URL:-}
APP_ENV=${APP_ENV:-}
PUBLIC_BASE_URL=${PUBLIC_BASE_URL:-}
PAYMENT_RETURN_URL=${PAYMENT_RETURN_URL:-}
ALLOWED_ORIGINS=${ALLOWED_ORIGINS:-}
PAYMENT_MODE=${PAYMENT_MODE:-}
DOKU_CLIENT_ID=${DOKU_CLIENT_ID:-}
DOKU_SECRET_KEY=${DOKU_SECRET_KEY:-}
DOKU_MERCHANT_ID=${DOKU_MERCHANT_ID:-}
DOKU_TERMINAL_ID=${DOKU_TERMINAL_ID:-}
DOKU_PRIVATE_KEY=${DOKU_PRIVATE_KEY:-}
DOKU_BASE_URL=${DOKU_BASE_URL:-}
DOKU_POSTAL_CODE=${DOKU_POSTAL_CODE:-}
EMAIL_PROVIDER=${EMAIL_PROVIDER:-}
EMAIL_FROM=${EMAIL_FROM:-}
STAFF_EMAIL=${STAFF_EMAIL:-}
RESEND_API_KEY=${RESEND_API_KEY:-}
RCLONE_REMOTE=${RCLONE_REMOTE:-}
TABLE_ORDERING_ENABLED=${TABLE_ORDERING_ENABLED:-}
ORDER_QRIS_PAYLOAD=${ORDER_QRIS_PAYLOAD:-}
ORDER_PAYMENT_MINUTES=${ORDER_PAYMENT_MINUTES:-}
ORDER_CASHIER_TTL_MINUTES=${ORDER_CASHIER_TTL_MINUTES:-}

# --- Identitas publik -------------------------------------------------------
DOMAIN_OK=1
case "$DOMAIN" in
	"")
		fail "DOMAIN wajib diisi"
		DOMAIN_OK=0
		;;
	*example.*|*ganti*|*domain-anda*|*domainmu*)
		fail "DOMAIN masih placeholder: $DOMAIN"
		DOMAIN_OK=0
		;;
esac
if [ "$DOMAIN_OK" -eq 1 ]; then
	if printf '%s' "$DOMAIN" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'; then
		pass "DOMAIN $DOMAIN"
	else
		fail "DOMAIN bukan hostname valid, huruf kecil tanpa http:// atau path: $DOMAIN"
	fi
fi

if [ -n "$PUBLIC_BASE_URL" ] && [ "$PUBLIC_BASE_URL" = "https://$DOMAIN" ]; then
	pass "PUBLIC_BASE_URL $PUBLIC_BASE_URL"
else
	fail "PUBLIC_BASE_URL harus https://$DOMAIN (dapat ${PUBLIC_BASE_URL:-kosong})"
fi
case "$PAYMENT_RETURN_URL" in
	"https://$DOMAIN/"*) pass "PAYMENT_RETURN_URL" ;;
	*) fail "PAYMENT_RETURN_URL harus diawali https://$DOMAIN/" ;;
esac
if printf '%s' "$ALLOWED_ORIGINS" | tr ',' '\n' | tr -d ' ' | grep -Fxq "https://$DOMAIN"; then
	pass "ALLOWED_ORIGINS memuat origin publik"
else
	fail "ALLOWED_ORIGINS harus memuat https://$DOMAIN"
fi
if printf '%s' "$ACME_EMAIL" | grep -Eq '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'; then
	pass "ACME_EMAIL $ACME_EMAIL"
else
	fail "ACME_EMAIL bukan alamat email valid: ${ACME_EMAIL:-kosong}"
fi

case "$APP_ENV" in
	production) pass "APP_ENV production (cookie Secure)" ;;
	development) warn "APP_ENV=development: cookie tidak Secure, jangan untuk publik" ;;
	test) fail "APP_ENV=test tidak untuk deployment" ;;
	*) fail "APP_ENV harus production (dapat ${APP_ENV:-kosong})" ;;
esac

case "$IMAGE_TAG" in
	"") warn "IMAGE_TAG kosong; compose memakai 'sandbox'" ;;
	sandbox) warn "IMAGE_TAG=sandbox; set tag rilis (mis. $(date +%Y%m%d-%H%M))" ;;
	*) pass "IMAGE_TAG $IMAGE_TAG" ;;
esac

# --- Database ---------------------------------------------------------------
case "$POSTGRES_DB" in "" ) fail "POSTGRES_DB kosong" ;; *) pass "POSTGRES_DB $POSTGRES_DB" ;; esac
case "$POSTGRES_USER" in "" ) fail "POSTGRES_USER kosong" ;; *) pass "POSTGRES_USER $POSTGRES_USER" ;; esac
case "$POSTGRES_PASSWORD" in
	"") fail "POSTGRES_PASSWORD kosong" ;;
	ganti-dengan-sandi-panjang) fail "POSTGRES_PASSWORD masih placeholder" ;;
	*)
		if [ "${#POSTGRES_PASSWORD}" -ge 24 ]; then
			pass "POSTGRES_PASSWORD panjang ${#POSTGRES_PASSWORD} karakter"
		else
			warn "POSTGRES_PASSWORD kurang dari 24 karakter"
		fi
		;;
esac
case "$DATABASE_URL" in
	postgres://*@postgres:5432/*) pass "DATABASE_URL menunjuk service postgres" ;;
	*) fail "DATABASE_URL harus postgres://user:password@postgres:5432/db" ;;
esac

# --- Pembayaran -------------------------------------------------------------
case "$PAYMENT_MODE" in
	mock) warn "PAYMENT_MODE=mock: QR palsu, cocok untuk demo/sandbox" ;;
	sandbox)
		missing=""
		[ -n "$DOKU_CLIENT_ID" ] || missing="$missing DOKU_CLIENT_ID"
		[ -n "$DOKU_SECRET_KEY" ] || missing="$missing DOKU_SECRET_KEY"
		[ -n "$DOKU_MERCHANT_ID" ] || missing="$missing DOKU_MERCHANT_ID"
		[ -n "$DOKU_TERMINAL_ID" ] || missing="$missing DOKU_TERMINAL_ID"
		[ -n "$DOKU_PRIVATE_KEY" ] || missing="$missing DOKU_PRIVATE_KEY"
		[ -n "$DOKU_POSTAL_CODE" ] || missing="$missing DOKU_POSTAL_CODE"
		if [ -n "$missing" ]; then
			fail "PAYMENT_MODE=sandbox kurang:$missing"
		else
			pass "kredensial DOKU sandbox terisi"
		fi
		if [ "$DOKU_BASE_URL" = "https://api-sandbox.doku.com" ]; then
			pass "DOKU_BASE_URL sandbox"
		else
			fail "DOKU_BASE_URL harus https://api-sandbox.doku.com (dapat ${DOKU_BASE_URL:-kosong})"
		fi
		if printf '%s' "$DOKU_POSTAL_CODE" | grep -Eq '^[0-9]{5}$'; then
			pass "DOKU_POSTAL_CODE 5 digit"
		else
			fail "DOKU_POSTAL_CODE harus 5 digit"
		fi
		;;
	*) fail "PAYMENT_MODE harus mock atau sandbox (dapat ${PAYMENT_MODE:-kosong})" ;;
esac

# --- Email ------------------------------------------------------------------
case "$EMAIL_PROVIDER" in
	disabled) warn "EMAIL_PROVIDER=disabled: notifikasi email tidak terkirim" ;;
	capture) warn "EMAIL_PROVIDER=capture: email ditulis ke disk, bukan dikirim" ;;
	resend)
		if [ -n "$RESEND_API_KEY" ] && [ -n "$EMAIL_FROM" ] && [ -n "$STAFF_EMAIL" ]; then
			pass "kredensial Resend terisi"
		else
			fail "EMAIL_PROVIDER=resend butuh RESEND_API_KEY, EMAIL_FROM, STAFF_EMAIL"
		fi
		;;
	*) fail "EMAIL_PROVIDER harus disabled, capture, atau resend" ;;
esac

# --- Pesanan dari meja ------------------------------------------------------
case "$TABLE_ORDERING_ENABLED" in
	""|true|false) ;;
	*) fail "TABLE_ORDERING_ENABLED harus true atau false" ;;
esac
if [ -n "$ORDER_QRIS_PAYLOAD" ]; then
	case "$ORDER_QRIS_PAYLOAD" in
		000201*) pass "ORDER_QRIS_PAYLOAD terisi" ;;
		*) fail "ORDER_QRIS_PAYLOAD harus berupa teks QRIS yang diawali 000201" ;;
	esac
fi
if [ -n "$ORDER_PAYMENT_MINUTES" ]; then
	case "$ORDER_PAYMENT_MINUTES" in
		*[!0-9]*) fail "ORDER_PAYMENT_MINUTES harus angka 5-180" ;;
		*)
			if [ "$ORDER_PAYMENT_MINUTES" -lt 5 ] || [ "$ORDER_PAYMENT_MINUTES" -gt 180 ]; then
				fail "ORDER_PAYMENT_MINUTES harus antara 5 dan 180"
			fi
			;;
	esac
fi
if [ -n "$ORDER_CASHIER_TTL_MINUTES" ]; then
	case "$ORDER_CASHIER_TTL_MINUTES" in
		*[!0-9]*) fail "ORDER_CASHIER_TTL_MINUTES harus angka 15-1440" ;;
		*)
			if [ "$ORDER_CASHIER_TTL_MINUTES" -lt 15 ] || [ "$ORDER_CASHIER_TTL_MINUTES" -gt 1440 ]; then
				fail "ORDER_CASHIER_TTL_MINUTES harus antara 15 dan 1440"
			fi
			;;
	esac
fi

# --- Tunnel -----------------------------------------------------------------
if [ "$MODE" = tunnel ]; then
	if [ -z "$CF_TUNNEL_TOKEN" ]; then
		fail "CF_TUNNEL_TOKEN kosong; buat tunnel di Zero Trust lalu tempel tokennya"
	elif [ "${#CF_TUNNEL_TOKEN}" -lt 80 ]; then
		warn "CF_TUNNEL_TOKEN hanya ${#CF_TUNNEL_TOKEN} karakter; pastikan disalin utuh"
	else
		pass "CF_TUNNEL_TOKEN terisi"
	fi
	case "$CF_TUNNEL_ID" in
		"") warn "CF_TUNNEL_ID kosong (opsional, hanya untuk verifikasi DNS)" ;;
		*) pass "CF_TUNNEL_ID $CF_TUNNEL_ID" ;;
	esac
else
	if [ -n "$CF_TUNNEL_TOKEN" ]; then
		warn "CF_TUNNEL_TOKEN terisi tetapi mode public tidak memakai tunnel"
	fi
fi

# --- Rahasia backup ---------------------------------------------------------
# Backup off-server bersifat wajib untuk produksi, tetapi profilnya hanya
# dijalankan bila RCLONE_REMOTE terisi. Saat profil mati, rahasia yang belum
# ada menjadi peringatan (bukan blocker) agar demo bisa berjalan.
BACKUP_AKTIF=1
[ -n "$RCLONE_REMOTE" ] || BACKUP_AKTIF=0

if [ -f secrets/backup_passphrase ]; then
	PASS_LEN=$(wc -c < secrets/backup_passphrase | tr -d ' ')
	if [ "$PASS_LEN" -ge 32 ]; then
		pass "secrets/backup_passphrase ($PASS_LEN byte)"
	elif [ "$BACKUP_AKTIF" -eq 1 ]; then
		fail "secrets/backup_passphrase kurang dari 32 karakter"
	else
		warn "secrets/backup_passphrase kurang dari 32 karakter (backup belum aktif)"
	fi
elif [ "$BACKUP_AKTIF" -eq 1 ]; then
	fail "secrets/backup_passphrase belum ada; buat dengan: openssl rand -base64 48 > deploy/secrets/backup_passphrase"
else
	warn "secrets/backup_passphrase belum ada; backup off-server belum aktif"
fi

if [ -f secrets/rclone.conf ]; then
	pass "secrets/rclone.conf ada"
elif [ "$BACKUP_AKTIF" -eq 1 ]; then
	fail "secrets/rclone.conf belum ada (lihat Docs/DEPLOY.md bagian backup)"
else
	warn "secrets/rclone.conf belum ada; backup off-server belum aktif"
fi

if [ "$BACKUP_AKTIF" -eq 1 ]; then
	pass "RCLONE_REMOTE $RCLONE_REMOTE (profil backup aktif)"
else
	warn "RCLONE_REMOTE kosong: profil backup tidak dijalankan, data tidak punya salinan off-server"
fi

# --- Docker -----------------------------------------------------------------
if command -v docker >/dev/null 2>&1; then
	if docker compose version >/dev/null 2>&1; then
		pass "docker compose tersedia"
	else
		fail "plugin 'docker compose' tidak tersedia"
	fi
	if docker info >/dev/null 2>&1; then
		pass "daemon Docker dapat diakses"
	else
		fail "tidak bisa mengakses daemon Docker; tambahkan user ke grup docker (newgrp docker) atau jalankan sebagai root"
	fi
else
	fail "docker tidak ada di PATH"
fi

# --- DNS dan port -----------------------------------------------------------
if [ -n "$DOMAIN" ] && command -v dig >/dev/null 2>&1; then
	CNAME=$(dig +short CNAME "$DOMAIN" 2>/dev/null | head -n 1)
	A_REC=$(dig +short A "$DOMAIN" 2>/dev/null | head -n 1)
	if [ -n "$CNAME" ]; then
		case "$CNAME" in
			*cfargotunnel.com|*cfargotunnel.com.) pass "DNS CNAME $CNAME" ;;
			*) warn "DNS CNAME $CNAME bukan cfargotunnel.com" ;;
		esac
	elif [ -n "$A_REC" ]; then
		if [ "$MODE" = tunnel ]; then
			warn "DNS $DOMAIN mengembalikan A $A_REC (umumnya proxy Cloudflare; route tunnel dibuat di dashboard)"
		else
			pass "DNS A $A_REC"
		fi
	else
		fail "DNS $DOMAIN belum punya A/CNAME"
	fi
else
	warn "dig tidak tersedia; pemeriksaan DNS dilewati"
fi

if [ "$MODE" = public ] && command -v ss >/dev/null 2>&1; then
	if ss -ltn 2>/dev/null | grep -Eq ':(80|443)[[:space:]]'; then
		fail "port 80/443 sudah dipakai proses lain; mode public membutuhkannya"
	else
		pass "port 80/443 bebas"
	fi
fi

# --- Ringkasan --------------------------------------------------------------
printf '\n== Ringkasan: %d error, %d peringatan ==\n' "$ERRORS" "$WARNINGS"
if [ "$ERRORS" -gt 0 ]; then
	printf 'Perbaiki error di atas sebelum deploy.\n' >&2
	exit 1
fi
printf 'Preflight lulus (mode %s).\n' "$MODE"
