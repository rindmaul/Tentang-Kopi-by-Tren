#!/bin/sh
# Deploy stack Tentang Kopi di atas Docker Compose.
#
#   sh deploy/deploy.sh [--mode tunnel|public] [--skip-smoke]
#
# - tunnel (default): Cloudflare Tunnel, tanpa port publik.
# - public: Caddy membuka 80/443 dan menerbitkan sertifikat ACME.
#
# Profil backup diaktifkan otomatis bila RCLONE_REMOTE terisi.
# Variabel opsional untuk stack lain (mis. production):
#   ENV_FILE=.env.production COMPOSE_PROJECT=tentang-kopi-prod \
#   COMPOSE_OVERRIDE=docker-compose.prod.yml sh deploy/deploy.sh
#
# Semua perintah dijalankan dari direktori deploy/.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

ENV_FILE=${ENV_FILE:-.env}
COMPOSE_PROJECT=${COMPOSE_PROJECT:-}
COMPOSE_OVERRIDE=${COMPOSE_OVERRIDE:-}

MODE=tunnel
SKIP_SMOKE=0
while [ $# -gt 0 ]; do
	case "$1" in
		--mode) MODE=${2:-}; shift 2 ;;
		--mode=*) MODE=${1#*=}; shift ;;
		--skip-smoke) SKIP_SMOKE=1; shift ;;
		-h|--help)
			printf 'penggunaan: sh deploy/deploy.sh [--mode tunnel|public] [--skip-smoke]\n'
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

ENV_FILE="$ENV_FILE" sh ./preflight.sh --mode "$MODE"

set -a
# shellcheck disable=SC1091
. "./$ENV_FILE"
set +a

# Selalu sebut file compose secara eksplisit agar mode public memakai override
# ports/ACME. --env-file memilih env untuk interpolasi (production memakai
# .env.production); COMPOSE_OVERRIDE menambah override khusus stack.
COMPOSE_ARGS="--env-file $ENV_FILE -f docker-compose.yml"
if [ -n "$COMPOSE_PROJECT" ]; then
	COMPOSE_ARGS="-p $COMPOSE_PROJECT $COMPOSE_ARGS"
fi
if [ -n "$COMPOSE_OVERRIDE" ]; then
	COMPOSE_ARGS="$COMPOSE_ARGS -f $COMPOSE_OVERRIDE"
fi
if [ "$MODE" = public ]; then
	COMPOSE_ARGS="$COMPOSE_ARGS -f docker-compose.public.yml"
fi

PROFILES=""
if [ "$MODE" = tunnel ]; then
	PROFILES="--profile tunnel"
fi
if [ -n "${RCLONE_REMOTE:-}" ]; then
	PROFILES="$PROFILES --profile backup"
else
	printf 'PERINGATAN: RCLONE_REMOTE kosong, backup off-server tidak dijalankan.\n' >&2
fi

printf '\n== Build image ==\n'
# shellcheck disable=SC2086
docker compose $COMPOSE_ARGS $PROFILES build

printf '\n== Menyalakan PostgreSQL ==\n'
# shellcheck disable=SC2086
docker compose $COMPOSE_ARGS up -d postgres
i=0
# shellcheck disable=SC2086
until docker compose $COMPOSE_ARGS exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; do
	i=$((i + 1))
	if [ "$i" -ge 30 ]; then
		printf 'PostgreSQL tidak siap setelah 60 detik; lihat: docker compose logs postgres\n' >&2
		exit 1
	fi
	sleep 2
done

printf '\n== Migrasi ==\n'
# shellcheck disable=SC2086
docker compose $COMPOSE_ARGS run --rm --no-deps migrate

printf '\n== Seed data awal ==\n'
# shellcheck disable=SC2086
docker compose $COMPOSE_ARGS run --rm --no-deps migrate /usr/local/bin/seed

printf '\n== Menjalankan stack (mode %s) ==\n' "$MODE"
# shellcheck disable=SC2086
docker compose $COMPOSE_ARGS $PROFILES up -d

printf '\n== Menunggu API sehat ==\n'
i=0
# shellcheck disable=SC2086
until docker compose $COMPOSE_ARGS exec -T api wget -qO- http://127.0.0.1:8080/healthz >/dev/null 2>&1; do
	i=$((i + 1))
	if [ "$i" -ge 30 ]; then
		printf 'API belum sehat; lihat: docker compose logs api worker migrate\n' >&2
		exit 1
	fi
	sleep 2
done

if [ -n "${ADMIN_EMAIL:-}" ] && [ -n "${ADMIN_PASSWORD:-}" ]; then
	printf '\n== Menyiapkan akun staf %s ==\n' "$ADMIN_EMAIL"
	# shellcheck disable=SC2086
	if ! docker compose $COMPOSE_ARGS run --rm --no-deps \
		-e ADMIN_PASSWORD="$ADMIN_PASSWORD" api \
		/usr/local/bin/admin create --email "$ADMIN_EMAIL"; then
		# shellcheck disable=SC2086
		docker compose $COMPOSE_ARGS run --rm --no-deps \
			-e ADMIN_PASSWORD="$ADMIN_PASSWORD" api \
			/usr/local/bin/admin reset-password --email "$ADMIN_EMAIL"
	fi
fi

if [ "$SKIP_SMOKE" -eq 0 ]; then
	printf '\n== Smoke test publik: %s ==\n' "${PUBLIC_BASE_URL:-}"
	i=0
	until BASE_URL="$PUBLIC_BASE_URL" sh ./smoke.sh; do
		i=$((i + 1))
		if [ "$i" -ge 12 ]; then
			printf 'Smoke gagal. Periksa: docker compose logs --tail=100 cloudflared proxy api\n' >&2
			printf 'dan pastikan public hostname tunnel mengarah ke http://proxy:80\n' >&2
			exit 1
		fi
		printf 'Menunggu propagasi tunnel/DNS (%s/12)...\n' "$i"
		sleep 10
	done
fi

printf '\n== Status container ==\n'
# shellcheck disable=SC2086
docker compose $COMPOSE_ARGS $PROFILES ps
printf '\nSelesai. URL publik: %s\n' "${PUBLIC_BASE_URL:-}"
if [ -z "${RCLONE_REMOTE:-}" ]; then
	printf 'INGAT: backup off-server belum aktif. Isi RCLONE_REMOTE lalu deploy ulang.\n' >&2
fi
