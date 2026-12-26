#!/bin/sh
# Ekspos sandbox Tentang Kopi hanya lewat Tailscale MagicDNS.
#
#   sh deploy/tailscale-sandbox.sh
#
# Prasyarat: tailscaled aktif, HTTPS/MagicDNS tailnet aktif, stack sandbox
# (project tentang-kopi) berjalan. Script hanya menambah port loopback pada
# proxy sandbox lalu mengatur Tailscale Serve; cloudflared sandbox tidak diubah
# (hentikan terpisah saat cutover production).
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

PORT=${SANDBOX_LOOPBACK_PORT:-18080}
export SANDBOX_LOOPBACK_PORT="$PORT"
if ! command -v tailscale >/dev/null 2>&1; then
	printf 'tailscale tidak ada di PATH\n' >&2
	exit 1
fi

printf '== Publikasikan proxy sandbox di 127.0.0.1:%s ==\n' "$PORT"
docker compose -f docker-compose.yml -f docker-compose.sandbox-tailscale.yml up -d proxy

printf '== Arahkan Tailscale Serve HTTPS ke proxy sandbox ==\n'
tailscale serve --bg --https=443 --yes "http://127.0.0.1:${PORT}"

printf '== Status Tailscale Serve ==\n'
tailscale serve status
printf '\nAkses sandbox: https://%s\n' "$(tailscale status --json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin).get("Self",{}).get("DNSName","").rstrip("."))' 2>/dev/null || printf 'trenserver.tail5b64a2.ts.net')"
