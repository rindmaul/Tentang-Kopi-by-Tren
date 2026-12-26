# Deployment Production — 2 Stack (Production + Sandbox Tailscale)

Dokumen ini melengkapi `Docs/DEPLOY-CLOUDFLARE.md` untuk wiring production
Tentang Kopi per 26 Desember 2026. Status implementasi ada di
`Docs/plans/2026-12-24-doku-checkout-qris.md` §14 dan `AIMEMORY.md`.

## 1. Arsitektur

| Stack | Compose project | Env | Data | Akses |
| --- | --- | --- | --- | --- |
| Production | `tentang-kopi-prod` | `deploy/.env.production` | DB production (`tentang-kopi-prod_pgdata`) | publik `https://tentangkopibytren.web.id` lewat Cloudflare Tunnel |
| Sandbox | `tentang-kopi` | `deploy/.env` | DB sandbox lama (`tentang-kopi_pgdata`) | hanya Tailscale: `https://kopi-sandbox.tail68324b.ts.net` (sidecar di tailnet user) |

- **Sandbox Tailscale:** sidecar `tailscale/tailscale:v1.106.6` bergabung ke
  tailnet user (`akbarrudinkr@gmail.com`, suffix `tail68324b.ts.net`) dan
  menjalankan Serve ke `http://proxy:80`. Tailnet/SSH server
  (`eightgpt8080@gmail.com` + shared `trenserver.tail5b64a2.ts.net`) tidak
  diubah.
- `Caddyfile.sandbox` membatasi Host ke domain production (sementara masih
  staging) + host Tailscale sidecar; host publik
  `sandbox.tentangkopibytren.web.id` ditolak **404**.
- `Caddyfile.prod` hanya menerima Host domain production; Host sandbox yang
  masih diarahkan tunnel juga 404.
- Hanya **satu** cloudflared boleh aktif dengan token tunnel yang sama: saat
  cutover, cloudflared sandbox dihentikan dan cloudflared production
  dijalankan. Sebelum cutover, cloudflared sandbox masih melayani domain
  production (staging) dan domain sandbox (yang kini 404).
- `payment_attempts` sudah polymorphic (reservasi + pesanan meja) pada schema
  v13; kedua stack memakai image yang sama (`20261226-6e86956`) dengan env
  berbeda.
- `PUBLIC_BASE_URL`/`PAYMENT_RETURN_URL` sandbox menunjuk ke URL Tailscale
  sidecar. DOKU sandbox tidak dapat mengirim webhook ke URL tailnet;
  konfirmasi sandbox memakai rekonsiliasi/“Periksa status pembayaran”.
  Production tetap memakai webhook publik.

## 2. File dan perintah

- `deploy/deploy-prod.sh` — wrapper production: `.env.production`, project
  `tentang-kopi-prod`, override `docker-compose.prod.yml`.
- `deploy/deploy.sh` / `deploy/preflight.sh` — menerima `ENV_FILE`,
  `COMPOSE_PROJECT`, `COMPOSE_OVERRIDE` (default tetap `.env`/sandbox).
- `deploy/tailscale-sandbox.sh` — nyalakan proxy + sidecar Tailscale, tunggu
  node Running, atur Serve sidecar ke `http://proxy:80`; memakai
  `docker-compose.sandbox-tailscale.yml` + `docker-compose.sandbox-restrict.yml`.
- `deploy/docker-compose.sandbox-tailscale.yml` — service sidecar, port
  loopback proxy, volume `ts_state`.
- `deploy/docker-compose.sandbox-restrict.yml` + `deploy/Caddyfile.sandbox` —
  allowlist Host sandbox.
- `deploy/docker-compose.prod.yml` + `deploy/Caddyfile.prod` — env_file
  production + host-guard production.
- `deploy/preflight-cutover.sh` — preflight read-only gate cutover.
- `deploy/probe-prod-checkout.py` — probe QRIS production (order Rp1.000,
  tidak dibayar).
- `deploy/verify-prod.sh` — verifikasi pasca-cutover.

Perintah penting (dari `/home/serverops/Tentang-Kopi-by-Tren/deploy`):

```sh
sh tailscale-sandbox.sh       # sidecar + Serve + allowlist sandbox
sh preflight-cutover.sh       # cek gate sebelum cutover
sh deploy-prod.sh             # deploy production penuh + cloudflared
TABLE_TOKEN=... CHECK_DB=1 sh verify-prod.sh
```

## 3. Persiapan yang sudah dilakukan (26 Des 2026)

- Image production: `kopi-backend:20261226-prod-6e86956`,
  `kopi-web:20261226-prod-6e86956`.
- `.env.production`: domain/URL production, `PAYMENT_MODE=production`,
  `DOKU_BASE_URL=https://api.doku.com`, kredensial DOKU production (cocok dengan
  `secrets/doku-production.json`), token Cloudflare disalin dari env sandbox,
  password PostgreSQL production baru (dirotasi), `ORDER_QRIS_PAYLOAD=` kosong.
- DB production (`tentang-kopi-prod_pgdata`) di-clone dari sandbox lalu
  transaksi dibersihkan: **1 admin, 10 meja (token QR sama), 6 kategori,
  77 menu, 2 paket, 11 opsi, 1 resource, 1 site_settings, schema v13**;
  0 reservasi/order/payment/audit/inbox/job/guest session. Seed production
  dijalankan ulang dan tidak menambah transaksi.
- Pratinjau internal production (tanpa cloudflared) lulus:
  `healthz` 200, host sandbox ditolak 404, `/metrics` 404, webhook tanpa
  signature 401, `/meja/<token>` 200, `payment.qris=true`.
- Sandbox lama tetap utuh: 10 meja, 4 reservasi, 1 order kasir `Taya`, 4
  payment attempt. Sidecar Tailscale aktif (node `kopi-sandbox`,
  `100.95.238.32`), Serve aktif ke `http://proxy:80`, URL
  `https://kopi-sandbox.tail68324b.ts.net` lulus dari laptop (health/meja/API
  200, browser tanpa error).
- Sandbox publik sudah dibatasi: `https://sandbox.tentangkopibytren.web.id/healthz`
  → **404**; `https://tentangkopibytren.web.id/healthz` → 200 (masih staging).
- Backup persiapan: `/home/serverops/backups/doku-checkout-20261226-prodprep`
  (dump sandbox, env sandbox/production, cleanup SQL, verifikasi, `prep-state.txt`).
- **Belum:** QRIS production masih `UPDATING`/`PAYMENT CHANNEL IS INACTIVE`;
  cloudflared production belum dijalankan; cutover publik belum dilakukan.

## 4. Gate cutover

```sh
sh preflight-cutover.sh
```

Skrip memeriksa file/env production, image production, DB production bersih,
DB sandbox, container cloudflared, sidecar Tailscale + Serve + allowlist, dan
menjalankan probe QRIS production. Gate:

1. **QRIS production ACTIVE:** probe Checkout production harus HTTP 200 dengan
   `payment.url` (`deploy/probe-prod-checkout.py`).
2. **Sandbox Tailscale aktif & publik ditolak:** sidecar Running, Serve ke
   `http://proxy:80`, host publik sandbox 404.
3. Konfirmasi user untuk cutover dan transaksi QRIS production nyata (nominal
   kecil; usulan pesanan meja Meja 01 Rp21.500).

## 5. Urutan cutover

```sh
REPO=/home/serverops/Tentang-Kopi-by-Tren
DEPLOY=$REPO/deploy
BDIR=/home/serverops/backups/doku-checkout-$(date +%Y%m%d-%H%M%S)-cutover
mkdir -p "$BDIR"
cd "$DEPLOY"
```

1. **Backup final** sandbox DB + env, production DB + env ke `$BDIR`.
2. **Pastikan production DB bersih** (bila config sandbox berubah setelah clone,
   ulangi clone/cleanup saat production belum melayani traffic):
   dump sandbox → restore ke DB production → `cleanup-production.sql`.
3. **Hentikan cloudflared sandbox**, lalu jalankan production:
   ```sh
   docker compose --env-file .env -f docker-compose.yml --profile tunnel stop cloudflared
   sh deploy-prod.sh
   ```
   `deploy-prod.sh` build, migrasi, seed, menyalakan cloudflared production,
   dan smoke production. Hanya satu cloudflared yang boleh hidup. Sandbox
   (api/worker/proxy/tailscale) tetap berjalan di Tailscale.
4. **Verifikasi production + sandbox:**
   ```sh
   TABLE_TOKEN=<token-meja> CHECK_DB=1 sh verify-prod.sh
   ```
   Skrip memeriksa: production `/healthz` 200, `/metrics` 404, webhook tanpa
   signature 401, `/meja/<token>` 200, `payment.qris=true`, host sandbox publik
   404, sandbox Tailscale 200, dan schema/counts production.
5. **Uji pembayaran QRIS production nyata** (setelah QRIS ACTIVE dan user
   setuju nominal): buat pesanan meja kecil, user membayar dengan aplikasi QRIS,
   verifikasi webhook `processed`, order `queued`, attempt `paid`, audit
   `table_order_qris_confirmed`. Jangan hapus bukti transaksi nyata tanpa
   persetujuan user.
6. **Catat bukti & update** `AIMEMORY.md`, `Docs/HANDOFF.md`,
   `Docs/doku-checkout.md`, README §status.

## 6. Rollback

- Hentikan stack production (termasuk cloudflared production):
  ```sh
  docker compose --env-file .env.production -p tentang-kopi-prod \
    -f docker-compose.yml -f docker-compose.prod.yml --profile tunnel down
  ```
  (`down` tanpa `-v`; volume/DB production tetap ada.)
- Nyalakan kembali cloudflared sandbox:
  ```sh
  docker compose --env-file .env -f docker-compose.yml --profile tunnel up -d cloudflared
  ```
  Host production kembali ke stack sandbox (mode staging); sandbox tetap
  Tailscale-only (Caddyfile.sandbox).
- Jangan menghapus volume production saat rollback; data production disimpan
  untuk investigasi.

## 7. Setelah cutover

- Hapus public hostname `sandbox.tentangkopibytren.web.id` dari Cloudflare
  Tunnel (dashboard) dan/atau DNS; saat ini host itu sudah ditolak 404 oleh
  Caddy sandbox.
- Aktifkan backup off-site (`RCLONE_REMOTE` + `secrets/rclone.conf`) sebelum
  menerima transaksi production nyata; saat ini backup hanya lokal dan user
  memilih menunda off-site. Email masih `disabled`.
- Pertimbangkan rotasi password admin production setelah serah terima; admin
  production saat ini adalah clone dari sandbox (password di
  `deploy/secrets/admin-password`).
- Sidecar Tailscale memakai state volume `ts_state`; auth key sekali pakai
  sudah dikonsumsi dan dapat dihapus dari `.env`. Bila volume state hilang,
  buat auth key baru di Tailscale admin user lalu jalankan ulang
  `tailscale-sandbox.sh`.
