# Deployment Production — 2 Stack (Production + Sandbox Tailscale)

Dokumen ini melengkapi `Docs/DEPLOY-CLOUDFLARE.md` untuk wiring production
Tentang Kopi per 26 Desember 2026. Status implementasi ada di
`Docs/plans/2026-12-24-doku-checkout-qris.md` §14 dan `AIMEMORY.md`.

## 1. Arsitektur

| Stack | Compose project | Env | Data | Akses |
| --- | --- | --- | --- | --- |
| Production | `tentang-kopi-prod` | `deploy/.env.production` | DB production (`tentang-kopi-prod_pgdata`) | publik `https://tentangkopibytren.web.id` lewat Cloudflare Tunnel |
| Sandbox | `tentang-kopi` | `deploy/.env` | DB sandbox lama (`tentang-kopi_pgdata`) | hanya tailnet: `https://trenserver.tail5b64a2.ts.net` (Tailscale Serve) |

- Hanya **satu** cloudflared yang boleh aktif dengan token tunnel yang sama:
  saat cutover, cloudflared sandbox dihentikan dan cloudflared production
  dijalankan.
- `Caddyfile.prod` hanya menerima Host domain production; Host sandbox yang
  masih diarahkan tunnel akan mendapat 404. DNS/route sandbox publik sebaiknya
  dihapus dari Cloudflare setelah cutover.
- Sandbox hanya berjalan di Tailscale Serve; cloudflared sandbox tidak
  dijalankan saat cutover.
- `payment_attempts` sudah polymorphic (reservasi + pesanan meja) pada schema
  v13; kedua stack memakai image yang sama (`20261226-6e86956`) dengan env
  berbeda.

## 2. File dan perintah

- `deploy/deploy-prod.sh` — wrapper production: `.env.production`, project
  `tentang-kopi-prod`, override `docker-compose.prod.yml`.
- `deploy/deploy.sh` / `deploy/preflight.sh` — menerima `ENV_FILE`,
  `COMPOSE_PROJECT`, `COMPOSE_OVERRIDE` (default tetap `.env`/sandbox).
- `deploy/tailscale-sandbox.sh` — publikasi proxy sandbox ke
  `127.0.0.1:18080` dan Tailscale Serve HTTPS.
- `deploy/docker-compose.sandbox-tailscale.yml` — port loopback proxy sandbox.
- `deploy/docker-compose.prod.yml` — env_file production + `Caddyfile.prod`.
- `deploy/Caddyfile.prod` — host-guard production.

Perintah penting (dari `/home/serverops/Tentang-Kopi-by-Tren/deploy`):

```sh
# Deploy production penuh (preflight, build, migrasi, seed, cloudflared, smoke)
sh deploy-prod.sh

# Pratinjau production tanpa cloudflared (internal loopback 18081)
sh tailscale-sandbox.sh   # hanya untuk sandbox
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
  payment attempt, inbox 0. Proxy sandbox dipublikasikan di
  `127.0.0.1:18080`; ALLOWED_ORIGINS sandbox ditambah URL Tailscale.
- Backup persiapan: `/home/serverops/backups/doku-checkout-20261226-prodprep`
  (dump sandbox, env sandbox/production, cleanup SQL, verifikasi).
- **Belum:** aktivasi Tailscale Serve dan QRIS production (masih
  `UPDATING`/`PAYMENT CHANNEL IS INACTIVE`). Cloudflared production belum
  dijalankan; domain publik masih menyajikan staging.
- **Catatan tailnet:** `trenserver` dimiliki tailnet `eightgpt8080@gmail.com`
  (tailnet ID `TLz8ZbMvCk11CNTRL`), sedangkan laptop user ada di tailnet
  `akbarrudinkr@gmail.com` dan melihat `trenserver` sebagai shared machine.
  Serve harus diaktifkan di tailnet **pemilik** `trenserver`
  (`eightgpt8080@gmail.com`); MagicDNS `trenserver.tail5b64a2.ts.net` resolve
  ke `100.91.143.101` dari laptop.

## 4. Gate cutover

Jalankan preflight read-only sebelum cutover:

```sh
sh preflight-cutover.sh
```

Skrip memeriksa file/env production, image production, DB production bersih,
DB sandbox, container cloudflared, Tailscale Serve + health sandbox, dan
menjalankan probe QRIS production (order Rp1.000 tidak dibayar). Gate:

1. **QRIS production ACTIVE:** probe Checkout production harus HTTP 200 dengan
   `payment.url` (`deploy/probe-prod-checkout.py`). QRIS production masih
   `UPDATING` sejak 24 Des 2026 20:25 WIB.
2. **Tailscale Serve aktif:** Serve harus diaktifkan di tailnet pemilik
   `trenserver` (`eightgpt8080@gmail.com`); `tailscale serve status` harus
   menampilkan target `http://127.0.0.1:18080` dan health MagicDNS 200.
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
   - dump sandbox → restore ke DB production → `cleanup-production.sql`.
3. **Aktifkan Tailscale sandbox** (bila belum): `sh tailscale-sandbox.sh`;
   uji `curl https://trenserver.tail5b64a2.ts.net/healthz` dari laptop tailnet.
4. **Ganti URL sandbox ke Tailscale** di `deploy/.env`:
   - `PUBLIC_BASE_URL=https://trenserver.tail5b64a2.ts.net`
   - `PAYMENT_RETURN_URL=https://trenserver.tail5b64a2.ts.net/meeting-room/reservasi`
   - `ALLOWED_ORIGINS` memuat URL Tailscale.
   - Catatan: DOKU sandbox tidak dapat mengirim webhook ke URL tailnet;
     konfirmasi sandbox memakai rekonsiliasi/“Periksa status pembayaran”.
5. **Hentikan cloudflared sandbox**, lalu jalankan production:
   ```sh
   docker compose --env-file .env -f docker-compose.yml stop cloudflared
   sh deploy-prod.sh
   ```
   `deploy-prod.sh` build, migrasi, seed, menyalakan cloudflared production,
   dan smoke production. Hanya satu cloudflared yang boleh hidup.
6. **Verifikasi production:**
   ```sh
   TABLE_TOKEN=<token-meja> CHECK_DB=1 sh verify-prod.sh
   ```
   Skrip memeriksa: production `/healthz` 200, `/metrics` 404, webhook tanpa
   signature 401, `/meja/<token>` 200, `payment.qris=true`, host sandbox publik
   404, sandbox Tailscale 200, dan schema/counts production. Manual:
   `https://tentangkopibytren.web.id/healthz` 200;
   `https://sandbox.tentangkopibytren.web.id/healthz` 404; sandbox hanya lewat
   Tailscale.
7. **Uji pembayaran QRIS production nyata** (setelah QRIS ACTIVE dan user
   setuju nominal): buat pesanan meja kecil, user membayar dengan aplikasi QRIS,
   verifikasi webhook `processed`, order `queued`, attempt `paid`, audit
   `table_order_qris_confirmed`. Jangan hapus bukti transaksi nyata tanpa
   persetujuan user.
8. **Catat bukti & update** `AIMEMORY.md`, `Docs/HANDOFF.md`,
   `Docs/doku-checkout.md`, README §status.

## 6. Rollback

- Hentikan stack production (termasuk cloudflared production):
  ```sh
  docker compose --env-file .env.production -p tentang-kopi-prod \
    -f docker-compose.yml -f docker-compose.prod.yml --profile tunnel down
  ```
  (`down` tanpa `-v`; volume/DB production tetap ada.)
- Kembalikan `deploy/.env` sandbox dari backup, nyalakan cloudflared sandbox:
  ```sh
  docker compose --env-file .env -f docker-compose.yml --profile tunnel up -d
  ```
- Tailscale sandbox tetap dapat dipakai; bila perlu `tailscale serve reset`.
- Jangan menghapus volume production saat rollback; data production disimpan
  untuk investigasi.

## 7. Setelah cutover

- Hapus public hostname `sandbox.tentangkopibytren.web.id` dari Cloudflare
  Tunnel (dashboard) dan/atau DNS; sandbox hanya lewat Tailscale.
- Aktifkan backup off-site (`RCLONE_REMOTE` + `secrets/rclone.conf`) sebelum
  menerima transaksi production nyata; saat ini backup hanya lokal dan user
  memilih menunda off-site. Email masih `disabled`.
- Pertimbangkan rotasi password admin production setelah serah terima; admin
  production saat ini adalah clone dari sandbox (password di
  `deploy/secrets/admin-password`).
