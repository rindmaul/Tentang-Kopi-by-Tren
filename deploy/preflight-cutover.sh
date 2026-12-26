#!/bin/sh
# Preflight cutover production Tentang Kopi (read-only + probe QRIS).
#
#   sh deploy/preflight-cutover.sh
#
# Memeriksa gate & kesiapan sebelum menghentikan cloudflared sandbox:
# QRIS production aktif, production DB bersih, image production ada,
# Tailscale Serve sandbox aktif, dan hanya cloudflared sandbox yang berjalan.
# Tidak mengubah konfigurasi/stack; satu-satunya efek eksternal adalah order
# probe DOKU Rp1.000 yang tidak dibayar dan kedaluwarsa sendiri.
set -u

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

FAILED=0
WARNED=0
pass() { printf 'OK     %s\n' "$*"; }
warn() { printf 'WARN   %s\n' "$*" >&2; WARNED=$((WARNED + 1)); }
fail() { printf 'GAGAL  %s\n' "$*" >&2; FAILED=$((FAILED + 1)); }

printf '== Preflight cutover production ==\n'

for f in .env .env.production secrets/doku-production.json Caddyfile.prod docker-compose.prod.yml deploy-prod.sh verify-prod.sh probe-prod-checkout.py; do
	if [ -f "$f" ]; then pass "file $f ada"; else fail "file $f tidak ada"; fi
done

if [ ! -f .env ] || [ ! -f .env.production ]; then
	printf 'Env belum lengkap; berhenti.\n' >&2
	exit 1
fi

# Ambil identitas sandbox dulu, lalu production (tanpa mencetak nilai rahasia).
set -a
# shellcheck disable=SC1091
. ./.env
set +a
SB_TAG=${IMAGE_TAG:-}
SB_DOMAIN=${DOMAIN:-}

set -a
# shellcheck disable=SC1091
. ./.env.production
set +a
PROD_TAG=${IMAGE_TAG:-}
PROD_DOMAIN=${DOMAIN:-}
PROD_PUBLIC_BASE_URL=${PUBLIC_BASE_URL:-}
PROD_USER=${POSTGRES_USER:-}
PROD_DB=${POSTGRES_DB:-}
TAILSCALE_URL=${TAILSCALE_URL:-https://trenserver.tail5b64a2.ts.net}

printf '\n-- Identitas --\n'
printf 'sandbox  : %s (image %s)\n' "$SB_DOMAIN" "$SB_TAG"
printf 'production: %s (image %s)\n' "$PROD_DOMAIN" "$PROD_TAG"
if command -v docker >/dev/null 2>&1; then
	if docker image inspect "kopi-backend:$PROD_TAG" >/dev/null 2>&1; then pass "image backend production ada"; else fail "image kopi-backend:$PROD_TAG tidak ada"; fi
	if docker image inspect "kopi-web:$PROD_TAG" >/dev/null 2>&1; then pass "image web production ada"; else fail "image kopi-web:$PROD_TAG tidak ada"; fi
else
	fail "docker tidak tersedia"
fi

PROD_COMPOSE="docker compose --env-file .env.production -p tentang-kopi-prod -f docker-compose.yml -f docker-compose.prod.yml"
SB_COMPOSE="docker compose --env-file .env -f docker-compose.yml -f docker-compose.sandbox-tailscale.yml -f docker-compose.sandbox-restrict.yml"

prod_q() {
	$PROD_COMPOSE exec -T postgres psql -U "$PROD_USER" -d "$PROD_DB" -At -c "$1" 2>/dev/null | tr -d '[:space:]'
}
sb_q() {
	$SB_COMPOSE exec -T postgres psql -U "$SB_USER" -d "$SB_DB" -At -c "$1" 2>/dev/null | tr -d '[:space:]'
}

printf '\n-- Database production --\n'
PROD_SCHEMA=$(prod_q "SELECT version FROM schema_migrations LIMIT 1")
if [ "$PROD_SCHEMA" = "13" ]; then pass "schema production v13"; else fail "schema production: ${PROD_SCHEMA:-tidak terbaca} (harap 13)"; fi
PROD_DIRTY=$(prod_q "SELECT (SELECT count(*) FROM reservations)+(SELECT count(*) FROM table_orders)+(SELECT count(*) FROM payment_attempts)+(SELECT count(*) FROM webhook_inbox)")
case "$PROD_DIRTY" in
	0) pass "DB production bersih (0 transaksi/reservasi/payment/inbox)" ;;
	"") fail "tidak bisa membaca jumlah transaksi DB production" ;;
	*) fail "DB production tidak bersih: total transaksi=$PROD_DIRTY (jangan cutover di atas data live)" ;;
esac
PROD_ADMIN=$(prod_q "SELECT count(*) FROM admin_users")
PROD_TABLES=$(prod_q "SELECT count(*) FROM dining_tables")
PROD_MENU=$(prod_q "SELECT count(*) FROM menu_items")
if [ "${PROD_ADMIN:-0}" -ge 1 ] 2>/dev/null; then pass "admin production: $PROD_ADMIN"; else fail "admin production kosong"; fi
if [ "${PROD_TABLES:-0}" -ge 1 ] 2>/dev/null; then pass "meja production: $PROD_TABLES"; else fail "meja production kosong"; fi
if [ "${PROD_MENU:-0}" -ge 1 ] 2>/dev/null; then pass "menu production: $PROD_MENU"; else fail "menu production kosong"; fi

printf '\n-- Database sandbox (data user dipertahankan) --\n'
SB_USER=${POSTGRES_USER:-}
SB_DB=${POSTGRES_DB:-}
# Setelah source .env.production, POSTGRES_* menunjuk production; baca ulang dari .env sandbox.
SB_USER=$(sed -n 's/^POSTGRES_USER=//p' .env | head -n1)
SB_DB=$(sed -n 's/^POSTGRES_DB=//p' .env | head -n1)
SB_ORDERS=$(sb_q "SELECT count(*) FROM table_orders")
SB_RES=$(sb_q "SELECT count(*) FROM reservations")
SB_TABLES=$(sb_q "SELECT count(*) FROM dining_tables")
printf 'sandbox: meja=%s reservasi=%s table_orders=%s\n' "${SB_TABLES:-?}" "${SB_RES:-?}" "${SB_ORDERS:-?}"

printf '\n-- Container --\n'
if docker ps --format '{{.Names}}' | grep -qx 'tentang-kopi-cloudflared-1'; then pass "cloudflared sandbox berjalan"; else fail "cloudflared sandbox tidak berjalan"; fi
if docker ps --format '{{.Names}}' | grep -qx 'tentang-kopi-prod-cloudflared-1'; then fail "cloudflared production sudah berjalan (cutover mungkin sudah dilakukan)"; else pass "cloudflared production belum berjalan"; fi
if docker ps --format '{{.Names}}' | grep -qx 'tentang-kopi-prod-postgres-1'; then pass "postgres production berjalan"; else fail "postgres production belum berjalan"; fi

printf '\n-- Tailscale Serve sandbox --\n'
if docker inspect --format '{{.State.Running}}' tentang-kopi-tailscale-1 2>/dev/null | grep -q true; then pass "sidecar Tailscale sandbox berjalan"; else fail "sidecar Tailscale sandbox tidak berjalan"; fi
SIDE_SERVE=$($SB_COMPOSE exec -T tailscale tailscale serve status 2>/dev/null || true)
if printf '%s' "$SIDE_SERVE" | grep -q 'kopi-sandbox.tail68324b.ts.net' && printf '%s' "$SIDE_SERVE" | grep -q 'proxy http://proxy:80'; then
	pass "Serve sidecar mengarah ke http://proxy:80"
else
	fail "Serve sidecar belum mengarah ke http://proxy:80"
fi
SB_PUBLIC_HOST_EXPECT=${SANDBOX_PUBLIC_HOST:-sandbox.tentangkopibytren.web.id}
SB_PUB_CODE=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 "https://$SB_PUBLIC_HOST_EXPECT/healthz" 2>/dev/null || printf '000')
if [ "$SB_PUB_CODE" = "404" ]; then pass "sandbox publik ditolak 404 ($SB_PUBLIC_HOST_EXPECT)"; else fail "sandbox publik health=$SB_PUB_CODE (harap 404)"; fi

printf '\n-- Gate QRIS production DOKU --\n'
PROBE_OUT=$(python3 ./probe-prod-checkout.py 2>&1)
printf '%s\n' "$PROBE_OUT" | grep -vE '^(TOKEN_ID_PRESENT|Signature|Client-Id)' | head -8
if printf '%s' "$PROBE_OUT" | grep -q 'PROD_CHECKOUT http= 200' && printf '%s' "$PROBE_OUT" | grep -q 'PAYMENT_URL= https://' && ! printf '%s' "$PROBE_OUT" | grep -q 'PAYMENT CHANNEL IS INACTIVE'; then
	pass "QRIS production aktif (Checkout 200 + payment.url)"
else
	fail "QRIS production belum aktif (lihat output probe di atas)"
fi

printf '\n== Ringkasan: %d gagal, %d peringatan ==\n' "$FAILED" "$WARNED"
if [ "$FAILED" -eq 0 ]; then
	printf 'SIAP CUTOVER — lanjutkan sesuai Docs/DEPLOY-PRODUCTION.md §5 setelah konfirmasi user.\n'
else
	printf 'BELUM SIAP — selesaikan gate di atas.\n' >&2
	exit 1
fi
