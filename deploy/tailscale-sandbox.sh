#!/bin/sh
# Ekspos sandbox Tentang Kopi hanya lewat Tailscale (sidecar di tailnet user),
# dengan Caddy allowlist yang menolak host publik sandbox.
#
#   sh deploy/tailscale-sandbox.sh
#
# Prasyarat: sidecar pernah join (state volume tentang-kopi_ts_state) atau
# TS_AUTHKEY di deploy/.env; Serve sudah aktif di tailnet user. Script
# menyalakan proxy + sidecar dengan Caddyfile.sandbox, menunggu node Running,
# lalu mengatur Serve di dalam sidecar menuju http://proxy:80. Tailscale/SSH
# server (tailnet pemilik trenserver) tidak diubah.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

if ! grep -q '^TS_AUTHKEY=.\+' .env 2>/dev/null; then
	if docker volume inspect tentang-kopi_ts_state >/dev/null 2>&1; then
		printf 'TS_AUTHKEY kosong; memakai state sidecar yang sudah ada.\n'
	else
		printf 'TS_AUTHKEY belum diisi dan state sidecar belum ada.\n' >&2
		printf 'Buat auth key di Tailscale admin (tailnet user, Settings -> Keys), lalu tambahkan:\n' >&2
		printf '  TS_AUTHKEY=tskey-auth-...\n' >&2
		exit 1
	fi
fi

COMPOSE="docker compose --env-file .env -f docker-compose.yml -f docker-compose.sandbox-tailscale.yml -f docker-compose.sandbox-restrict.yml"

printf '== Nyalakan proxy + sidecar Tailscale sandbox ==\n'
$COMPOSE up -d proxy tailscale

STATE=""
i=0
while [ "$i" -lt 45 ]; do
	STATE=$($COMPOSE exec -T tailscale tailscale status --json 2>/dev/null || true)
	case "$STATE" in
		*'"BackendState": "Running"'*) break ;;
	esac
	i=$((i + 1))
	sleep 2
done
if [ "$i" -ge 45 ]; then
	printf 'Sidecar Tailscale tidak Running; log:\n' >&2
	$COMPOSE logs --tail=40 tailscale >&2 || true
	exit 1
fi

printf '== Atur Serve sidecar -> http://proxy:80 ==\n'
$COMPOSE exec -T tailscale tailscale serve --bg --https=443 --yes http://proxy:80
printf '\n== Status Serve sidecar ==\n'
$COMPOSE exec -T tailscale tailscale serve status

DNS=$($COMPOSE exec -T tailscale tailscale status --json | python3 -c 'import json,sys; d=json.load(sys.stdin); print((d.get("Self") or {}).get("DNSName","").rstrip("."))' 2>/dev/null || true)
if [ -n "$DNS" ]; then
	printf '\nAkses sandbox: https://%s\n' "$DNS"
else
	printf '\nAkses sandbox: https://kopi-sandbox.tail68324b.ts.net\n'
fi
