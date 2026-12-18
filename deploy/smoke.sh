#!/bin/sh
# Smoke test deployment. BASE_URL harus hostname HTTPS lewat Caddy.
set -eu
BASE="${BASE_URL:?BASE_URL wajib, mis. https://sandbox.example.id}"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT
fail() { echo "GAGAL: $1" >&2; exit 1; }

code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ "$(code "$BASE/healthz")" = "200" ] || fail "healthz"
curl -s "$BASE/v1/menu" | grep -q '"categories"' || fail "menu"
curl -s "$BASE/v1/site" | grep -q '"name"' || fail "site"
code -c "$JAR" -X POST "$BASE/v1/guest-session" | grep -q 200 || fail "guest-session"
TOMORROW="$(date -d '+1 day' +%F)"
[ "$(code -b "$JAR" "$BASE/v1/availability?date=$TOMORROW")" = "200" ] || fail "availability"
[ "$(code "$BASE/admin/login")" = "200" ] || fail "halaman login staf"
curl -s "$BASE/admin/login" | grep -q "Login staf" || fail "konten login staf"
WEBHOOK="$(code -X POST -H 'Content-Type: application/json' -d '{}' "$BASE/v1/payments/doku/notification")"
if [ "$WEBHOOK" != "401" ]; then
	if [ "$WEBHOOK" = "503" ] || [ "$WEBHOOK" = "404" ]; then
		# Mode mock tidak memasang verifier DOKU: 503 di development, 404 di
		# production (route tidak dipasang). Deployment dengan DOKU aktif
		# wajib menghasilkan 401; jalankan ulang smoke setelah kredensial diisi.
		echo "PERINGATAN: adapter DOKU nonaktif ($WEBHOOK); verifikasi 401 belum berlaku"
	else
		fail "webhook harus menolak tanpa tanda tangan (dapat $WEBHOOK)"
	fi
fi
[ "$(code "$BASE/v1/admin/reservations")" = "401" ] || fail "admin harus 401 tanpa sesi"
[ "$(code "$BASE/metrics")" = "404" ] || fail "metrics tidak boleh publik"
echo "SMOKE LULUS: $BASE"
