# Handoff Operator — Tentang Kopi by TREN

Dokumen ini menjelaskan cara menjalankan, mendiagnosis, dan memulihkan sistem.
Spesifikasi lengkap ada di AIMEMORY.md dan openapi/openapi.yaml.

## 1. Status fase

| Fase | Status        | Catatan                                                                                                       |
| ---- | ------------- | ------------------------------------------------------------------------------------------------------------- |
| 0–11 | Selesai       | Baseline, kontrak, DB, katalog, reservasi, worker, DOKU adapter, pembayaran, pelanggan, staf, email, performa |
| 12   | Berjalan      | VPS + Cloudflare Tunnel + Caddy; smoke; backup lokal manual (off-site belum aktif)                              |
| 13   | **Sebagian**  | Sandbox E2E reservasi + pesanan meja lulus (schema v13, image 20261226-6e86956); QRIS production masih UPDATING; cutover belum dilakukan |
| 14   | Selesai       | Dokumen handoff ini                                                                                           |

## 2. Yang dibutuhkan sebelum go-live

- VPS, DNS, akses SSH, Cloudflare Tunnel; jangan buka port 80/443 di host.
- DOKU Production: layanan QRIS aktif, Client ID + Secret Key production,
  `DOKU_BASE_URL=https://api.doku.com`, notification URL terdaftar, dan
  `PAYMENT_MODE=production`.
- Sandbox DOKU: Client ID + Secret Key sandbox, QRIS aktif, `PAYMENT_MODE=sandbox`.
- Tujuan backup off-site (rclone remote) dan passphrase backup; jangan go-live
  tanpa backup off-site.
- Resend API key + alamat pengirim terverifikasi + email staf (bila email aktif).
- Keputusan jam operasional/harga final dari pemilik bisnis.

## 3. Lingkungan

Variabel penting (template: `deploy/.env.example`, lokal: `backend/.env.example`):

| Variabel                 | Arti                                                        |
| ------------------------ | ----------------------------------------------------------- |
| `APP_ENV`                | `development` atau `production`; produksi menolak mode mock |
| `DATABASE_URL`           | PostgreSQL; password wajib di produksi                      |
| `PAYMENT_MODE`           | `mock` (development/test), `sandbox`, atau `production`     |
| `PUBLIC_BASE_URL`        | origin publik untuk callback/override notification dan return URL pesanan meja `/meja/<token>?v=status` |
| `PAYMENT_RETURN_URL`     | halaman kembali setelah Checkout (`/meeting-room/reservasi`)|
| `ALLOWED_ORIGINS`        | origin dashboard tambahan di belakang proxy                 |
| `DOKU_CLIENT_ID`         | Client ID DOKU Checkout (sandbox/production)                |
| `DOKU_SECRET_KEY`        | Secret Key DOKU Checkout; jangan pernah commit              |
| `DOKU_BASE_URL`          | `https://api-sandbox.doku.com` atau `https://api.doku.com`  |
| `EMAIL_PROVIDER`         | `disabled`, `capture`, atau `resend`                        |
| `STAFF_EMAIL`            | penerima alert staf                                         |
| `BACKUP_PASSPHRASE_FILE` | lokasi file passphrase backup (secret)                      |
| `RCLONE_REMOTE`          | tujuan off-site wajib                                       |

Rahasia tidak masuk Git: `deploy/.env`, `deploy/secrets/*` di-ignore.

## 4. Alur data

1. Tamu membuka wizard; frontend meminta ketersediaan dan quote ke API.
2. Quote dihitung server dari katalog/paket; harga klien tidak dipercaya.
3. Reservasi dibuat dalam transaksi: klaim slot (`EXCLUDE`), quote hangus,
   payment attempt, job `payment_generate`.
4. Worker memanggil DOKU Checkout, menyimpan `checkout_url`; browser membuka
   halaman pembayaran DOKU. Setelah bayar, pelanggan kembali ke halaman reservasi.
5. Webhook/rekonsiliasi menulis bukti; konfirmasi + notifikasi email terjadi
   dalam satu transaksi. Slot tidak tersedia saat pembayaran masuk →
   `payment_review` + alert staf.
6. Dashboard staf memakai cookie HttpOnly `tk_admin`, CSRF, dan audit.

## 5. Menjalankan lokal

```bash
scripts/dev-db.sh start
cd backend
export DATABASE_URL="$(scripts/dev-db.sh url)" GOTOOLCHAIN=go1.25.7
go run ./cmd/migrate up && go run ./cmd/seed
ADMIN_PASSWORD='rahasia-staf-123' go run ./cmd/admin create --email staf@toko.id
go run ./cmd/api & go run ./cmd/worker &
cd .. && BACKEND_URL=http://127.0.0.1:8080 npm run dev
```

## 6. Referensi API

Kontrak lengkap: `openapi/openapi.yaml` (28 path, 30 operasi, 57 skema),
tipe frontend di `src/lib/api-types.ts` (`npm run api:types`).

Konvensi:

- Cookie tamu `tk_guest` (HttpOnly) + header `X-CSRF-Token` untuk mutasi.
- Cookie staf `tk_admin`, sesi 8 jam absolut/30 menit idle, CSRF wajib.
- Mutasi reservasi memakai `Idempotency-Key`; retry dengan key sama tidak
  menggandakan reservasi.
- Error selalu `{"error":{"code","message","fields?","requestId"}}`.
- Status pembayaran (attempt): `queued`, `creating`, `pending`, `unknown`,
  `paid`, `failed`, `expired`; status reservasi: `awaiting_payment`,
  `confirmed`, `payment_review`, `expired`, `cancelled`, `payment_failed`.

Endpoint operasional:

- `GET /healthz` — liveness tanpa DB.
- `GET /metrics` — internal saja (Caddy mengembalikan 404 publik).
- `POST /v1/payments/doku/notification` — callback bertanda tangan.

## 7. Tugas harian staf

- Buka `/admin`: reservasi hari ini, telaah pembayaran, blokir jadwal,
  email gagal.
- Konfirmasi telaah hanya jika bukti `paid` ada dan slot berhasil diambil.
- Refund dicatat manual dengan referensi eksternal; sistem tidak mentransfer.
- Resend email menaikkan delivery intent dan tercatat di audit.

## 8. Diagnosis

| Gejala                                           | Periksa                                            | Tindakan                                                  |
| ------------------------------------------------ | -------------------------------------------------- | --------------------------------------------------------- |
| Tombol/URL pembayaran tidak muncul               | job `payment_generate` queued/failed, log worker, `checkout_url` | pastikan worker hidup; cek DOKU Checkout/waktu; rekonsiliasi |
| Pembayaran sukses tapi reservasi belum confirmed | `payment_events`, `payment_attempts.status`, inbox | jalankan rekonsiliasi dari dashboard                      |
| Slot bentrok saat pembayaran                     | status `payment_review`                            | hubungi tamu; refund/batalkan; audit wajib                |
| Email tidak terkirim                             | `notifications.status/last_error`, provider        | perbaiki kredensial; tombol resend                        |
| Worker mati                                      | `kopi_worker_heartbeat_age_seconds` > 120          | restart worker; job lease pulih otomatis                  |
| DB penuh/lambat                                  | `kopi_db_pool_connections`, query lambat           | lihat Docs/performance.md; jangan naikkan pool tanpa ukur |
| Restore                                          | file `.enc` + passphrase                           | `deploy/restore.sh FILE TARGET`; verifikasi jumlah baris  |

Log JSON dari API/worker memuat `request_id`; jangan pernah mencatat token,
rahasia, atau isi QR.

## 9. Bukti pengujian

### 26 Desember 2026 — Persiapan wiring production + Tailscale sandbox (cutover menunggu QRIS)

- **Arsitektur disetujui user:** 2 stack terpisah — production baru
  (`tentang-kopi-prod`) dan sandbox lama (`tentang-kopi`) yang hanya diakses
  lewat Tailscale; production menyalin config + 10 meja + admin tanpa transaksi
  uji.
- **Production siap internal:** image
  `kopi-backend/kopi-web:20261226-prod-6e86956`, env `.env.production`
  (domain/URL production, `PAYMENT_MODE=production`, DOKU production cocok
  dengan secrets, token Cloudflare disalin, password DB baru), DB
  `tentang-kopi-prod_pgdata` schema v13 dengan 1 admin, 10 meja, 77 menu,
  2 paket, 11 opsi, 1 resource, 1 site_settings, dan **0 transaksi/reservasi/
  payment/audit/inbox**. Pratinjau internal (proxy loopback 18081, tanpa
  cloudflared) lulus: health 200, host sandbox 404, metrics 404, webhook 401,
  meja 200, `payment.qris=true`.
- **Tailscale sandbox aktif via sidecar:** owner `eightgpt8080@gmail.com` sedang
  tidur sehingga Serve di tailnet pemilik tidak bisa diaktifkan; solusinya
  sidecar `tailscale/tailscale:v1.106.6` (`kopi-sandbox`, `100.95.238.32`) di
  tailnet user `akbarrudinkr@gmail.com` (suffix `tail68324b.ts.net`) dengan
  Serve ke `http://proxy:80`. Node `trenserver`/SSH di tailnet lama tidak
  diubah. Auth key sekali pakai sudah dikonsumsi dan dihapus dari `.env`/
  secrets/backup; sidecar memakai volume `ts_state` dan sudah diuji restart
  tanpa auth key.
- **Akses sandbox:** `https://kopi-sandbox.tail68324b.ts.net` lulus dari laptop
  (health/meja/API 200, browser tanpa error); `Caddyfile.sandbox` +
  `docker-compose.sandbox-restrict.yml` membuat host publik
  `sandbox.tentangkopibytren.web.id` ditolak **404**. URL sandbox
  (`PUBLIC_BASE_URL`, `PAYMENT_RETURN_URL`, `ALLOWED_ORIGINS`) menunjuk ke URL
  Tailscale; DOKU sandbox memakai rekonsiliasi karena webhook tidak bisa
  menjangkau URL tailnet. Domain production masih menyajikan staging (200).
- **Data sandbox utuh:** 10 meja, 4 reservasi, 1 order Taya, 4 attempt.
- **Preflight cutover:** `deploy/preflight-cutover.sh` lulus untuk DB
  production bersih, image, container, sidecar Tailscale, Serve, host-guard
  sandbox 404; **satu-satunya gate tersisa adalah QRIS production** (probe
  Checkout 20:0x WIB masih `400 PAYMENT CHANNEL IS INACTIVE`).
- **Belum / gate:** QRIS production masih `UPDATING`; cloudflared production
  belum dijalankan; cutover publik + uji QRIS production nyata belum dilakukan.
  Backup: `/home/serverops/backups/doku-checkout-20261226-prodprep`
  (`prep-state.txt`, dump, env, verifikasi). Runbook:
  `Docs/DEPLOY-PRODUCTION.md`; verifikasi: `deploy/verify-prod.sh`.

### 26 Desember 2026 — QRIS DOKU pesanan meja (staging sandbox)

- Backup pre-deploy: `/home/serverops/backups/doku-checkout-20261226-185750-tableorder-predeploy`
  (DB, env, secrets, status image/git). Baseline data pengguna: 10 meja,
  4 reservasi, 1 order kasir (`Taya`, Rp32.000).
- Deploy staging `6e86956` → image `kopi-backend/kopi-web:20261226-6e86956`,
  schema **v13**, smoke publik lulus; data pengguna utuh.
- E2E order `002` (Meja 01, Rp21.500, `PAY-TO-20261226-002`): Checkout
  QRIS-only DOKU → QRIS Simulator sandbox `TW20261226191433049921` → webhook
  `processed` → attempt `paid`, order `queued`, `paid_by=doku`, audit
  `table_order_qris_confirmed`.
- E2E order `003` (`PAY-TO-20261226-003`): alur UI penuh di Chrome asli →
  simulator `TW20261226191609043996` → pelanggan otomatis kembali ke
  `/meja/<token>?v=status` dan melihat “Pesananmu sudah masuk.”, “Lunas · QRIS”,
  “Lunas lewat QRIS DOKU.” tanpa error console.
- Setelah dump post-E2E, hanya order/attempt/event/audit/inbox/job uji
  `002`/`003` dihapus dengan ID eksplisit; counter harian dikembalikan ke 1.
  Verifikasi pasca-cleanup: 10 meja, 4 reservasi, 1 order (`Taya`), 4 attempt
  reservasi, 1 admin, 77 menu, inbox 0. Bukti di folder backup:
  `e2e-evidence-preliminary.txt`, `e2e-cleanup-verification.txt`, screenshot
  `full-01-pay.png`–`full-05-status-paid.png`.
- Test backend: `go test ./...` dan `go vet ./...` lulus; test baru untuk
  generate/webhook/duplikat, rekonsiliasi, expiry + pembayaran telat, kegagalan
  terminal + fallback kasir, DTO/refresh/CSRF/isolasi sesi. Frontend:
  `api:types:check`, `typecheck`, `lint`, unit 34/34, `build` lulus; UI mock
  Playwright (termasuk admin Cek QRIS DOKU) lulus.
- Belum: login admin live (kredensial tidak tersedia), `tests/order-flow.mjs`
  terhadap stack nyata, transaksi QRIS production (channel production belum
  aktif), cutover production.

### 24 Desember 2026 — DOKU Checkout QRIS (staging sandbox)

- Backend `go test -count=1 -p 1 ./...` hijau; `go vet ./...` bersih.
- Frontend `api:types:check`, `typecheck`, `lint`, `npm test` (31/31), dan `build`
  lulus; `format:check` masih gagal baseline line-ending CRLF repo, bukan error isi.
- Deploy staging: image `20261224-503f78e`, schema v12, smoke publik lulus,
  webhook tanpa signature 401, `/metrics` 404.
- E2E sandbox: reservasi `TK-1224-KA5` → halaman DOKU Checkout QRIS-only
  (`PAY-TK-1224-KA5`, Rp500.000) → QRIS Simulator (referensi
  `TW20261224210013015331`) → webhook `processed` → reservasi `confirmed` dan
  attempt `paid` pada 21:00:13 WIB. Audit `payment_confirmed`; 2 notifikasi
  dibuat dalam status `disabled` (email belum aktif); klaim slot tetap aktif.
- `GO TO MERCHANT` kembali ke `/meeting-room/reservasi`; tiket confirmed dan QR
  check-in `Kode check-in TK-1224-KA5` tampil.
- Kesiapan cutover: domain production di-route (`/healthz` 200); Secret Key
  production tervalidasi via CheckStatus; probe Checkout production menjawab
  `PAYMENT CHANNEL IS INACTIVE`; DB staging dibersihkan (seed/admin utuh); backup
  pre-cutover di `/home/serverops/backups/doku-checkout-20261224-precutover`;
  `.env` production pending + dry-run preflight lulus 0 error.
- Belum: transaksi QRIS production (channel belum aktif), live QRIS test, backup
  off-site, dan email production.

### 3 November 2026 — baseline

- `go test ./...` hijau; `go vet` bersih.
- Frontend `typecheck`, `lint`, `format:check`, `build` hijau.
- E2E reservasi: mock + PostgreSQL, kode `TK-1103-4V3` confirmed/paid,
  2 notifikasi queued.
- E2E staf: login → daftar → detail → blokir → telaah/email → logout.
- Email capture: 2 email (pelanggan+staf) accepted dengan provider id.
- Beban lokal 50 rps: p99 9,6 ms, 0 error; 200 rps: p99 8,7 ms.
- Restore drill 100.136 reservasi: backup 1,7 dtk, restore 3,5 dtk, identik.

## 10. Batasan dan risiko

- **Verifikasi pembayaran:** status DOKU sandbox/production harus mengikuti bukti
  di `Docs/plans/2026-12-24-doku-checkout-qris.md`; jangan klaim verified tanpa bukti.
- Production belum aktif: QRIS production masih `UPDATING` (diajukan 24 Des 2026
  20:25 WIB) dan probe Checkout production menjawab `PAYMENT CHANNEL IS INACTIVE`.
  Domain production sudah di-route, kredensial production tervalidasi (CheckStatus
  404 `data_not_found`), DB staging sudah bersih, dan backup pre-cutover tersedia.
  Production domain sementara menyajikan staging sandbox. Backup off-site belum
  aktif (user memilih backup lokal) dan email masih `disabled`.
- QRIS pesanan meja sudah aktif di staging sandbox (schema v13); transaksi
  production untuk reservasi maupun pesanan meja belum diuji karena layanan QRIS
  production masih belum aktif. QRIS statis legacy hanya untuk baris lama.
- Persiapan wiring production (2 stack + Tailscale sandbox) selesai 26 Des 2026;
  sandbox kini hanya lewat Tailscale sidecar (`https://kopi-sandbox.tail68324b.ts.net`)
  dan host publik sandbox ditolak 404. Domain production masih menyajikan
  staging; cutover publik belum dilakukan karena QRIS production masih
  `UPDATING`/`PAYMENT CHANNEL IS INACTIVE`.
- VPS + Cloudflare Tunnel sudah berjalan, tetapi backup off-site (`RCLONE_REMOTE`)
  belum aktif; aktifkan sebelum go-live production.
- Tanpa HA; satu VPS. RPO target 1 jam, RTO 2 jam.
- Image belum dipin digest immutable.
- Tidak ada rate limit HTTP; uji 200 rps lokal tidak menggantikan uji VPS.
- WhatsApp, CMS, dan refund otomatis di luar cakupan.

## 11. Serah terima

1. Isi kredensial dan jalankan deployment sesuai Docs/DEPLOY.md.
2. Jalankan smoke + restore drill di VPS; simpan bukti.
3. Setelah QRIS production ACTIVE: siapkan domain production + route Cloudflare,
   kredensial production, dan backup off-site; jalankan cutover sesuai
   `Docs/plans/2026-12-24-doku-checkout-qris.md` §7.3 lalu uji transaksi production
   kecil.
4. Perbarui AIMEMORY.md setiap perubahan status.
