#!/bin/sh
# Menyiapkan deploy/.env sekali jalan.
#
#   sh deploy/setup-env.sh
#   sh deploy/setup-env.sh --domain kopi.domain.id --email ops@domain.id \
#     --token 'eyJ...' --image-tag 20261213-a1b2c3d
#
# Skrip membuat password PostgreSQL acak (hex, aman untuk URL), mengisi URL
# publik, dan menulis deploy/.env dengan mode 600. Domain/token boleh dikosongkan
# dan diisi belakangan.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

FORCE=0
DOMAIN_ARG=""
EMAIL_ARG=""
TOKEN_ARG=""
IMAGE_ARG=""
HAS_TOKEN_ARG=0

while [ $# -gt 0 ]; do
	case "$1" in
		--force) FORCE=1; shift ;;
		--domain) DOMAIN_ARG=${2:-}; shift 2 ;;
		--domain=*) DOMAIN_ARG=${1#*=}; shift ;;
		--email) EMAIL_ARG=${2:-}; shift 2 ;;
		--email=*) EMAIL_ARG=${1#*=}; shift ;;
		--token) TOKEN_ARG=${2:-}; HAS_TOKEN_ARG=1; shift 2 ;;
		--token=*) TOKEN_ARG=${1#*=}; HAS_TOKEN_ARG=1; shift ;;
		--image-tag) IMAGE_ARG=${2:-}; shift 2 ;;
		--image-tag=*) IMAGE_ARG=${1#*=}; shift ;;
		-h|--help)
			printf 'penggunaan: sh deploy/setup-env.sh [--force] [--domain HOST] [--email EMAIL] [--token TOKEN] [--image-tag TAG]\n'
			exit 0
			;;
		*)
			printf 'argumen tidak dikenal: %s\n' "$1" >&2
			exit 2
			;;
	esac
done

if [ -f .env ] && [ "$FORCE" -ne 1 ]; then
	printf 'deploy/.env sudah ada. Backup dulu lalu jalankan ulang dengan --force.\n' >&2
	exit 1
fi

ask() {
	prompt=$1
	default=${2:-}
	if [ -n "$default" ]; then
		printf '%s [%s]: ' "$prompt" "$default" >&2
	else
		printf '%s: ' "$prompt" >&2
	fi
	IFS= read -r reply || reply=""
	printf '%s' "${reply:-$default}"
}

if [ -z "$DOMAIN_ARG" ]; then
	DOMAIN_ARG=$(ask "Domain publik (mis. kopi.domain.id)" "")
fi
if [ -z "$DOMAIN_ARG" ]; then
	printf 'DOMAIN wajib diisi (boleh lewat --domain).\n' >&2
	exit 1
fi
if ! printf '%s' "$DOMAIN_ARG" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'; then
	printf 'DOMAIN bukan hostname valid (huruf kecil, tanpa https:// atau path): %s\n' "$DOMAIN_ARG" >&2
	exit 1
fi

if [ -z "$EMAIL_ARG" ]; then
	EMAIL_ARG=$(ask "Email operasional/ACME" "ops@$DOMAIN_ARG")
fi
if ! printf '%s' "$EMAIL_ARG" | grep -Eq '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'; then
	printf 'Email tidak valid: %s\n' "$EMAIL_ARG" >&2
	exit 1
fi

if [ -z "$IMAGE_ARG" ]; then
	IMAGE_ARG=$(ask "Tag image rilis" "$(date +%Y%m%d-%H%M)")
fi

TOKEN=""
if [ "$HAS_TOKEN_ARG" -eq 1 ]; then
	TOKEN=$TOKEN_ARG
elif [ -n "${CF_TUNNEL_TOKEN:-}" ]; then
	TOKEN=${CF_TUNNEL_TOKEN}
elif [ -t 0 ]; then
	printf 'CF_TUNNEL_TOKEN (kosongkan bila belum punya; input tidak ditampilkan): ' >&2
	stty -echo 2>/dev/null || true
	IFS= read -r TOKEN || TOKEN=""
	stty echo 2>/dev/null || true
	printf '\n' >&2
else
	TOKEN=""
fi

if command -v openssl >/dev/null 2>&1; then
	DB_PASS=$(openssl rand -hex 24)
else
	DB_PASS=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
fi

# Tulis ulang nilai kunci dari template, pertahankan komentar.
awk -v domain="$DOMAIN_ARG" \
	-v email="$EMAIL_ARG" \
	-v tag="$IMAGE_ARG" \
	-v token="$TOKEN" \
	-v dbpass="$DB_PASS" \
	-v base="https://$DOMAIN_ARG" '
	/^DOMAIN=/ { print "DOMAIN=" domain; next }
	/^ACME_EMAIL=/ { print "ACME_EMAIL=" email; next }
	/^IMAGE_TAG=/ { print "IMAGE_TAG=" tag; next }
	/^CF_TUNNEL_TOKEN=/ { print "CF_TUNNEL_TOKEN=" token; next }
	/^POSTGRES_PASSWORD=/ { print "POSTGRES_PASSWORD=" dbpass; next }
	/^DATABASE_URL=/ { print "DATABASE_URL=postgres://kopi:" dbpass "@postgres:5432/kopi?sslmode=disable"; next }
	/^PUBLIC_BASE_URL=/ { print "PUBLIC_BASE_URL=" base; next }
	/^PAYMENT_RETURN_URL=/ { print "PAYMENT_RETURN_URL=" base "/meeting-room/reservasi"; next }
	/^ALLOWED_ORIGINS=/ { print "ALLOWED_ORIGINS=" base; next }
	/^EMAIL_FROM=/ { print "EMAIL_FROM=\"Tentang Kopi <reservasi@" domain ">\""; next }
	/^STAFF_EMAIL=/ { print "STAFF_EMAIL=staf@" domain; next }
	{ print }
' .env.example > .env.tmp

mv .env.tmp .env
chmod 600 .env

# Rahasia backup tidak ditimpa bila sudah ada.
if [ -f secrets/backup_passphrase ]; then
	chmod 600 secrets/backup_passphrase 2>/dev/null || true
	PASS_LEN=$(wc -c < secrets/backup_passphrase | tr -d ' ')
	if [ "$PASS_LEN" -lt 32 ]; then
		printf 'PERINGATAN: secrets/backup_passphrase hanya %s byte; buat ulang >=32 karakter sebelum backup aktif.\n' "$PASS_LEN" >&2
	fi
else
	if command -v openssl >/dev/null 2>&1; then
		openssl rand -base64 48 | tr -d '\n' > secrets/backup_passphrase
	else
		head -c 48 /dev/urandom | base64 | tr -d '\n' > secrets/backup_passphrase
	fi
	chmod 600 secrets/backup_passphrase
	printf 'Dibuat: deploy/secrets/backup_passphrase\n'
fi

printf '\nSelesai: deploy/.env (mode 600)\n'
printf '  DOMAIN        : %s\n' "$DOMAIN_ARG"
printf '  IMAGE_TAG     : %s\n' "$IMAGE_ARG"
if [ -n "$TOKEN" ]; then
	printf '  Tunnel token  : terisi\n'
else
	printf '  Tunnel token  : KOSONG (isi CF_TUNNEL_TOKEN sebelum mode tunnel)\n'
fi
printf '\nLangkah berikut:\n'
printf '  bash deploy/preflight.sh --mode tunnel\n'
printf '  bash deploy/deploy.sh --mode tunnel\n'
