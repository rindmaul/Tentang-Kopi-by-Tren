#!/bin/sh
# Verifikasi pasca-cutover production Tentang Kopi.
#
#   TABLE_TOKEN=<token meja> sh deploy/verify-prod.sh
#
# Opsional: BASE_URL, SANDBOX_URL, TAILSCALE_URL, CHECK_DB=1.
# Tidak membuat pesanan/pembayaran; aman dijalankan berulang.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

BASE=${BASE_URL:-https://tentangkopibytren.web.id}
SANDBOX=${SANDBOX_URL:-https://sandbox.tentangkopibytren.web.id}
TAILSCALE=${TAILSCALE_URL:-https://trenserver.tail5b64a2.ts.net}
TOKEN=${TABLE_TOKEN:-}

FAILED=0
pass() { printf 'OK    %s\n' "$*"; }
fail() { printf 'GAGAL %s\n' "$*" >&2; FAILED=$((FAILED + 1)); }
check() {
	label=$1 expected=$2
	shift 2
	got=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$@" 2>/dev/null || printf '000')
	if [ "$got" = "$expected" ]; then pass "$label ($got)"; else fail "$label (dapat $got, harap $expected)"; fi
}

printf '== Verifikasi production %s ==\n' "$BASE"
check "healthz production" 200 "$BASE/healthz"
check "metrics production" 404 "$BASE/metrics"
check "webhook tanpa signature" 401 -X POST -H 'Content-Type: application/json' -d '{}' "$BASE/v1/payments/doku/notification"
check "beranda production" 200 "$BASE/"

if [ -n "$TOKEN" ]; then
	check "halaman meja" 200 "$BASE/meja/$TOKEN"
	info=$(curl -sS --max-time 20 "$BASE/v1/tables/$TOKEN" 2>/dev/null || true)
	if printf '%s' "$info" | grep -q '"qris":true'; then
		pass "table info: qris=true"
	else
		fail "table info tidak menunjukkan qris=true"
	fi
else
	printf 'SKIP  TABLE_TOKEN tidak diisi; cek halaman meja dilewati\n'
fi

printf '\n== Host-guard sandbox publik (harus ditolak production Caddy) ==\n'
check "sandbox publik via Cloudflare (404)" 404 "$SANDBOX/healthz"

printf '\n== Sandbox via Tailscale MagicDNS ==\n'
check "healthz sandbox Tailscale" 200 "$TAILSCALE/healthz"

if [ "${CHECK_DB:-0}" = "1" ]; then
	printf '\n== Database production ==\n'
	docker compose --env-file .env.production -p tentang-kopi-prod \
		-f docker-compose.yml -f docker-compose.prod.yml \
		exec -T postgres sh -lc 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -P pager=off -c "SELECT version, dirty FROM schema_migrations; SELECT '\''admin_users'\'' t, count(*) FROM admin_users UNION ALL SELECT '\''dining_tables'\'', count(*) FROM dining_tables UNION ALL SELECT '\''menu_items'\'', count(*) FROM menu_items UNION ALL SELECT '\''reservations'\'', count(*) FROM reservations UNION ALL SELECT '\''table_orders'\'', count(*) FROM table_orders UNION ALL SELECT '\''payment_attempts'\'', count(*) FROM payment_attempts UNION ALL SELECT '\''webhook_inbox'\'', count(*) FROM webhook_inbox;"'
fi

printf '\n== Ringkasan ==\n'
if [ "$FAILED" -eq 0 ]; then
	printf 'SEMUA PEMERIKSAAN LULUS\n'
else
	printf '%d pemeriksaan gagal\n' "$FAILED" >&2
	exit 1
fi
