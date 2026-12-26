# Tentang Kopi by TREN

Situs kedai kopi di Tangerang Selatan sekaligus sistem reservasi meeting room
(DOKU Checkout QRIS) dan pemesanan dari meja (scan QR, DOKU Checkout QRIS atau kasir) berbasis
PostgreSQL.
Frontend Next.js membaca data dari backend Go: harga, ketersediaan, status
pembayaran, dan QR check-in tiket berasal dari server.

**Status rilis:** implementasi DOKU Checkout QRIS selesai dan E2E sandbox lulus
pada 24 Desember 2026 untuk reservasi (`TK-1224-KA5` confirmed/paid, webhook,
tiket + QR check-in) dan pada 26 Desember 2026 untuk **pesanan dari meja**
(order uji `002`/`003`, invoice `PAY-TO-20261226-002/003`, QRIS Simulator,
webhook, status `queued`/`Lunas · QRIS`; data uji dibersihkan setelah backup).
Staging berjalan dengan image `20261226-6e86956` dan schema v13. Sandbox kini
hanya dapat diakses lewat Tailscale (`https://kopi-sandbox.tail68324b.ts.net`);
host publik `sandbox.tentangkopibytren.web.id` ditolak 404. Domain production
`tentangkopibytren.web.id` sudah di-route, kredensial production sudah
tervalidasi, backup pre-cutover tersedia. **Cutover production belum
dilakukan** karena layanan QRIS production masih `UPDATING` (probe Checkout
production: `PAYMENT CHANNEL IS INACTIVE`); production domain sementara
menyajikan staging mode sandbox. Bukti dan sisa langkah ada di
[Docs/plans/2026-12-24-doku-checkout-qris.md](Docs/plans/2026-12-24-doku-checkout-qris.md).

## Daftar isi

- [Ringkasan fitur](#ringkasan-fitur)
- [Alur reservasi dan pembayaran](#alur-reservasi-dan-pembayaran)
- [Dashboard staf](#dashboard-staf)
- [Notifikasi email](#notifikasi-email)
- [Keamanan dan konsistensi data](#keamanan-dan-konsistensi-data)
- [API](#api)
- [Operasional dan deployment](#operasional-dan-deployment)
- [Menjalankan lokal](#menjalankan-lokal)
- [Pengujian](#pengujian)
- [Struktur repositori](#struktur-repositori)
- [Status fase dan batasan](#status-fase-dan-batasan)

## Ringkasan fitur

### Situs publik

- Beranda, Menu, Tentang, Galeri Kopi, Kontak, dan Meeting Room.
- Katalog menu dan data lokasi dibaca dari API Go, bukan salinan statis di
  frontend.
- Tampilan responsif, hero/cangkah 3D yang sudah ada dipertahankan, dukungan
  reduced motion dan fallback tanpa WebGL.
- Metadata noindex untuk prototipe; tidak ada CMS atau checkout umum.

### Reservasi meeting room

- Wizard empat langkah: pilih jadwal → isi detail → tinjau harga → QR/tiket.
- Ketersediaan per slot dihitung dari klaim aktif dan blokir staf.
- Jendela pemesanan: besok sampai 60 hari ke depan, zona Asia/Jakarta.
- Satu paket rilis ini: **Meeting Room 2 Jam**; jam mulai harus bulat dan
  reservasi selesai sebelum jam tutup hari itu.
- Harga dihitung server: paket, minuman, plakat, dan tambahan tervalidasi.
  Frontend tidak pernah mengirim atau menentukan total.
- Quote berlaku **2 menit**, menyimpan snapshot paket dan revisi konfigurasi.
- Reservasi memakai **Idempotency-Key**; retry tidak menggandakan data.
- Satu sesi tamu hanya boleh punya satu reservasi belum dibayar (constraint DB).
- Slot dikunci dengan constraint eksklusif PostgreSQL; 50 permintaan bersamaan
  pada satu slot menghasilkan tepat satu pemenang.
- Jadwal diperbarui otomatis setiap 30 detik. Slot baru dikunci saat pembayaran
  dimulai; bila sudah diambil orang lain, server menawarkan waktu lain.
- Batas pembayaran **15 menit** (+2 menit grace); worker menandai reservasi
  kedaluwarsa dan melepas klaim.
- Tiket berisi kode, jadwal, status, dan QR; halaman memantau status dan dapat
  meminta refresh QR.

### Pesan dari meja (scan QR)

- Tiap meja punya QR berisi token acak (`/meja/<token>`). Nomor meja tidak ada
  di tautan; staf bisa mencetak ulang atau mengganti QR kapan saja.
- Pelanggan memilih menu, sajian, tambahan, dan catatan, lalu membayar dengan
  **QRIS lewat DOKU Checkout** atau **di kasir**. Barista baru membuat pesanan
  setelah pembayaran terkonfirmasi.
- Pesanan QRIS baru membuat payment attempt DOKU dan job `payment_generate`;
  worker menyiapkan halaman **DOKU Checkout QRIS-only**. Pelanggan membuka
  tombol **Buka halaman pembayaran QRIS**, membayar di halaman DOKU, lalu
  kembali ke halaman status meja. Webhook (atau rekonsiliasi) menandai lunas
  dan pesanan otomatis masuk antrean barista. Pelanggan tidak mengetik nominal
  atau menekan "Saya sudah bayar" untuk pesanan baru.
- Tombol **Periksa status pembayaran** mengantrekan rekonsiliasi status ke
  DOKU tanpa membuat order kedua. Pembayaran yang masuk terlambat atau
  nominalnya tidak cocok masuk `payment_review` untuk diputuskan kasir.
- Kasir tetap punya fallback manual **Uang masuk** di `/admin/pesanan` bila
  webhook/rekonsiliasi belum mencatat pembayaran DOKU. **Belum masuk** hanya
  untuk QRIS statis legacy; pembayaran DOKU yang sudah tercatat tidak dapat
  dikembalikan ke belum bayar dari layar staf.
- QRIS statis kafe (`ORDER_QRIS_PAYLOAD`) **tidak dipakai untuk pesanan baru**.
  Baris lama dengan provider `static` tetap didukung (pelanggan mengetik
  nominal, menekan "Saya sudah bayar", lalu kasir mencocokkan di jalur **Cek
  QRIS**). Server dengan DOKU aktif selalu memakai provider `doku`.
- Total dihitung server dari katalog, tanpa pajak atau service charge. Total
  yang berbeda dari yang dilihat pelanggan ditolak (`price_changed`).
- Pesanan hanya diterima pada jam buka; paling banyak 3 pesanan belum dibayar
  per sesi, satu QRIS belum lunas per sesi, dan 12 pesanan per meja per 10
  menit.
- Pesanan QRIS yang tidak dibayar berakhir setelah **30 menit** (mengikuti batas
  bayar DOKU). Pesanan kasir yang tidak dibayar berakhir setelah **180 menit**.
  Pembayaran DOKU yang masuk setelah pesanan berakhir masuk `payment_review`.
- Layar staf: `/admin/pesanan` (jalur Cek QRIS termasuk fallback DOKU, lalu
  Masuk → Dibuat → Diantar, bunyi, riwayat, pencatatan pengembalian uang) dan
  `/admin/meja` (tambah meja, cetak QR).
- Env: `TABLE_ORDERING_ENABLED`, `ORDER_PAYMENT_MINUTES`,
  `ORDER_CASHIER_TTL_MINUTES`, `PUBLIC_BASE_URL` (return URL
  `/meja/<token>?v=status`). `ORDER_QRIS_PAYLOAD` hanya untuk fallback QRIS
  statis legacy dan tidak memengaruhi pesanan baru saat DOKU aktif.

### Pembayaran QRIS

- Reservasi dan pesanan dari meja memakai **DOKU Checkout API**
  (`POST /checkout/v1/payment`) dengan `payment_method_types: ["QRIS"]`.
  Pelanggan diarahkan ke halaman Checkout DOKU; QR ditampilkan oleh DOKU, bukan
  dirender di aplikasi.
- Auth Checkout: Client ID + Secret Key dan signature HMAC-SHA256 non-SNAP.
  QRIS Direct (B2B token RSA, generate/query SNAP) sudah tidak dipakai.
- Backend menyimpan `checkout_url`, `payment_product`, Request-Id, body persis,
  dan expiry pada `payment_attempts`; URL dirender sebagai tombol menuju DOKU.
  Satu tabel attempt melayani reservasi (`reservation_id`) dan pesanan meja
  (`table_order_id`, migrasi `000013`); invoice reservasi `PAY-<kode>` dan
  pesanan meja `PAY-TO-YYYYMMDD-NNN`.
- Callback menggunakan path tetap `/v1/payments/doku/notification`; signature
  diverifikasi sebelum parsing. Hanya `transaction.status=SUCCESS` yang dapat
  mengubah state finansial.
- Hasil ambigu dari provider ditandai `unknown`, tidak dianggap sukses.
- Webhook masuk ke inbox idempoten; event ganda/balapan menghasilkan satu
  keputusan.
- Rekonsiliasi manual dan otomatis tersedia; pembayaran telat saat slot/meja
  sudah tidak aktif masuk ke `payment_review` untuk diputuskan staf.
- Mode `mock` hanya untuk development/test dan tidak pernah aktif di produksi.
- QR check-in pada tiket tetap ada; ini bukan QR pembayaran. Lihat
  [Docs/doku-checkout.md](Docs/doku-checkout.md) dan
  [ADR 0001](Docs/adr/0001-doku-checkout-qris.md).

### Dashboard staf

- Login tanpa pendaftaran publik; akun dibuat lewat CLI operator.
- Kata sandi Argon2id (parameter eksplisit, verifikasi constant-time).
- Sesi cookie `tk_admin` HttpOnly, SameSite=Lax, Secure di produksi; idle 30
  menit dan absolut 8 jam.
- CSRF untuk semua mutasi, rotasi token pada sesi, same-origin + allowlist
  origin untuk reverse proxy.
- Rate limit login 5 kegagalan per 5 menit per IP+email.
- Daftar reservasi dengan filter tanggal/status dan cursor pagination.
- Detail reservasi: data tamu, item, bukti pembayaran, dan jejak audit.
- Aksi staf:
  - batalkan reservasi (alasan + versi, melepas klaim, membuat tugas refund
    bila sudah dibayar);
  - konfirmasi pembayaran telaah (wajib bukti sukses terverifikasi dan slot
    berhasil diambil ulang);
  - minta rekonsiliasi;
  - buat/hapus blokir jadwal;
  - catat refund manual dengan batas akumulasi;
  - kirim ulang email gagal.
- Semua mutasi menulis `audit_log` (aktor, alasan, sebelum/sesudah) dalam
  transaksi yang sama.
- User interface: `/admin`, `/admin/login`, `/admin/reservations/[id]`,
  `/admin/blocks`, `/admin/reviews`, `/admin/emails`, `/admin/pesanan`,
  `/admin/meja`.

### Notifikasi email

- Email dibuat dari snapshot reservasi yang sudah commit, bukan dari request
  browser.
- Template v1: struk pelanggan, alert staf reservasi baru, alert telaah
  pembayaran, dan tugas refund.
- Pengiriman lewat job durabel; kegagalan email tidak mengubah status
  pembayaran atau reservasi.
- Provider: `capture` (file JSON untuk lokal/test) dan `resend`; `disabled`
  menandai notifikasi tanpa retry tanpa akhir.
- Idempotency key stabil per notifikasi + delivery intent; retry otomatis tidak
  menduplikasi email, kirim ulang manual membuat intent baru.
- Status pengiriman, jumlah percobaan, provider message id, dan error terakhir
  tersimpan dan terlihat di dashboard.

### Operasional

- Migrasi SQL berversi (12 migrasi) dan seed idempoten.
- API dan worker terpisah; worker menangani pembuatan halaman Checkout,
  inbox webhook, rekonsiliasi, expiry, dan email dengan lease/heartbeat.
- Graceful shutdown, konfigurasi tervalidasi saat start, dan mode eksplisit.
- Metrik internal `/metrics` untuk pool DB, job, payment review, email gagal,
  pembayaran lewat deadline, heartbeat worker, dan umur backup.
- Aturan alert Prometheus di `deploy/alerts.yml`.
- Backup terenkripsi tiap jam, retensi 7 hari hourly/30 hari daily, wajib
  off-site; skrip restore dan smoke test tersedia.
- Deadline request API 350 ms; proxy Caddy 450 ms.

## Alur reservasi dan pembayaran

```
Browser                 API Go                    PostgreSQL / Worker              DOKU
   |  guest-session       |                              |                           |
   |--------------------->|  cookie tk_guest + CSRF      |                           |
   |  availability        |                              |                           |
   |--------------------->|  klaim aktif + blokir        |                           |
   |  quote               |                              |                           |
   |--------------------->|  harga server + snapshot     |                           |
   |  create reservation  |                              |                           |
   |--------------------->|  klaim slot (EXCLUDE)        |                           |
   |                      |  quote hangus + attempt      |                           |
   |                      |  job payment_generate ------>|  Checkout QRIS ---------->|
   |  poll status         |                              |<---- payment.url --------|
   |<-- payment.checkoutUrl                              |  simpan checkout_url      |
   |  buka halaman DOKU -------------------------------------------------------------------->|
   |  bayar QRIS di halaman DOKU                                                         |
   |                      |<---------- webhook/reconcile |<--------------------------|
   |                      |  bukti + konfirmasi + email   |                           |
   |  kembali -> tiket    |                              |                           |
```

Status reservasi: `awaiting_payment`, `confirmed`, `payment_review`,
`expired`, `cancelled`, `payment_failed`.

Status pembayaran (attempt): `queued`, `creating`, `pending`, `unknown`,
`paid`, `failed`, `expired`.

## Keamanan dan konsistensi data

- PostgreSQL adalah sumber kebenaran; tidak ada fallback in-memory.
- Harga, ketersediaan, dan status tidak pernah dipercaya dari klien.
- Klaim slot memakai `EXCLUDE USING gist` sehingga double-booking ditolak
  database, bukan hanya dicek aplikasi.
- Idempotency key disimpan dalam transaksi yang sama dengan reservasi.
- Quote dikonsumsi tepat sekali; replay mengembalikan reservasi yang sama.
- Transaksi memakai row lock/constraint; statement dan lock timeout dibatasi.
- Cookie sesi HttpOnly; token sesi hanya disimpan sebagai hash.
- CSRF wajib untuk mutasi tamu dan staf.
- Audit staf menyimpan aktor, aksi, alasan, dan perubahan.
- Metrics dan database tidak diekspos publik; Caddy mengembalikan 404 untuk
  `/metrics`.
- Rahasia tidak masuk Git; `deploy/.env` dan `deploy/secrets/*` di-ignore.

## API

- Kontrak OpenAPI 3.1: `openapi/openapi.yaml` — 42 path, 46 operasi, 81 skema.
- Tipe TypeScript dihasilkan dengan `npm run api:types`; CI dapat memeriksa
  dengan `npm run api:types:check`.
- Error konsisten: `{"error":{"code","message","fields?","requestId"}}`.

Kelompok endpoint utama:

| Area       | Endpoint                                                                                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Katalog    | `GET /v1/menu`, `GET /v1/site`                                                                                                                                                                                                                                           |
| Sesi tamu  | `POST /v1/guest-session`                                                                                                                                                                                                                                                 |
| Reservasi  | `GET /v1/reservation-config`, `GET /v1/availability`, `POST /v1/reservation-quotes`, `POST /v1/reservations`, `GET /v1/reservations/{id}`, `POST /v1/reservations/{id}/payment-refresh`                                                                                  |
| Pesan meja | `GET /v1/tables/{token}`, `GET /v1/table-orders`, `POST /v1/table-orders`, `GET /v1/table-orders/{id}`, `POST /v1/table-orders/{id}/payment-claim`, `POST /v1/table-orders/{id}/cancel`                                                                                  |
| Pembayaran | `POST /v1/payments/doku/notification`                                                                                                                                                                                                                                    |
| Staf       | `/v1/admin/login`, `/v1/admin/session`, `/v1/admin/reservations*`, `/v1/admin/blocks*`, `/v1/admin/payment-reviews`, `/v1/admin/payments/{id}/refunds`, `/v1/admin/email-failures`, `/v1/admin/notifications/{id}/retry`, `/v1/admin/table-orders*`, `/v1/admin/tables*` |
| Operasi    | `GET /healthz`, `GET /metrics` (internal)                                                                                                                                                                                                                                |

## Operasional dan deployment

Panduan lengkap: [Docs/DEPLOY.md](Docs/DEPLOY.md) dan
[Docs/HANDOFF.md](Docs/HANDOFF.md).

- Docker Compose: PostgreSQL 18, migrate satu kali, api, worker, web, Caddy,
  backup. Build image di luar runtime, user non-root.
- Caddy menangani HTTPS/ACME, meneruskan `/v1/*` tanpa mengubah path.
- Migrasi: `go run ./cmd/migrate up`.
- Seed: `go run ./cmd/seed`.
- CLI staf: `cmd/admin create|reset-password|list`.
- Backup: `deploy/backup/backup.sh`; restore: `deploy/restore.sh`; smoke:
  `deploy/smoke.sh`.
- Worker jobs: `payment_generate`, `webhook_process`, `payment_reconcile`,
  `email_send`, plus sweeper expiry/rekonsiliasi reservasi dan expiry pesanan
  meja yang tidak dibayar.

## Menjalankan lokal

Prasyarat: Go 1.25.7, Node 24, PostgreSQL lokal (skrip menyediakan kluster
tanpa root di port 15432).

### Satu perintah (semua OS)

> **Status: eksperimental, belum diuji penuh.**
> Butuh Go 1.25.7 dan PostgreSQL yang bisa ditemukan script. Jika tool
> tidak ada di PATH, set `GO_BIN` dan `PGBIN` ke lokasi instalasi.
> Script memakai kluster PostgreSQL sendiri — Windows:
> `%LOCALAPPDATA%\kopi-pg`, Linux/macOS: `~/.local/share/kopi-pg` — bukan
> otomatis memakai kluster PostgreSQL lain yang sudah ada. Gunakan
> `--external-db` dengan `DATABASE_URL`, atau set `KOPI_PGDATA`, jika ingin
> memakai database yang sudah berjalan. Pastikan port 15432, 8080, dan 3000
> bebas; hentikan stack dev lain dulu.

```bash
npm run dev:all
```

Skrip `scripts/dev-all.mjs` mendeteksi Windows/macOS/Linux, menemukan Go dan
PostgreSQL, menyalakan kluster lokal, menjalankan migrasi + seed, lalu
menjalankan backend API, worker, dan frontend Next.js dengan log berprefiks.
Opsi: `--skip-db`, `--external-db`, `--skip-migrate`, `--skip-seed`,
`--skip-frontend`, `--skip-backend`, `--reset-db`, `--stop-db-on-exit`.
Override lokasi toolchain lewat `GO_BIN`, `PGBIN`, `KOPI_PGDATA`, dll.


```bash
scripts/dev-db.sh start
cd backend
export DATABASE_URL="$(scripts/dev-db.sh url)"
export GOTOOLCHAIN=go1.25.7
go run ./cmd/migrate up
go run ./cmd/seed

ADMIN_PASSWORD='rahasia-staf-123' go run ./cmd/admin create --email staf@toko.id

# terminal terpisah
go run ./cmd/api       # :8080
go run ./cmd/worker    # job pembayaran/email

cd ..
cp .env.example .env.local   # BACKEND_URL=http://127.0.0.1:8080
npm ci
npm run dev                  # http://localhost:3000
```

Variabel lokal penting:

| Variabel            | Nilai lokal                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `APP_ENV`           | `development`                                                                                              |
| `PAYMENT_MODE`      | `mock`                                                                                                     |
| `EMAIL_PROVIDER`    | `capture`                                                                                                  |
| `EMAIL_CAPTURE_DIR` | `./.email-capture`                                                                                         |
| `ALLOWED_ORIGINS`   | `http://localhost:3000,http://127.0.0.1:3000` (wajib untuk aksi staf; tambah `:3100` untuk build produksi) |

Admin: http://localhost:3000/admin — login dengan akun yang dibuat CLI.

## Pengujian

```bash
cd backend
TEST_DATABASE_URL='postgres://kopi@127.0.0.1:15432/kopi_test?sslmode=disable' \
  GOTOOLCHAIN=go1.25.7 go test ./... -count=1
GOTOOLCHAIN=go1.25.7 go vet ./...

cd ..
npm run typecheck
npm run lint
npm run format:check
npm test

# butuh stack lokal berjalan
npm run test:reservation
npm run test:admin
npm run test:order       # hanya pada jam buka; BASE_URL harus ada di ALLOWED_ORIGINS

# uji beban (dataset 100 ribu)
cd backend
DATABASE_URL=... go run ./cmd/loadtest -mode seed -count 100000
go run ./cmd/loadtest -mode run -base http://127.0.0.1:8080 -rps 50 -duration 60s
```

Hasil terakhir yang tercatat:

- Seluruh `go test ./...` hijau, termasuk 50 permintaan satu slot dan pemulihan
  lease worker; `go vet` bersih.
- Frontend typecheck, lint, format, dan build hijau.
- E2E pelanggan dan staf lulus terhadap build produksi + PostgreSQL + mock
  gateway.
- Beban lokal 50 rps: p99 9,6 ms, 0 error; 200 rps: p99 8,7 ms, 0 error.
- Restore drill 100.136 reservasi: backup 14,8 MB, restore 3,5 detik, jumlah
  baris dan `schema_version=9` identik.

Detail metode dan rencana query: [Docs/performance.md](Docs/performance.md).

## Struktur repositori

- `src/app` — halaman publik, wizard `/meeting-room/reservasi`, pesan dari meja
  `/meja/[token]`, dashboard `/admin`.
- `src/lib` — klien API, tipe OpenAPI, draft dan aturan tampilan reservasi,
  keranjang dan status pesanan meja.
- `src/components` — header, footer, komponen visual yang sudah ada.
- `backend/cmd` — `api`, `worker`, `migrate`, `seed`, `admin`, `loadtest`.
- `backend/internal` — catalog, reservation, tableorder, payment, doku,
  dokunotify, email, admin, jobs, worker, httpapi, session.
- `backend/migrations` — 12 migrasi SQL.
- `deploy` — Compose, Caddy, backup/restore, smoke, alert.
- `tests` — e2e Playwright reservasi, pesan dari meja, dan dashboard staf.
- `openapi` — kontrak API dan skrip generator tipe.

## Status fase dan batasan

| Fase | Status                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------- |
| 0–8  | Selesai: baseline, kontrak, database, katalog, reservasi, worker, adapter DOKU, pembayaran, integrasi pelanggan |
| 9    | Selesai: autentikasi staf, aksi teraudit, dashboard                                                             |
| 10   | Selesai: email durabel, template, retry, capture                                                                |
| 11   | Selesai: uji beban 100 ribu, indeks, uji DB mati                                                                |
| 12   | VPS + Cloudflare Tunnel berjalan; smoke Caddy dan backup scripts tersedia                                        |
| 13   | **DOKU Checkout QRIS**: sandbox E2E reservasi dan pesanan meja lulus; QRIS production masih UPDATING; cutover production belum dilakukan |
| 14   | Selesai: README, runbook, dokumentasi handoff                                                                   |

Batasan yang diketahui:

- Status verifikasi DOKU Checkout sandbox/production harus merujuk bukti di
  `Docs/plans/2026-12-24-doku-checkout-qris.md`; jangan memberi label production
  verified sebelum transaksi production diuji.
- Production cutover belum dilakukan: layanan QRIS production masih `UPDATING`
  (diajukan 24 Des 2026 20:25 WIB; probe Checkout production menjawab `PAYMENT
  CHANNEL IS INACTIVE`). Domain production sudah di-route dan kredensial
  production sudah tervalidasi; DB staging sudah dibersihkan dan backup tersedia.
  Production domain sementara menyajikan staging sandbox. Backup off-site belum
  aktif (user memilih backup lokal untuk sekarang).
- Pesanan meja memakai DOKU Checkout QRIS; transaksi QRIS production nyata
  belum diuji karena layanan QRIS production masih belum aktif. QRIS statis
  legacy tidak dipakai untuk pesanan baru.
- Tambahan per kategori menu di `backend/internal/tableorder/rules.go` masih
  tebakan dan perlu dicocokkan dengan kedai.
- Backup off-site (`RCLONE_REMOTE`) belum aktif di server; backup manual ke disk
  server tersedia. Aktifkan off-site sebelum go-live production.
- Pengiriman Resend belum diverifikasi dengan akun nyata; yang diuji adalah
  capture dan kontrak HTTP.
- Refund hanya catatan manual, bukan transfer otomatis.
- Satu VPS tanpa HA; image belum dipin digest immutable.
- Tidak ada rate limit HTTP umum; baru login staf yang dibatasi.
- WhatsApp, CMS, dan pembayaran selain QRIS di luar cakupan rilis.

## Dokumentasi

- [AIMEMORY.md](AIMEMORY.md) — keputusan, status, dan bukti per fase.
- [Docs/HANDOFF.md](Docs/HANDOFF.md) — runbook operator dan diagnosis.
- [Docs/DEPLOY.md](Docs/DEPLOY.md) — deployment, backup, restore, rollback.
- [Docs/DEPLOY-PRODUCTION.md](Docs/DEPLOY-PRODUCTION.md) — wiring production 2 stack + sandbox Tailscale.
- [Docs/performance.md](Docs/performance.md) — uji beban dan rencana query.
- [Docs/PRD-reservasi-doku-postgres.md](Docs/PRD-reservasi-doku-postgres.md) — PRD rilis (lihat addendum DOKU Checkout).
- [Docs/adr/0001-doku-checkout-qris.md](Docs/adr/0001-doku-checkout-qris.md) — keputusan DOKU Checkout QRIS-only.
- [Docs/doku-checkout.md](Docs/doku-checkout.md) — integrasi pembayaran reservasi dan pesanan meja.
- [Docs/plans/2026-12-24-doku-checkout-qris.md](Docs/plans/2026-12-24-doku-checkout-qris.md) — rencana dan bukti eksekusi.
- [openapi/openapi.yaml](openapi/openapi.yaml) — kontrak API.
