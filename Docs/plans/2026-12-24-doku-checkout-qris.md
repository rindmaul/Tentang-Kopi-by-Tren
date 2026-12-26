# Rencana Penuh: Migrasi Pembayaran Reservasi ke DOKU Checkout QRIS-Only

**Status:** Draft untuk persetujuan  
**Tanggal:** 24 Desember 2026  
**Target production:** Kamis, 7 Januari 2027 (2 minggu; bersyarat pada aktivasi QRIS production)  
**Pelaksana rencana:** Agent (implementasi, migrasi data, deployment, pengujian)  
**Baseline kode:** clone bersih `main` commit `da065e91daef27844e55c393a536e4618abee679` (23 Des 2026)

> **Addendum 26 Desember 2026 — QRIS pesanan meja.** User meminta QRIS pada
> pemesanan menu dari meja (`/meja/<token>`) dilanjutkan dengan keputusan:
> **DOKU Checkout QRIS-only** untuk pesanan baru, opsi **bayar di kasir** tetap,
> dan **QRIS statis tidak dipakai untuk pesanan baru**. Implementasi
> (`payment_attempts.table_order_id`, migrasi `000013`, UI pelanggan/admin,
> webhook/rekonsiliasi/expiry, test, E2E sandbox) dijelaskan di §14. Semua
> pernyataan lama di dokumen ini bahwa pesanan meja tetap memakai QRIS statis
> dianggap **superseded**.

---

## 0. Ringkasan eksekutif

Kita mengganti pembayaran reservasi meeting room dari **DOKU QRIS Direct** menjadi **DOKU Checkout (hosted payment page) dengan channel QRIS saja**.

Keputusan yang sudah disetujui:

- Pembayaran tetap **QRIS-only** dari sisi pelanggan.
- **Tidak menggunakan QRIS Direct** dan tidak perlu mengejar `Merchant ID`/`Terminal ID` QRIS Direct.
- Menggunakan halaman checkout DOKU yang sudah tersedia, dengan `payment.payment_method_types: ["QRIS"]` sehingga DOKU hanya menampilkan QRIS.
- Jalur yang dipakai adalah **DOKU Checkout API resmi** (`POST /checkout/v1/payment`), **bukan** Payment Link manual di dashboard dan **bukan MCP**.

Yang sudah terbukti di sandbox (24 Des 2026):

- Request Checkout API dari server berhasil (`HTTP 200`) dengan Client ID + Secret Key sandbox aktif.
- `payment.url` yang dihasilkan langsung membuka halaman **QRIS-only** DOKU: QR, NMID, invoice, nominal tampil.
- Check Status API untuk invoice Checkout mengembalikan `order.status=ORDER_GENERATED`, `transaction.status=PENDING`, `channel.id=QRIS`, `service.id=SCAN_CODE`.
- QRIS Simulator DOKU tersedia (`/qris-simulator/#/customer`, tombol SCAN/UPLOAD/INPUT QR).
- Pembayaran sandbox end-to-end lewat simulator **belum** dijalankan; itu menjadi gerbang pertama pada fase implementasi.

Temuan paling kritis sebelum go-live:

1. **QRIS belum aktif di akun production.** Di `dashboard.doku.com`, layanan production yang aktif antara lain Payment Link, Host-to-Host API, VA, e-wallet, Alfamart, dan Akulaku, tetapi **tidak ada QRIS**. QRIS tampaknya bisa ditambahkan lewat **Tambah Layanan → Pembayaran QR → QRIS → Aktifkan**.
2. **Server production masih di commit lama `ea5226b`**, sementara `main` sudah `da065e9`; ada perubahan lokal server yang belum di-commit (overlay Cloudflare + patch `src/content/request-core.ts`). Server tidak boleh di-reset ke `main` sebelum perubahan lokal itu diamankan.
3. **Database server bersih untuk data transaksi** (0 reservasi, 0 payment attempt, 0 webhook, 0 job terbuka, 0 pesanan meja) dan sudah di `schema_migrations=11`. Migrasi data relatif aman.
4. **Off-site backup belum aktif** (`RCLONE_REMOTE` kosong; tidak ada backup container/backup run). Ini harus ditutup sebelum production.

Rencana ini **belum dieksekusi**; belum ada perubahan kode/server production yang dilakukan untuk migrasi ini.

---

## 1. Fakta dan baseline terverifikasi

### 1.1 Repo dan kode

| Item | Nilai |
| --- | --- |
| Clone terbaru | `/home/kiryuken/tentang-kopi-doku-checkout` |
| Branch / commit | `main` / `da065e9` (23 Des 2026) |
| Status clone | bersih |
| Server source | `/home/serverops/Tentang-Kopi-by-Tren` |
| Server commit | `ea5226b` (5 Des 2026) |
| Image server | `kopi-backend:20261220-ea5226b`, `kopi-web:20261220-ea5226b` |
| Perubahan backend antara server dan `main` | hanya `backend/internal/catalog/data/menu.json` |
| Perubahan frontend/content | beberapa PR menu, galeri, pesan antar |

Konsekuensi: deploy `main` terbaru ke server akan ikut membawa perubahan konten/UI yang belum ada di server (`menu`, galeri, band pesan antar). Ini perlu diputuskan pemilik produk; default rencana ini memakai `main` terbaru sesuai permintaan clone.

### 1.2 Perubahan lokal server yang wajib dipertahankan

Server berada di `main` tetapi working tree-nya **kotor**. Ada 14 file tracked berubah dan 9 file untracked yang belum ada di `main`:

- Modified tracked: `.dockerignore`, `.gitignore`, `Dockerfile`, `Docs/DEPLOY.md`, `backend/Dockerfile`, `deploy/.env.example`, `deploy/Caddyfile`, `deploy/alerts.yml`, `deploy/backup/Dockerfile`, `deploy/backup/backup.sh`, `deploy/docker-compose.yml`, `deploy/restore.sh`, `deploy/smoke.sh`, **`src/content/request-core.ts`**.
- Untracked: `Docs/DEPLOY-CLOUDFLARE.md`, `deploy/Caddyfile.public`, `deploy/check-cloudflare.sh`, `deploy/cloudflared/config.yml`, `deploy/deploy.sh`, `deploy/docker-compose.public.yml`, `deploy/docker-compose.tunnel-local.yml`, `deploy/preflight.sh`, `deploy/setup-env.sh`.

**Patch `src/content/request-core.ts` sangat penting:** server memakai `cache: "no-store"` agar halaman dirender dinamis dari API/PostgreSQL. Di `main` file tersebut masih `force-cache`. Kalau server di-reset ke `main`, konten situs berisiko menampilkan fallback “sedang tidak tersedia” atau data statis. Patch ini harus dijadikan commit pada saat rekonsiliasi baseline.

### 1.3 DOKU sandbox

| Item | Status |
| --- | --- |
| QRIS service sandbox | Active |
| Client ID + Secret Key sandbox aktif | Sudah di `.env` server, dipakai untuk PoC |
| Merchant Public Key / QRIS Direct notify | Sudah pernah diatur; **tidak diperlukan** untuk Checkout |
| Checkout API | Berhasil (`POST /checkout/v1/payment`, HTTP 200) |
| Halaman QRIS-only | Berhasil tampil dari `payment.url` |
| Check Status untuk order Checkout | Berhasil (`ORDER_GENERATED`, `PENDING`, channel QRIS) |
| QRIS simulator | Tersedia; UI `SCAN QR`, `UPLOAD QR`, `INPUT QR` |
| Simulasi pembayaran penuh | **Belum dijalankan** |

Payment Link di dashboard adalah produk **no-integration** (link dibuat manual via dashboard/Juragan DOKU/WhatsApp) dan **tidak** punya API untuk membuat link per reservasi. Jangan memakai menu itu untuk otomatisasi.

### 1.4 Server, database, dan konfigurasi

| Item | Nilai saat ini |
| --- | --- |
| Host | `trenserver` (`100.91.143.101`) |
| Domain | `sandbox.tentangkopibytren.web.id` |
| Ingress | Cloudflare Tunnel + Caddy; container `cloudflared` aktif |
| `APP_ENV` | `production` |
| `PAYMENT_MODE` | `mock` |
| `DOKU_BASE_URL` | `https://api-sandbox.doku.com` |
| `DOKU_*` langsung | Client ID, Secret Key, Merchant ID, Terminal ID, Private Key, Postal Code, dan API key/Merchant Public Key pernah diisi untuk QRIS Direct |
| `RESERVATIONS_ENABLED` | `true` |
| `TABLE_ORDERING_ENABLED` | `true` |
| `EMAIL_PROVIDER` | `disabled` |
| `RCLONE_REMOTE` | kosong; backup off-site belum aktif |
| Backup container | tidak berjalan; `backup_runs` = 0 |
| Schema DB | `schema_migrations` version 11, dirty false |

**Data Bisnis/Transaksi saat ini**

| Tabel | Jumlah |
| --- | --- |
| `reservations` | 0 |
| `payment_attempts` | 0 |
| `payment_events` | 0 |
| `webhook_inbox` | 0 |
| `jobs` (semua status) | 0 |
| `notifications` | 0 |
| `manual_refunds` | 0 |
| `table_orders` | 0 |
| `dining_tables` | 0 |
| `audit_log` | 0 |
| `idempotency_keys` | 0 |
| `guest_sessions` | 5 |
| `reservation_quotes` | 0 |
| `resource_claims` | 0 |
| `staff_blocks` | 0 |
| `menu_categories` / `menu_items` | 6 / 77 |
| `reservation_packages` / `reservation_options` | 2 / 11 |
| `resources` | 1 |
| `admin_users` | 1 |

Data non-transaksi di atas harus dipertahankan. Tidak ada transaksi pelanggan yang perlu dimigrasi/di-backfill.

### 1.5 DOKU production

- Production account dapat diakses (sesi browser), tetapi **QRIS belum aktif**.
- Layanan production yang aktif: Payment Link, Host-to-Host API, Virtual Account (berbagai bank), DOKU e-Wallet, Akulaku, Alfa Group, Indomaret, Accept Order, Digital Catalog.
- Opsi aktivasi QRIS production terlihat di **Settings → Service → Tambah Layanan → Pembayaran QR → QRIS → Aktifkan**. Bisa jadi self-service; jika perlu persetujuan DOKU, harus dikejar sejak hari pertama.
- Production Client ID + Secret Key belum disiapkan untuk deployment ini; harus diambil dari DOKU production setelah QRIS aktif.

---

## 2. Ruang lingkup

### 2.1 In scope

- Pembayaran reservasi meeting room reguler dan F&B (keduanya memakai `ReservationFlow`/`StepReview` yang sama).
- Pembuatan pembayaran lewat DOKU Checkout API, QRIS-only.
- Perubahan data/skema `payment_attempts`.
- Perubahan backend payment service, worker, webhook, rekonsiliasi, expiry, config.
- Perubahan API (`PaymentState`), OpenAPI, tipe TypeScript, UI `StepReview`.
- Penghapusan pemakaian QRIS Direct dari alur reservasi.
- Pengujian otomatis, E2E sandbox via QRIS simulator, deployment staging, cutover production, rollback.
- Dokumentasi, PRD amendment/ADR, `AIMEMORY.md`.

### 2.2 Out of scope untuk rilis ini

- **Pesanan dari meja** (`/meja`, QRIS statis kafe) — *superseded 26 Des 2026*: pesanan baru kini memakai DOKU Checkout QRIS-only (lihat §14). QR `QrImage` di `PayView` hanya dipertahankan untuk baris legacy provider `static`.
- **QR check-in pada tiket** (`StepDone`) — tetap dipertahankan; ini bukan QR pembayaran.
- **Legacy `/v1/orders`** (VA/DOKU Wallet, in-memory) — tetap ada sementara, tidak dipakai UI reservasi. Pensiun terpisah nanti.
- **Refund otomatis DOKU** — tetap refund manual yang dicatat staf.
- **Cancel Order API DOKU** — tidak diwajibkan; pembatalan reservasi yang membuat link tetap aktif akan ditangani lewat alur `payment_review` seperti sekarang. Bisa ditambahkan sebagai fase lanjutan.
- **Email/Resend** — `EMAIL_PROVIDER=disabled` saat ini; perubahan provider di luar scope.
- **Perbaikan deploy overlay Cloudflare** — hanya dijaga/diintegrasikan seperlunya agar deployment tetap berjalan.
- **MCP DOKU** — tidak dipakai untuk integrasi maupun production.

### 2.3 Perubahan requirement produk

PRD lama `Docs/PRD-reservasi-doku-postgres.md` masih mensyaratkan QR pembayaran dirender di dalam halaman reservasi dan memakai QRIS SNAP Direct. Rencana ini **menggantinya**:

- Pelanggan tetap memilih QRIS, tetapi QR ditampilkan oleh **halaman DOKU Checkout**.
- Di aplikasi, pelanggan melihat tombol **“Buka halaman pembayaran QRIS”** lalu diarahkan ke halaman DOKU.
- Kode check-in tiket tetap berupa QR dan tetap tampil di e-ticket.

Perubahan ini akan dicatat sebagai ADR (`Docs/adr/0001-doku-checkout-qris.md`) dan PRD diberi addendum/supersede pada bagian yang bertentangan.

### 2.4 Keputusan UX

- **Redirect same-tab** ke `payment.url` DOKU, bukan iframe/modal, untuk kesederhanaan dan mengurangi risiko integrasi. (DOKU menyediakan opsi embed JS; itu tidak dipakai di rilis pertama.)
- Setelah sukses, pelanggan kembali ke `PAYMENT_RETURN_URL` (`/meeting-room/reservasi`). Halaman memulihkan reservasi dari localStorage + guest session (mekanisme yang sudah ada).
- Tidak ada auto-redirect paksa sebelum pelanggan menekan tombol; CTA muncul setelah `payment.url` siap.
- Tombol “Periksa status pembayaran” dipertahankan (memanggil endpoint reconcile yang sudah ada).
- Tidak ada transfer QR ke dalam aplikasi dan tidak ada tombol unduh QR pembayaran di aplikasi.
- Untuk reservasi F&B, callback kembali ke `PAYMENT_RETURN_URL` yang sama; halaman reservasi memulihkan reservasi F&B dari localStorage dan menampilkan tiket yang sama. Rute callback terpisah tidak diperlukan pada rilis pertama.

---

## 3. Arsitektur target dan kontrak DOKU

### 3.1 Alur target

```text
Browser                 API Go                  PostgreSQL / Worker                    DOKU
  |  POST /v1/reservations |                         |                                  |
  |----------------------->|  klaim slot + attempt   |                                  |
  |                        |  job payment_generate ->|                                  |
  |  poll GET reservation  |                         |  create Checkout (HMAC) -------->|
  |<-----------------------|                         |<----- payment.url + expiry ------|
  |                        |                         |  simpan checkout_url, status     |
  |<-- payment.checkoutUrl |                         |  pending                         |
  |  klik "Buka halaman"   |                         |                                  |
  |--------------------------------------------------- redirect ke payment.url --------->|
  |  QRIS page (QRIS-only) |                         |                                  |
  |  bayar di halaman DOKU |                         |                                  |
  |                        |                         |  webhook + check status <---------|
  |                        |                         |  apply evidence -> paid/confirmed |
  |  kembali ke callback   |                         |  email/ticket/notifications       |
  |<-----------------------|                         |                                  |
  |  GET reservation -> confirmed -> StepDone (QR check-in)                         |
```

### 3.2 Endpoint dan autentikasi DOKU Checkout

| Hal | Nilai |
| --- | --- |
| Create payment sandbox | `POST https://api-sandbox.doku.com/checkout/v1/payment` |
| Create payment production | `POST https://api.doku.com/checkout/v1/payment` |
| Check status sandbox | `GET https://api-sandbox.doku.com/orders/v1/status/{invoice_number}` |
| Check status production | `GET https://api.doku.com/orders/v1/status/{invoice_number}` |
| Autentikasi | `Client-Id`, `Request-Id`, `Request-Timestamp`, `Signature: HMACSHA256=...`, `Digest` (POST) |
| Signature | Non-SNAP: HMAC-SHA256 atas `Client-Id`, `Request-Id`, `Request-Timestamp`, `Request-Target`, `Digest`, masing-masing satu baris, tanpa newline akhir |
| Secret | `DOKU_SECRET_KEY` |
| Notifikasi ke merchant | `POST /v1/payments/doku/notification`; header `Request-Id`, `Request-Timestamp`, `Signature`, biasanya `Client-Id`; signature non-SNAP atas body mentah + path merchant |

Catatan penting: **tidak ada B2B access token/RSA** untuk Checkout. `DOKU_PRIVATE_KEY`, `DOKU_MERCHANT_ID`, `DOKU_TERMINAL_ID`, dan `DOKU_POSTAL_CODE` tidak lagi diperlukan untuk reservasi.

### 3.3 Request Checkout QRIS-only

Body yang akan dikirim worker (semua nilai berasal dari server, bukan klien):

```json
{
  "order": {
    "amount": 500000,
    "invoice_number": "TK-2612-ABC123",
    "currency": "IDR",
    "callback_url": "https://<domain>/meeting-room/reservasi",
    "callback_url_cancel": "https://<domain>/meeting-room/reservasi",
    "callback_url_result": "https://<domain>/meeting-room/reservasi"
  },
  "payment": {
    "payment_due_date": 15,
    "payment_method_types": ["QRIS"]
  },
  "customer": {
    "name": "Nama Tamu",
    "email": "tamu@example.com",
    "phone": "62812..."
  },
  "additional_info": {
    "override_notification_url": "https://<domain>/v1/payments/doku/notification"
  }
}
```

Aturan:

- `payment_due_date` dalam **menit**, dihitung dari sisa waktu reservasi (`ceil((payment_deadline - now)/60s)`, minimal 1), dan tidak boleh melewati batas reservasi tanpa alasan.
- `payment_method_types` hanya `["QRIS"]` — ini menjaga fitur QRIS-only.
- `callback_url*` memakai `PAYMENT_RETURN_URL`.
- `override_notification_url` diisi `PUBLIC_BASE_URL + /v1/payments/doku/notification`. **Perlu diverifikasi di sandbox**; jika DOKU menolak/mengabaikan override untuk QRIS, konfigurasi Notification URL di dashboard DOKU menjadi fallback.
- `amount` adalah integer rupiah tanpa desimal, sama dengan `reservation.total`.
- `invoice_number` sama dengan `payment_attempts.merchant_reference` (unik).
- Validasi respons minimal: `response.payment.url` ada, HTTPS, host `*.doku.com`/`doku.com`; jika respons memuat invoice/nominal/metode, nilainya harus cocok. URL tidak valid/tidak cocok → `unknown`, bukan dipakai.
- Simpan request body persis di `payment_attempts.request_body`, `Request-Id` di `external_request_id`, `token_id` (jika ada) di `provider_reference`, `payment.url` di `checkout_url`, expiry di `expires_at`.

### 3.4 Status mapping

DOKU Checkout dapat mengembalikan status order dan transaksi. Pemetaan yang dipakai:

| Sumber DOKU | Status aplikasi | Aksi |
| --- | --- | --- |
| `transaction.status=SUCCESS` | `paid` + reservasi `confirmed` | Hanya jika nominal cocok, klaim aktif, masih dalam deadline+grace; gunakan `applyEvidence` yang sudah ada |
| `order.status=ORDER_GENERATED`, `ORDER_RECOVERED` | attempt tetap `pending` | Catat event; tidak mengubah state |
| `transaction.status=PENDING`, `TIMEOUT`, `REDIRECT` | attempt tetap `pending` | Catat event; tidak mengubah state |
| `transaction.status=EXPIRED`, `order.status=ORDER_EXPIRED` | tidak diubah oleh webhook/query | Catat event; reservasi/attempt diakhiri oleh sweeper `ExpireDue` pada deadline+grace |
| `transaction.status=FAILED` atau `REFUNDED` | tidak diubah oleh webhook/query | Catat event/inbox; kegagalan bukan jalur normal QRIS Checkout; staf bisa meninjau |
| status tidak dikenal | tidak diubah | Catat + log; jangan pernah menandai paid |

Prinsip: **hanya bukti sukses tervalidasi yang boleh mengubah status finansial**. Penanganan `payment_review`, nominal tidak cocok, dan pembayaran setelah klaim dilepas tetap seperti `applyEvidence` sekarang.

### 3.5 Expiry, rekonsiliasi, dan kegagalan

- `expires_at` mencoba mengikuti `payment.expired_date` DOKU (WIB → UTC), tetapi tidak boleh melebihi `reservation.payment_deadline`. Bila DOKU tidak mengirim expiry valid, pakai deadline reservasi.
- Worker sweeper tetap berjalan setiap 30 detik untuk `ExpireDue` dan `EnqueueDueReconciliations`.
- `Reconcile` akan memanggil Check Status berdasarkan **invoice number**, bukan lagi `provider_reference`. `provider_reference` tidak wajib ada.
- `CheckStatus` yang mengembalikan `Not Found`/404 untuk order yang belum terbuat tidak boleh diperlakukan sebagai sukses atau langsung gagal; diperlakukan sebagai pending/tidak ada perubahan dan tidak membanjiri log.
- Periodic reconcile dapat disesuaikan ke ≥60 detik setelah attempt dibuat untuk mengikuti anjuran DOKU; tombol “Periksa status” tetap bisa meminta reconcile segera.
- `payment-refresh` tidak membuat checkout baru; ia hanya mengantrekan rekonsiliasi (perilaku sekarang). Satu reservasi tetap satu payment attempt.
- **Pemulihan crash saat `creating`:** tetap konservatif seperti sekarang — attempt menjadi `unknown` dan tidak memanggil Checkout kedua. Rekonsiliasi berbasis invoice dapat menemukan pembayaran jika order DOKU sempat terbuat; kasus ini perlu perhatian staf.
- Klasifikasi error create Checkout:
  - Validasi/penolakan definitif (mis. 400/422) → `failed` + reservasi `payment_failed` + klaim dilepas + audit (hanya jika yakin bukan error sementara).
  - Auth 401/403 atau 5xx/timeout → jangan tandai pelanggan gagal; pertahankan/ulang sesuai mekanisme job dan alarm; jangan membuat order kedua.
  - HTTP 409/duplikat/idempotensi/tidak jelas → `unknown`; cek status/eskalasi staf; jangan membuat order kedua.
  - Respons sukses tapi field/URL tidak valid → `unknown`.
  - Detail pemetaan error akan dikunci lewat test dan uji sandbox sebelum production.
- **Cancel/refund:** pembatalan reservasi oleh staf tidak memanggil DOKU Cancel API; jika pelanggan membayar link lama, alur `payment_review` yang ada menangkapnya. Refund tetap manual.

### 3.6 Notifikasi dan keamanan

- Path webhook tetap `/v1/payments/doku/notification` agar tidak ada perbedaan path yang ditandatangani DOKU.
- Verifikasi signature **sebelum** parsing; body dibaca sekali; gunakan verifier non-SNAP yang sudah ada di `internal/doku` dan sudah diuji, bukan verifier QRIS Direct.
- Inbox idempotent `(provider, merchant_id, request_id)` dan hash body tetap dipakai; duplikat/body berbeda dikarantina.
- Batas ukuran body 256 KiB tetap; balasan 503 untuk kegagalan DB agar DOKU retry.
- Validasi nominal, invoice, klaim aktif, deadline+grace tetap di lapisan penerapan bukti.
- URL Checkout tidak boleh di-log penuh, tidak boleh masuk bundle frontend, dan hanya boleh keluar ke sesi tamu pemilik reservasi melalui endpoint yang ada.
- Pastikan Cloudflare/WAF meloloskan `POST /v1/payments/doku/notification` (skip rule yang sudah didokumentasikan) dan tidak meloloskan akses tanpa signature.
- Request atau transaksi baru tidak boleh memuat data sensitif di log; secret hanya di `.env`/secret manager.

### 3.7 Mode mock

- `PAYMENT_MODE=mock` tetap untuk development/test, tidak pernah di production.
- Mock gateway diubah mengikuti antarmuka Checkout: membuat attempt `pending`, tanpa URL yang benar-benar bisa dibuka, lalu `Query` mengembalikan sukses setelah ~3 detik.
- E2E browser lokal yang memakai mock tidak lagi mengharapkan QR pembayaran; tes diubah untuk memverifikasi status pending/paid dan tombol “Periksa status pembayaran”. E2E nyata dengan QRIS hanya dijalankan ke sandbox DOKU.

---

## 4. Perubahan data di server

### 4.1 Migrasi skema

Tambahkan migrasi baru **`backend/migrations/000012_doku_checkout.up.sql`** dan `.down.sql`.

```sql
-- 000012_doku_checkout.up.sql
ALTER TABLE payment_attempts
    ADD COLUMN payment_product text NOT NULL DEFAULT 'qris_direct',
    ADD COLUMN checkout_url text;

ALTER TABLE payment_attempts
    ADD CONSTRAINT payment_attempts_payment_product_check
    CHECK (payment_product IN ('qris_direct', 'doku_checkout_qris'));

COMMENT ON COLUMN payment_attempts.payment_product IS
    'Produk pembayaran: qris_direct (legacy) atau doku_checkout_qris';
COMMENT ON COLUMN payment_attempts.checkout_url IS
    'URL halaman pembayaran DOKU Checkout; null untuk attempt lama/direct';
```

```sql
-- 000012_doku_checkout.down.sql
ALTER TABLE payment_attempts
    DROP CONSTRAINT IF EXISTS payment_attempts_payment_product_check;
ALTER TABLE payment_attempts
    DROP COLUMN IF EXISTS checkout_url,
    DROP COLUMN IF EXISTS payment_product;
```

Keputusan data:

- **Tidak menghapus** `qr_content` pada rilis ini; kolom tetap ada untuk audit data lama.
- **Tidak membuat tabel baru.**
- Semua baris lama otomatis berlabel `qris_direct` lewat default. Saat ini tabel kosong, jadi tidak perlu backfill.
- Baris baru dari alur Checkout: `payment_product='doku_checkout_qris'`, `checkout_url` terisi, `qr_content` null, `provider_reference` opsional berisi token/referensi DOKU, `external_request_id` berisi Request-Id.
- Kolom/status existing (`queued`, `creating`, `pending`, `unknown`, `paid`, `failed`, `expired`) tetap digunakan; tidak perlu status baru.
- `merchant_reference` tetap menjadi invoice unik; `attempt.reservation_id` tetap unik (satu attempt per reservasi).
- Constraint/index existing dipertahankan; `payment_attempts_status_idx` sudah cukup untuk sweeper/rekonsiliasi.
- Migration bersifat aditif dan kompatibel dengan aplikasi lama yang masih berjalan.
- Baris lama tidak diubah dan `qr_content` dipertahankan untuk audit; admin/evidence lama tetap bisa dibaca.

### 4.2 Strategi data saat testing dan go-live

Kondisi saat ini: semua tabel transaksi kosong, data seed/admin ada. Rencana:

1. **Backup pre-change** (DB, `.env`, overlay deploy) sebelum deploy/migrasi.
2. Deploy kode + jalankan migrasi 000012.
3. Setelah migrasi sukses dan sebelum E2E, ambil **clean snapshot** database (schema v12, data non-transaksi saja).
4. Jalankan E2E sandbox; data uji (reservasi, attempt, event, webhook, job, session) akan muncul.
5. Sebelum production cutover, hentikan API/worker sementara, **restore clean snapshot** (atau lakukan cleanup terbatas yang disetujui), verifikasi, lalu nyalakan stack dengan konfigurasi production. Dengan begitu tidak ada data uji yang tercampur ke production.
6. Backup ulang setelah production cutover.

Alternatif bila restore penuh tidak diinginkan: hapus hanya data transaksi uji dengan skrip yang diperiksa dan disetujui (jangan pernah menjalankannya tanpa backup dan tanpa memastikan tidak ada data pelanggan nyata). Untuk kondisi sekarang, restore clean snapshot lebih deterministik dan aman.

Karena saat ini tidak ada transaksi nyata, **tidak ada data pelanggan yang perlu dimigrasikan atau dipertahankan** selain seed/katalog/admin di atas. Jika ternyata nanti sudah ada transaksi nyata sebelum eksekusi, rencana harus diperbarui: drain reservasi terbuka, pertahankan bukti lama, dan jangan restore snapshot yang menghapus data nyata.

Jika ada payment attempt QRIS Direct yang masih terbuka saat cutover, jangan memigrasikannya ke Checkout; selesaikan atau expire dulu sesuai kebijakan (atau pertahankan direct sementara untuk attempt tersebut bila ada persetujuan khusus).

### 4.3 Perubahan environment dan secrets

Canonical environment setelah perubahan:

| Variabel | Nilai target | Catatan |
| --- | --- | --- |
| `APP_ENV` | `production` | tetap |
| `PAYMENT_MODE` | `mock` / `sandbox` / `production` | Tambah nilai `production`; sandbox untuk staging, production saat go-live |
| `DOKU_CLIENT_ID` | Client ID DOKU environment terkait | Sandbox saat staging; production saat go-live |
| `DOKU_SECRET_KEY` | Secret Key DOKU environment terkait | Nama kanonik; perbaiki `.env.example` yang masih memakai `DOKU_CLIENT_SECRET` |
| `DOKU_BASE_URL` | `https://api-sandbox.doku.com` atau `https://api.doku.com` | Validasi harus mencocokkan mode |
| `PUBLIC_BASE_URL` | origin publik | Dipakai untuk `override_notification_url`; wajib |
| `PAYMENT_RETURN_URL` | `https://<domain>/meeting-room/reservasi` | Wajib untuk Checkout |
| `DOKU_SIGNATURE_SEPARATOR` | `newline` | non-SNAP |
| `DOKU_TIMEOUT_SECONDS` | `10` (atau nilai terkait) | |
| `DOKU_MERCHANT_ID`, `DOKU_TERMINAL_ID`, `DOKU_PRIVATE_KEY`, `DOKU_POSTAL_CODE` | **dihapus dari syarat wajib** dan sebaiknya dihapus dari `.env` | Tidak dipakai alur Checkout; cukup disimpan sementara di backup keamanan jika perlu |
| `ALLOWED_ORIGINS`, `RESERVATIONS_ENABLED`, `TABLE_ORDERING_ENABLED`, `CF_TUNNEL_*`, DB, email settings | dipertahankan | Jangan sentuh token tunnel/DB |

- `.env` saat ini memuat key direct QRIS sandbox; semuanya akan diganti/dibersihkan setelah Checkout terverifikasi. Jangan menyalin nilai secret ke repo/plan/chat.
- `.env` backup yang sudah ada (`deploy/.env.bak-doku-20261224-115238`) dipertahankan; buat backup baru sebelum cutover.
- Setelah Checkout terbukti, **retire** aset QRIS Direct: `DOKU_PRIVATE_KEY`, DOKU Merchant Public Key, file kunci RSA, API key MCP, dan konfigurasi QRIS Direct yang tidak dipakai. DOKU API key untuk MCP tidak dibutuhkan Checkout.
- Kredensial production harus diambil dari **dashboard production**, bukan sandbox. Jangan mencampur Client ID/Secret sandbox dan production.

### 4.4 Perubahan konfigurasi DOKU

Sandbox:

- QRIS sudah Active; Checkout API sudah terbukti.
- Tidak perlu Merchant Public Key atau QRIS Direct notify untuk Checkout. Yang lama boleh dibiarkan/dibersihkan kemudian.
- Pastikan Notification URL/override untuk Checkout dapat diterima; uji dengan pembayaran simulator.

Production:

1. Buka `dashboard.doku.com` → **Settings → Service → Tambah Layanan → Pembayaran QR → QRIS → Aktifkan**. Jika memerlukan persetujuan DOKU, ajukan/kejar support pada hari yang sama.
2. Setelah QRIS aktif, siapkan production Client ID + Secret Key untuk `.env` production.
3. Konfirmasi Host-to-Host API/Checkout API production aktif (saat ini Host-to-Host API sudah aktif di production).
4. Atur/konfirmasi HTTP Notification URL production ke `https://<domain-production>/v1/payments/doku/notification` (override per transaksi juga akan dikirim).
5. Pastikan WAF Cloudflare meloloskan webhook dan tidak meloloskan request tanpa signature.

### 4.5 Server source dan deployment overlay

Jangan lakukan `git reset --hard` atau menimpa working tree server. Langkah aman:

1. Backup server local changes:
   - `git diff` (14 file) sebagai patch.
   - Arsipkan 9 file untracked (8 file deploy + `Docs/DEPLOY-CLOUDFLARE.md`).
   - Salin `deploy/.env` dan `deploy/secrets/` ke backup terpisah dengan izin ketat; **jangan** commit.
2. Jadikan overlay server sebagai commit pada branch deployment (atau minimal patch yang direkonsiliasi) agar bisa digabung dengan `main` terbaru.
3. Pertahankan patch `src/content/request-core.ts` (`no-store`) dan pastikan tidak tertimpa oleh `main`.
4. Sinkronkan ke `main` terbaru + branch fitur; selesaikan konflik; jalankan build/test.
5. Deploy lewat `bash deploy/deploy.sh --mode tunnel` di server (script overlay yang sudah ada), setelah preflight diupdate untuk aturan pembayaran baru. `deploy.sh` akan build, migrate, seed, up, health check, smoke.
6. `deploy/preflight.sh`, `deploy/.env.example`, `deploy/setup-env.sh` perlu disesuaikan dengan field DOKU baru (hapus syarat Merchant/Terminal/Private/Postal, tambah `production`/Client ID/Secret/Base URL).

Catatan: karena `main` terbaru membawa perubahan konten/UI (menu, galeri, pesan antar), pastikan itu memang diinginkan saat deploy. Jika tidak, alternatifnya membuat branch fitur dari `ea5226b` dan hanya membawa perubahan pembayaran; tetapi itu menyimpang dari permintaan “clone data terbaru”. Rekomendasi: pakai `main` terbaru dan lakukan smoke/QA konten.

### 4.6 Backup, validasi, dan monitoring data

- Backup pre-change dan clean snapshot menggunakan `pg_dump -Fc` (lihat Lampiran B), disimpan di `/home/serverops/backups/...` dengan izin 600/700.
- `RCLONE_REMOTE` kosong dan backup container belum berjalan. Sebelum go-live production, aktifkan backup off-site (butuh `secrets/rclone.conf`, `RCLONE_REMOTE`, `secrets/backup_passphrase`) atau minimal tetapkan prosedur backup manual yang disepakati. Ini gerbang production.
- Validasi setelah migrasi:

```sql
SELECT version, dirty FROM schema_migrations; -- 12, false

SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'payment_attempts'
  AND column_name IN ('payment_product', 'checkout_url', 'qr_content')
ORDER BY column_name;

SELECT payment_product, count(*) AS rows,
       count(checkout_url) AS with_checkout_url
FROM payment_attempts
GROUP BY payment_product;
```

- Validasi pasca-E2E: baris baru `payment_product='doku_checkout_qris'`, `checkout_url` terisi, `qr_content` null; tidak ada attempt baru yang memakai direct.
- Validasi clean snapshot: semua tabel transaksi kembali 0 (kecuali guest session yang memang ada di snapshot), seed tetap 6/77/2/11/1, admin tetap 1, `schema_migrations=12`.
- `/metrics` tetap internal; alert dan dashboard mengikuti perilaku sekarang.

---

## 5. Rencana perubahan kode

### 5.1 Backend

| File/area | Perubahan |
| --- | --- |
| `backend/internal/config/config.go` | Tambah mode `production`; hapus field/validasi direct-only dari config; tambah helper URL notifikasi; tetap validasi base URL vs mode |
| `backend/internal/config/validate.go` | Validasi `mock|sandbox|production`, wajib Client ID/Secret/Base URL/return URL/public base URL untuk mode nyata; tolak campuran sandbox/production; hapus validasi RSA/Merchant/Terminal/Postal |
| `backend/internal/config/config_test.go` | Perbarui seluruh test env; tambah test production vs sandbox vs mock |
| `backend/internal/doku/` | Tambah adapter Checkout QRIS (request/response, validasi URL/nominal, Create + status mapping); perluas tipe status (`order.status`, `order.date`) dan tipe Checkout (token id, field omitempty) tanpa merusak legacy `/v1/orders` |
| `backend/internal/payment/service.go` | Ganti antarmuka Gateway QRIS Direct ke Checkout; Generate menyimpan `checkout_url`/`payment_product`; pakai Request-Id & body persis; pertahankan pola commit-sebelum-network |
| `backend/internal/payment/evidence.go` | Ganti parser bukti ke payload Checkout; gunakan status order+transaksi; pertahankan `applyEvidence`/review/confirm; mapping EXPIRED/FAILED non-state-changing; reconcile via CHECK STATUS invoice |
| `backend/internal/payment/wiring.go` | Rakit `doku.Client` + verifier non-SNAP; mode mock/sandbox/production; tidak parse RSA private key |
| `backend/internal/payment/mock.go` | Mock Checkout: pending lalu sukses otomatis; tanpa QR content/URL nyata |
| `backend/internal/payment/payment_test.go`, `recovery_test.go` | Ganti fixture/gateway; uji create, ambiguous, rejected, crash recovery, notification, amount mismatch, late pay, dedupe, reconcile, expiry, refresh |
| `backend/internal/httpapi/reservation_actions.go` | `paymentDTO` ganti `qrContent` → `checkoutUrl` (API); mapping dari `PaymentState.CheckoutURL` |
| `backend/internal/reservation/reservation.go`, `postgres_reservation.go` | `PaymentState` ganti `QRContent` → `CheckoutURL`; query JOIN pilih `p.checkout_url` |
| `backend/internal/reservation/*_test.go` | Sesuaikan fixture/assert payment |
| `backend/internal/httpapi/payment_integration_test.go` | Siapkan fake Checkout gateway; test signature invalid/accepted, duplicate, refresh, DTO checkoutUrl |
| `backend/migrations/000012_*` | Migrasi kolom; down migration |
| `backend/internal/storage/postgres/postgres_test.go` | Sesuaikan ekspektasi skema/migrasi jika ada |
| `backend/internal/qris/**` | Hapus setelah tidak ada referensi (client, notify, decimal, tests, fixtures) — QRIS Direct dihentikan |
| `backend/.env.example` | Hapus field direct-only; dokumentasikan mode dan field Checkout |
| `backend/internal/httpapi/handler_test.go` dkk. | Update fixture payment/QR bila terdampak |
| `backend/cmd/worker`, `cmd/api` | Umumnya tetap; pastikan wiring/service baru terpasang |

Catatan penting:

- Legacy `/v1/orders` memakai `internal/doku` (VA/wallet). Jangan menghapus `internal/doku`; tambahkan adapter Checkout tanpa merusak gateway lama.
- `payment.Service.Provider`/inbox dan route notifikasi tetap; provider masih `"doku"`.
- Jangan memanggil DOKU dari GET reservasi (polling tetap baca DB). Pembuatan Checkout tetap di worker.
- Jangan mengubah `StepDone` atau QR check-in.

### 5.2 Frontend

| File | Perubahan |
| --- | --- |
| `src/lib/api-types.ts` | Regenerasi dari OpenAPI; `PaymentState` punya `checkoutUrl`, tanpa `qrContent` |
| `src/lib/reservation-client.ts` | Update salinan `paymentCopy`: pending/checkout URL; tidak lagi menyuruh memindai QR di aplikasi |
| `src/app/meeting-room/reservasi/StepReview.tsx` | Hapus QR pembayaran, `downloadQr`, import `QrImage`/`qrcode` untuk pembayaran; tambah tombol/link `checkoutUrl`; pertahankan timer, “Periksa status pembayaran”, fase unknown/review/failed/expired; pertahankan alur return/restore |
| CSS reservasi (jika perlu) | Gaya CTA/link pembayaran, state skeleton; jangan merusak mobile/a11y |
| `src/app/meeting-room/reservasi/ReservationFlow.tsx` | Umumnya tetap; pastikan restore reservation setelah kembali dari DOKU tetap bekerja (localStorage + guest session); `?done=1` tetap dari konfirmasi |
| `src/app/meeting-room/reservasi/StepDone.tsx` | **Tidak diubah** untuk QR check-in; copy dapat dicek ulang |
| `src/app/meja/**`, `PayView`, `QrImage` | *Superseded 26 Des 2026*: pesanan meja kini memakai DOKU Checkout; lihat §14. Jalur QRIS statis dipertahankan hanya untuk baris legacy. |
| `tests/reservation-flow.mjs` | Sesuaikan: tidak ada img QR pembayaran; verifikasi CTA/status, mock auto-confirm; E2E sandbox dilakukan terpisah |
| `src/app/admin/reservations/[id]/page.tsx` | Opsional: tampilkan info/metode checkout; minimal tetap menampilkan status, events, aksi. Jangan memblokir alur |

Perilaku UI final:

- Setelah reservasi dibuat dan attempt `pending`, jika `checkoutUrl` tersedia:
  - Tampilkan total, countdown, dan CTA **“Buka halaman pembayaran QRIS”**.
  - CTA membuka `checkoutUrl` di tab yang sama.
- Jika `checkoutUrl` belum ada: panel menampilkan status penyiapan; tombol status tetap tersedia setelah attempt ada.
- Setelah kembali dari DOKU: halaman restore → polling menampilkan status; jika confirmed → `StepDone`; jika belum → panel pembayaran dengan CTA yang sama.
- Fase expired/failed/unknown/review tetap memakai pesan dan tombol aksi yang sudah ada, disesuaikan agar tidak menyebut QR di aplikasi.
- Tiket check-in QR tetap ada.

### 5.3 OpenAPI dan tipe

- `openapi/openapi.yaml`:
  - `PaymentState`: hapus `qrContent`; tambah `checkoutUrl` (format uri, optional) dan deskripsi baru.
  - Perbarui deskripsi endpoint `payment-refresh`, `Reservation`, dan komentar yang menyebut QRIS Direct.
  - Pastikan schema tabel/meja (`TableOrderPayment.qrContent`) **tidak** diubah.
- Jalankan `npm run api:types` lalu `npm run api:types:check`.
- Dokumentasi API terkait payment harus menyebut Checkout.

### 5.4 Dokumentasi dan memori kerja

- `Docs/PRD-reservasi-doku-postgres.md`: addendum/supersede persyaratan QR di dalam halaman dan SNAP Direct.
- `Docs/adr/0001-doku-checkout-qris.md` (baru): keputusan, alasan, konsekuensi, status.
- `Docs/doku-integration.md`: pertahankan untuk legacy VA/wallet; tambah bagian/rujukan Checkout QRIS atau buat `Docs/doku-checkout.md`.
- `Docs/HANDOFF.md`, `Docs/DEPLOY.md`, `Docs/DEPLOY-CLOUDFLARE.md`, `README.md`, `backend/README.md`: update konfigurasi, alur pembayaran, dan batasan.
- `AIMEMORY.md`: update setelah setiap perubahan (wajib sesuai AGENTS); catat hasil QA, migrasi, deploy, next steps.
- `deploy/preflight.sh`, `deploy/.env.example`, `deploy/setup-env.sh`, `deploy/alerts.yml` (jika metrik berubah): update aturan DOKU baru.

---

## 6. Rencana pengujian dan QA

### 6.1 Test otomatis

Backend (gunakan PostgreSQL test seperti README; `go test ./...`, `go vet ./...`):

- Unit config: mode mock/sandbox/production, campuran base URL ditolak, field direct tidak diwajibkan, field Checkout wajib.
- Unit adapter Checkout dengan fake DOKU: request shape, signature/header, QRIS-only, validasi URL/amount/invoice, timeout/5xx/4xx/409, status mapping.
- Payment: create success (menyimpan `checkout_url`, status pending), ambiguous, rejected, crash recovery `creating`, no duplicate order, notification SUCCESS, invalid signature, duplicate request, amount mismatch, late payment, expired notification no-op, reconciliation success, expiry sweeper, refresh queue.
- HTTP: DTO `checkoutUrl`, webhook 401/200/duplikat, CSRF refresh, reservation GET.
- Migration: up/down pada database bersih; kolom dan constraint; legacy row default.
- Regression: legacy `/v1/orders` tests tetap lulus; table order tests tetap lulus.

Frontend:

- `npm run typecheck`
- `npm run lint`
- `npm run format:check`
- `npm test`
- `npm run api:types:check`
- `npm run build`
- E2E mock `npm run test:reservation` (diperbarui), `npm run test:admin`; `test:order`/table order regression jika stack memungkinkan.
- Pemeriksaan aksesibilitas (`axe`) untuk panel pembayaran.

### 6.2 E2E sandbox DOKU (gerbang utama)

1. Deploy staging dengan `PAYMENT_MODE=sandbox`, credentials sandbox, `PUBLIC_BASE_URL` staging, test access guard.
2. Buat reservasi reguler dan F&B sampai muncul `checkoutUrl`.
3. Buka `checkoutUrl`: pastikan halaman **hanya QRIS** (QR, nominal, invoice, waktu).
4. Bayar melalui DOKU QRIS simulator (`SCAN/UPLOAD/INPUT QR`) atau prosedur DOKU yang dikonfirmasi.
5. Verifikasi:
   - Webhook masuk, signature valid, inbox tersimpan, job diproses.
   - Reservation menjadi `confirmed`, payment attempt `paid`, `paid_at` benar.
   - Halaman kembali dari DOKU menampilkan tiket; QR check-in tetap ada.
   - Email (jika capture/aktif) terkirim/diantrekan; notifikasi tidak menggandakan.
   - Admin detail menampilkan status/evidence; refund manual berfungsi.
6. Kasus negatif: signature salah (401), nominal beda (review), notifikasi duplikat, request-id sama body beda, query status sebelum/sesudah bayar, pembayaran setelah expiry, link expired, refresh status, worker restart.
7. UI: CTA, timer, error, kembali ke halaman, mobile, aksesibilitas.

### 6.3 E2E production (go-live)

- QRIS production aktif.
- Deploy dengan `PAYMENT_MODE=production`, credentials production, database clean snapshot.
- Buat reservasi dengan nominal kecil/nyata yang disetujui; bayar QRIS; verifikasi notifikasi, tiket, status, admin, laporan DOKU.
- Refund manual (atau kebijakan yang disetujui); catat bukti.
- Pastikan tidak ada data test/sandbox, tidak ada direct QRIS call, tidak ada secret di log.

### 6.4 Regression check

- Tiket check-in QR tetap valid.
- Pesanan meja dengan QRIS statis legacy tetap berjalan; pesanan meja **baru**
  memakai DOKU Checkout QRIS-only dan opsi kasir (lihat §14).
- Reservasi F&B dan reguler sama-sama menghasilkan Checkout QRIS-only.
- Login staf, blokir jadwal, cancel, reconcile, review, refund, email retry tetap berfungsi.
- Halaman publik/read-only tidak memanggil DOKU; latency polling tetap terjaga.
- Patch `request-core.ts` tetap membuat konten dinamis setelah deployment.

### 6.5 Acceptance criteria (Definition of Done)

- [ ] Semua test otomatis lulus (backend, frontend, migration, regression).
- [ ] QRIS Direct tidak dipakai oleh alur reservasi; kode/config direct-only sudah dihapus/di-retire.
- [ ] Checkout API sandbox terverifikasi end-to-end termasuk pembayaran QRIS via simulator dan notifikasi.
- [ ] Database schema v12; data bersih; backup pre/post tersedia.
- [ ] Production QRIS aktif; transaksi live kecil sukses; notifikasi dan ticket terverifikasi.
- [ ] Tidak ada data test di production; seed/admin dipertahankan.
- [ ] Dokumen (PRD/ADR/README/HANDOFF/DEPLOY/AIMEMORY) diperbarui.
- [ ] Monitoring/alert dan backup off-site siap; rollback teruji.
- [ ] 2 minggu terpenuhi atau risiko dijelaskan eksplisit.

---

## 7. Deployment, cutover, dan rollback

### 7.1 Fase 0 (persiapan, tanpa mengubah production)

- Setujui rencana ini dan keputusan terbuka (Bagian 9).
- Aktifkan QRIS production (atau setujui agent melakukannya lewat browser) dan mulai proses DOKU bila perlu approval.
- Tentukan domain production dan apakah server yang sama dipakai untuk staging → production.
- Tentukan mekanisme test access guard; siapkan email/IP allowlist.
- Backup server: DB, `.env`, overlay deploy, `src/content/request-core.ts`; catat commit/image.
- Audit dan amankan deployment overlay; jadikan commit/patch sebelum merge dengan `main`.
- Siapkan branch fitur `fitur/doku-checkout-qris` dari clone bersih `main` (kelak berisi overlay deployment yang sudah direkonsiliasi).

### 7.2 Staging / sandbox

1. Implementasi backend, migrasi, frontend, test, docs.
2. Deploy via `bash deploy/deploy.sh --mode tunnel` dengan `PAYMENT_MODE=sandbox` dan test guard.
3. Pastikan route webhook terpasang dan tanpa signature → 401; cek WAF Cloudflare.
4. Jalankan E2E sandbox QRIS simulator sampai lulus semua skenario.
5. Perbaiki kontrak/edge cases yang ditemukan.
6. Ambil clean snapshot setelah migrasi; dokumentasikan.

### 7.3 Production cutover

Urutan yang direkomendasikan:

1. Pastikan QRIS production aktif + production Client ID/Secret tersedia.
2. Umumkan/atur maintenance window singkat (API/worker berhenti menerima transaksi; situs bisa di-guard).
3. Backup DB dan config terbaru.
4. Hentikan API/worker.
5. Restore clean snapshot (jika memakai server yang sama untuk test) atau pastikan DB production bersih.
6. Pastikan migrasi 000012 sudah diterapkan; set env production:
   - `PAYMENT_MODE=production`
   - `DOKU_CLIENT_ID`/`DOKU_SECRET_KEY` production
   - `DOKU_BASE_URL=https://api.doku.com`
   - `PUBLIC_BASE_URL`/`PAYMENT_RETURN_URL`/`ALLOWED_ORIGINS` domain production
   - hapus/lestarikan direct fields sesuai keputusan
7. Jalankan deploy/restart; `migrate up` idempoten; `seed` idempoten; healthz; smoke.
8. Verifikasi webhook production (tanpa signature → 401; DOKU bisa menjangkau).
9. Transaksi QRIS produksi kecil yang disetujui; verifikasi tiket/notifikasi/admin; refund.
10. Hapus test guard untuk halaman publik; pertahankan proteksi admin jika diinginkan.
11. Monitor log/metrics/alert; aktifkan backup off-site.

### 7.4 Test access guard

Karena testing dilakukan di domain publik, rekomendasi:

- Lindungi `/meeting-room/reservasi*`, `/meeting-room/reservasi-fnb*`, `/admin*` (atau seluruh situs) dengan Cloudflare Access (email OTP) atau IP allowlist.
- **Jangan** lindungi `/healthz` untuk smoke dan **jangan** lindungi `/v1/payments/doku/notification` dari DOKU (tetap wajib verifikasi signature).
- Guard dicabut untuk halaman publik saat go-live; `/admin` bisa tetap dilindungi Access.
- Opsi paling sederhana: gunakan Cloudflare Access untuk seluruh domain selama testing, lalu cabut setelah go-live. Pilihan ini perlu keputusan pemilik produk.

### 7.5 Rollback

- Sebelum production cutover: cukup deploy image/tag sebelumnya dan pulihkan `.env` lama; migrasi 000012 aditif sehingga aman ditinggalkan.
- Bila migrasi/skema bermasalah: hentikan stack, restore backup pre-change ke DB baru/DB lama, arahkan `DATABASE_URL`, deploy image lama.
- Setelah ada transaksi Checkout production: rollback image lama tidak bisa menampilkan `checkout_url`; perlu rencana data/komunikasi terpisah. Karena go-live awal, risiko ini diminimalkan dengan clean snapshot dan uji live kecil.
- Rollback DOKU: nonaktifkan QRIS production sementara bila perlu; jangan hapus bukti transaksi.
- Simpan image tag lama (`20261220-ea5226b`) dan backup sampai stabil.

### 7.6 Observability

- Pastikan `/metrics` internal tetap 404 publik; pantau `kopi_jobs`, `kopi_payment_reviews`, `kopi_payments_past_deadline`, worker heartbeat, backup age.
- Tambah log/alarm untuk error create Checkout, webhook gagal, dan status unknown (jika belum ada) tanpa membocorkan URL/payload sensitif.
- Cek Cloudflare WAF/log untuk webhook 4xx/5xx.
- Cek dashboard DOKU Checkout Orders untuk rekonsiliasi manual.

---

## 8. Timeline 2 minggu

Tanggal mengikuti WIB; 25 Des 2026 dan 1 Jan 2027 adalah hari libur nasional. Target go-live **Kamis, 7 Januari 2027**; plan ini butuh eksekusi cepat dan QRIS production segera aktif. Jika libur tidak digunakan untuk bekerja, target realistis bergeser 1–2 hari.

| Tanggal | Fase | Deliverable utama | Gate |
| --- | --- | --- | --- |
| Kam 24 Des | Kickoff | Persetujuan plan; backup server; audit overlay; aktivasi QRIS production dimulai | **QRIS production diajukan**; keputusan domain/guard |
| Jum 25 Des | Libur | (opsional: pekerjaan internal ringan) | — |
| Sen 28 Des | Backend 1 | Branch fitur + rekonsiliasi baseline/overlay; migrasi 000012; config Checkout; adapter DOKU | **QRIS production harus sudah aktif** (atau eskalasi) |
| Sel 29 Des | Backend 2 | Payment service create/webhook/reconcile/mock + unit test | Contract create + Check Status lulus |
| Rab 30 Des | Backend/Frontend | DTO/OpenAPI/types; StepReview CTA; test HTTP | Build/test hijau; mock E2E |
| Kam 31 Des | Sandbox E2E | Deploy staging + guard; E2E QRIS simulator; perbaikan kontrak | **Sandbox E2E + webhook lulus** |
| Jum 1 Jan | Libur | — | — |
| Sen 4 Jan | Regression | Regression table order/admin/F&B, docs, clean snapshot, redeploy | Regression lulus; clean snapshot siap |
| Sel 5 Jan | Production prep | Production credentials, WAF/webhook, backup off-site, domain check | **Kredensial production siap; DB bersih** |
| Rab 6 Jan | Production test | Cutover production; live QRIS kecil; refund; monitoring | **Live test sukses; rollback siap** |
| Kam 7 Jan | Go-live | Guard dicabut; monitoring; serah terima | **Production live** |

Buffer: tidak ada buffer eksplisit di atas; prioritaskan scope P0 (reservasi Checkout QRIS + E2E) dan tunda P1 (Cancel Order API, auto-redirect/embed, admin enhancement, off-site backup bila benar-benar tidak memungkinkan). Jika QRIS production belum aktif pada **28 Des**, 7 Jan berisiko; opsi: kejar DOKU, go-live dengan channel production lain yang sudah aktif, atau geser target.

---

## 9. Risiko, keputusan, dan hal yang perlu dikonfirmasi

### 9.1 Risiko utama

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| QRIS production belum aktif / butuh approval DOKU | Go-live tertunda | Ajukan/aktivasi hari ini; eskalasi support; gate 28 Des |
| Server local patch/overlay hilang saat update | Situs rusak/konten statis | Backup + commit overlay; pertahankan `request-core.ts`; uji konten setelah deploy |
| Notifikasi DOKU tidak sampai/WAF memblokir | Pembayaran tidak terkonfirmasi otomatis | Uji webhook sandbox; WAF skip; Check Status reconciliation; pantau inbox |
| Payload/signature Checkout berbeda dari asumsi | Webhook gagal | Uji nyata sandbox sebelum production; verifier berbasis bukti; fixture dari transaksi nyata |
| `payment_due_date` atau `override_notification_url` tidak didukung | Error create/notifikasi | Uji sandbox lebih dulu; fallback dashboard notification; jika gagal, eskalasi |
| Test data bercampur dengan production | Data kotor | Guard testing; clean snapshot restore; verifikasi count sebelum go-live |
| Off-site backup belum aktif | Kehilangan data | Aktifkan backup/rclone sebelum go-live; uji restore |
| Rollback setelah ada transaksi Checkout | Data/tiket tidak kompatibel image lama | Clean snapshot, live test kecil, jaga image lama; rencana rollback disetujui |
| Deployment overlay tidak reproducible | Deploy berikutnya rusak | Commit overlay ke Git; dokumentasikan; preflight/update docs |
| User ingin QR di dalam aplikasi | Perubahan UX tidak diterima | Keputusan sudah mengarah ke Checkout; ADR/PRD diperbarui; bisa ditinjau ulang sebelum eksekusi |

### 9.2 Keputusan yang dibutuhkan sebelum eksekusi

1. **Test access guard:** Cloudflare Access email OTP, IP allowlist, atau tetap publik? (Rekomendasi: Access/allowlist untuk halaman reservasi + admin selama testing; webhook tetap terbuka.)
2. **Domain production:** apakah production memakai server/DB yang sama atau deployment/domain terpisah? (Rekomendasi: staging di `sandbox.*`, production di domain final dengan DB clean.)
3. **Izin aktivasi QRIS production:** apakah agent boleh mengklik **Aktifkan** di dashboard production, atau user yang melakukannya? (Butuh keputusan segera.)
4. **Production Client ID/Secret:** kapan dan oleh siapa diambil dari dashboard production (mungkin perlu OTP).
5. **Backup off-site:** setujui pengaktifan rclone/remote dan target bucket; tanpa ini production belum memenuhi go-live gate.
6. **Deploy baseline terbaru:** setuju bahwa `main` terbaru (termasuk perubahan menu/galeri/pesan antar) ikut di-deploy, atau ingin rilis pembayaran saja dari `ea5226b`?
7. **Email production:** tetap `disabled` (tidak ada email tiket) atau aktifkan Resend? Tidak memblokir QRIS.
8. **Retire QRIS Direct:** setuju menghapus kode/config direct setelah Checkout stabil; legacy `/v1/orders` tetap sementara.

### 9.3 Yang akan dilakukan agent begitu plan disetujui

- Branch fitur dari `main` terbaru, snapshot overlay server, migrasi, implementasi backend/frontend, test, docs.
- Menjalankan E2E sandbox, deploy staging, migrasi data, backup, dan cutover production setelah gate terpenuhi.
- Meminta persetujuan spesifik sebelum: aktivasi QRIS production (jika tidak didelegasikan), transaksi live production, restore/cleanup data, perubahan WAF/Access.
- Tidak memakai MCP; tidak memakai Payment Link manual; tidak menggunakan ulang kredensial lama yang pernah terekspos.

---

## 10. Lampiran

### A. Contoh backup dan restore (pre-change)

Jalankan di server, bukan dari laptop. Pastikan direktori backup 700 dan file 600.

```bash
mkdir -p /home/serverops/backups/pre-doku-checkout
chmod 700 /home/serverops/backups/pre-doku-checkout
cd /home/serverops/Tentang-Kopi-by-Tren/deploy

docker compose exec -T postgres sh -lc \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > /home/serverops/backups/pre-doku-checkout/kopi-pre-$(date +%Y%m%d-%H%M%S).dump
chmod 600 /home/serverops/backups/pre-doku-checkout/*.dump
```

Backup tambahan:

- `.env` dan `deploy/secrets/` (chmod 600, tidak keluar server).
- Patch/git archive overlay deploy + `src/content/request-core.ts`.
- Image tag dan output `docker compose ps`.

### B. Referensi DOKU

- [DOKU Checkout — Backend Integration](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/backend-integration)
- [DOKU Checkout — Supported Payment Methods](https://developers.doku.com/accept-payments/doku-checkout/configuration/supported-payment-methods)
- [DOKU Checkout — Simulate Payment and Notification](https://developers.doku.com/accept-payments/doku-checkout/integration-guide/simulate-payment-and-notification)
- [DOKU Checkout — Order Status for Checkout Page](https://developers.doku.com/accept-payments/doku-checkout/order-and-notification-handling/order-status-for-checkout-page)
- [DOKU Check Status API — Non-SNAP](https://developers.doku.com/get-started-with-doku-api/check-status-api/non-snap)
- [DOKU Non-SNAP Signature](https://developers.doku.com/get-started-with-doku-api/signature-component/non-snap/signature-component-from-request-header)
- [Payment Link (no-integration) — tidak dipakai](https://docs.doku.com/accept-payments/no-integration-products/payment-link)

### C. Catatan evidence PoC (24 Des 2026)

- `POST /checkout/v1/payment` sandbox → HTTP 200, `payment.url` ada.
- Halaman `payment.url` → QRIS-only (`Scan QR Code to Pay`, NMID, invoice, total).
- `GET /orders/v1/status/{invoice}` sandbox → HTTP 200, `order.status=ORDER_GENERATED`, `transaction.status=PENDING`, `service.id=SCAN_CODE`, `channel.id=QRIS`.
- QRIS simulator → UI `SCAN QR`/`UPLOAD QR`/`INPUT QR`.
- Pembaruan 24 Des 2026: pembayaran sandbox penuh via QRIS simulator berhasil; lihat §11.

### D. Prinsip yang tidak boleh dilanggar

- Hanya bukti sukses terverifikasi yang boleh membuat reservasi `confirmed`.
- Harga/nominal dihitung server; klien tidak dipercaya.
- Resource claim/slot tetap dikunci database; jangan mengubah logika `EXCLUDE`.
- Jangan memanggil DOKU dari request polling pelanggan; worker yang memanggil DOKU.
- Jangan log secret, token, signature, atau URL pembayaran lengkap.
- Jangan menghapus data/seed lama tanpa backup dan persetujuan.
- Jangan reset working tree server yang berisi overlay deployment.

## 11. Status eksekusi — 24 Desember 2026

### Selesai

- Branch `fitur/doku-checkout-qris` dari `main` `da065e9`; overlay server di-commit `3ad58e4`; backend `1d05101`; frontend `503f78e`; docs `cc94558` + commit status ini. Source server sudah di branch ini; image staging `kopi-backend/kopi-web:20261224-503f78e`.
- Backend: DOKU Checkout `POST /checkout/v1/payment` + Check Status, QRIS-only, Request-Id+body disimpan sebelum network, `checkout_url`/`payment_product`/migrasi 000012, webhook verifier non-SNAP, hanya SUCCESS yang mengubah state, reconcile/expiry/queue refresh, mock gateway, classifier error; paket `internal/qris` dihapus.
- Frontend/OpenAPI: `PaymentState.checkoutUrl`, `api-types` sinkron, CTA DOKU di StepReview, QR pembayaran dihapus, QR check-in tetap, copy payment, test reservasi; ditambah guard hidrasi draft di `ReservationFlow` agar reload/return tidak menimpa draft dengan `emptyDraft`.
- Test: backend `go test -count=1 -p 1 ./...` hijau + `go vet`; frontend `api:types:check`, `typecheck`, `lint`, `npm test` 31/31, `build` lulus. `format:check` tetap merah karena baseline EOL CRLF repo-wide (bukan error isi).
- Deploy staging: preflight 0 error (warning email/off-site), build, migrasi schema 12, seed, smoke publik lulus, webhook tanpa signature 401, `/metrics` 404.
- E2E sandbox (24 Des 2026): reservasi `TK-1224-KA5` → Checkout QRIS-only DOKU invoice `PAY-TK-1224-KA5` Rp500.000 → QRIS Simulator referensi `TW20261224210013015331` → webhook `processed` (inbox) → reservasi `confirmed`/attempt `paid` 21:00:13 WIB, audit `payment_confirmed`, notifikasi customer+staff dibuat `disabled`, klaim slot aktif. `GO TO MERCHANT` kembali ke `/meeting-room/reservasi`; tiket + QR check-in tampil.
- Dokumen: ADR 0001, `Docs/doku-checkout.md`, PRD addendum, README, HANDOFF, DEPLOY, AIMEMORY.

### Belum / menunggu

- **QRIS production**: diajukan 24 Des 2026 20:25 WIB; status dashboard masih `UPDATING` per 21:05 WIB. Perlu approval/aktivasi DOKU.
- **Domain production**: `tentangkopibytren.web.id` belum memiliki A/CNAME tunnel; route Cloudflare perlu ditambahkan. Domain sandbox masih dipakai staging.
- **Kredensial production**: Client ID `BRN-0236-1795255711356` terlihat; Active Secret Key perlu Reveal/OTP di dashboard production. Belum diambil.
- **Backup off-site**: `secrets/rclone.conf` tidak ada dan `RCLONE_REMOTE` kosong; backup lokal manual pre-change ada di `/home/serverops/backups/doku-checkout-20261224-202259`. Preflight mengeluarkan warning.
- **Email production**: `EMAIL_PROVIDER=disabled`; Resend belum dikonfigurasi. Tiket tetap tampil di layar; notifikasi email tidak terkirim.
- **Data test staging**: DB saat ini berisi 1 reservasi uji (`TK-1224-KA5`) beserta attempt/event/job/notifikasi; 6 guest session lama. Wajib dibersihkan/di-restore sebelum production.
- **Production cutover BELUM dijalankan** sesuai instruksi user (server sama; sandbox dihapus dan DB dibersihkan nanti saat production; jangan switch ke production sebelum diminta).

### Keputusan / akses yang dibutuhkan

1. Aktivasi QRIS production (approval DOKU) — status `UPDATING`.
2. Konfirmasi domain production dan akses/route Cloudflare untuk `tentangkopibytren.web.id` (atau domain lain).
3. OTP Reveal Key / Secret Key DOKU production (atau user mengambil sendiri dan memasang di `.env`).
4. Target backup off-site (rclone remote/bucket) + kredensial.
5. Apakah email production tetap `disabled` atau diaktifkan dengan Resend.
6. Izin final untuk cutover production dan transaksi uji nyata kecil; data test akan dibersihkan setelah backup.

### Langkah cutover (setelah gate di atas)

Ikuti §7.3; ringkas: backup DB+env terbaru → siapkan domain/kredensial/off-site → set `PAYMENT_MODE=production`, base URL production, domain production, image tag baru → deploy → healthz/smoke/webhook 401 → bersihkan data test (setelah backup) → transaksi QRIS produksi kecil + verifikasi tiket/admin → aktifkan backup off-site → monitor.

## 12. Pembaruan persiapan cutover — 24 Desember 2026 (~23:00 WIB)

- Domain `tentangkopibytren.web.id` sudah di-route Cloudflare ke tunnel; `/healthz` 200. Karena Caddy menerima host apa pun, domain production sementara menyajikan staging mode `sandbox` sampai cutover.
- Secret Key production berhasil diambil via OTP dan disimpan di `deploy/secrets/doku-production.json` (600) + salinan backup. Validasi CheckStatus read-only ke `api.doku.com` → 404 `data_not_found` (kredensial/signature/base URL diterima).
- Probe `POST /checkout/v1/payment` production (Rp1.000, tidak dibayar) → HTTP 400 `PAYMENT CHANNEL IS INACTIVE`; QRIS production masih `UPDATING` (diajukan 20:25 WIB). Order probe tidak dibayar dan akan kedaluwarsa.
- CheckStatus sandbox untuk invoice terbayar `PAY-TK-1224-KA5` → HTTP 200, `order.status=ORDER_GENERATED`, `transaction.status=SUCCESS` (2026-12-24T14:00:13Z), `channel.id=QRIS`, `service.id=SCAN_CODE`, `original_request_id` sama dengan `external_request_id`; jalur rekonsiliasi fallback tervalidasi.
- Backup pre-cutover: `/home/serverops/backups/doku-checkout-20261224-precutover` (`db-staging-precutover.dump`, `deploy.env.precutover`, `secrets.tgz`, status git/image/ps).
- DB staging sudah dibersihkan: semua tabel transaksi 0; seed/admin tetap `admin_users=1`, `menu_categories=6`, `menu_items=77`, `reservation_packages=2`, `reservation_options=11`, `resources=1`, `site_settings=1`, `schema_migrations=1` (v12).
- `.env` production pending ada di backup dir (`deploy.env.production.pending`) dengan domain/URL production, `PAYMENT_MODE=production`, `DOKU_BASE_URL=https://api.doku.com`, Client ID/Secret production, `IMAGE_TAG=20261224-prod-503f78e`; dry-run preflight production lulus 0 error. `.env` aktif tetap mode sandbox.
- Keputusan user: domain production `tentangkopibytren.web.id` (route ditambahkan user); backup off-site ditunda (cukup lokal untuk sekarang); email tetap `disabled`; cutover boleh otomatis setelah gate siap, tetapi user dikabari sebelum transaksi QRIS nyata.
- Gate yang tersisa: QRIS production ACTIVE. Paket minimum uji live adalah `meeting-room-2-jam` Rp500.000 (F&B min spend Rp1.250.000); perlu konfirmasi user sebelum pembayaran nyata.
- Skrip cutover siap-jalan: `/home/serverops/backups/doku-checkout-20261224-precutover/run-cutover.sh` (gate probe Checkout 200 → stop api/worker → backup final → cleanup SQL → pasang `.env` production → `deploy.sh` → verifikasi health/webhook/schema). Script akan membatalkan diri bila probe masih `PAYMENT CHANNEL IS INACTIVE`.
- Pembayaran QRIS production harus dilakukan user dengan aplikasi QRIS nyata (QRIS Simulator hanya untuk sandbox); agent dapat membuat reservasi/order dan menyiapkan QR, tetapi tidak dapat membayar atas nama user.

## 13. Bukti live test video & restore drill — 25 Desember 2026

- Video live test alur reservasi (76 dtk, 1440×900, MP4) direkam di domain live `tentangkopibytren.web.id` dalam mode sandbox: beranda → scroll bagian Meeting Room → klik CTA “Cek ketersediaan & reservasi” → pilih jadwal (27 Des 2026 10.00–12.00) → isi data → pilih 5 minuman (2 Affogato, Americano, Cafe Latte, Cappuccino) → tinjau → setujui → konfirmasi → halaman DOKU Checkout QRIS-only invoice `PAY-TK-1225-AN7` Rp500.000. Loading DOKU (~12 dtk) dipotong dari video; file `tmp/reservasi-live-test-final.mp4` di workspace.
- Rekaman membuat reservasi uji `TK-1225-AN7`; DB live kemudian dibersihkan kembali (semua tabel transaksi 0; seed/admin utuh).
- Temuan UX pra-ada: link “Reservasi” di dropdown “Tentang Kopi” terhalang overlay hero di viewport 1440×900 dan Chrome yang diuji; jalur CTA bagian Meeting Room berfungsi. Tidak diubah dalam scope pembayaran; perlu perbaikan terpisah.
- Restore drill: `db-staging-precutover.dump` dipulihkan ke DB sementara `kopi_restore_drill` → schema 12, `TK-1224-KA5` confirmed/paid, seed utuh; DB drill dihapus. Bukti di `/home/serverops/backups/doku-checkout-20261224-precutover/restore-drill.txt`.
- Watcher cutover tetap berjalan; QRIS production masih `UPDATING` saat bukti ini dicatat.

## 14. Addendum 26 Desember 2026 — DOKU Checkout QRIS untuk pesanan meja

### 14.1 Keputusan user

- Target: pemesanan menu/minuman dari meja `/meja/<token>`.
- Metode: **DOKU Checkout QRIS-only** untuk pesanan QRIS baru, ditambah opsi
  **bayar di kasir** yang sudah ada.
- **QRIS statis kafe tidak dipakai untuk pesanan baru**; kode/field legacy hanya
  dipertahankan untuk baris lama dan tes kompatibilitas.
- Server tetap mode `sandbox`; cutover production tidak dilakukan. QRIS
  production masih `PAYMENT CHANNEL IS INACTIVE` per 26 Des 2026.

### 14.2 Implementasi

- **Data:** migrasi `000013_table_order_checkout` membuat `payment_attempts`
  polymorphic: `reservation_id` nullable (unik tetap), kolom baru
  `table_order_id` unik + FK, FK komposit `(table_order_id, amount)` ke
  `table_orders(id, total)`, dan check tepat satu target. Tidak ada backfill.
- **Backend payment:** invoice `PAY-TO-YYYYMMDD-NNN`; customer nama saja; return
  URL `PUBLIC_BASE_URL/meja/<token>?v=status`; Checkout/CheckStatus/webhook
  memakai `payment.Service` yang sama (`Generate`, `Reconcile`,
  `ProcessWebhook`, `applyEvidence` bercabang reservasi/pesanan meja);
  `QueueTableOrderRefresh` + endpoint `POST /v1/table-orders/{id}/payment-refresh`.
- **Status pesanan:** sukses valid + nominal cocok + `awaiting_payment` →
  attempt `paid`, pesanan `queued`, `paid_by=doku`, `paid_at`; telat/mismatch →
  `payment_review` + `payment_attempts paid`; gagal terminal create → attempt
  `failed`, pesanan tetap `awaiting_payment` (pelanggan dapat memilih kasir);
  pembatalan/expiry menandai attempt `expired`; klaim "Saya sudah bayar" dan
  "Belum masuk" ditolak untuk pesanan DOKU. Fallback manual kasir "Uang masuk"
  tetap bekerja.
- **API/UI:** `payment.provider` (`doku`/`static`), `payment.checkoutUrl`,
  state DOKU (`preparing|pending|unknown|failed|paid|expired|closed`); PayView
  menampilkan CTA DOKU + "Periksa status pembayaran" (tanpa QR gambar/ketik
  nominal/klaim); StatusView, TableOrdering, CartView, admin QrisCheck
  disesuaikan; OpenAPI + api-types diperbarui.
- **Legacy:** wiring `cmd/api` tidak lagi memuat QRIS statis untuk pesanan baru;
  `order.payment.provider=static` + QRIS statis/klaim tetap didukung untuk
  baris lama. `ORDER_QRIS_PAYLOAD` tidak memengaruhi pesanan baru saat DOKU
  aktif.
- **Dokumen:** README, `Docs/doku-checkout.md`, HANDOFF, AIMEMORY,
  `deploy/.env.example`, `backend/.env.example`, `Docs/DEPLOY-CLOUDFLARE.md`.

### 14.3 Test

- Backend: test baru `payment/table_order_payment_test.go` (Generate + webhook
  ganda, rekonsiliasi, expiry + pembayaran telat, kegagalan terminal + fallback
  kasir), `tableorder/doku_test.go` (attempt/job, state, klaim ditolak, batal
  mengakhiri attempt, QRIS nonaktif tanpa gateway),
  `httpapi/doku_table_order_integration_test.go` (DTO, refresh 202, CSRF,
  isolasi sesi, klaim 409). `go test ./...` dan `go vet ./...` lulus.
- Frontend: `api:types:check`, `typecheck`, `lint`, unit (34/34), `build` lulus;
  `tests/order-flow.mjs` diperbarui untuk alur DOKU mock.
- E2E sandbox nyata: **lihat 14.4**.

### 14.4 Deploy staging + bukti E2E sandbox

- **Backup pre-deploy:** `/home/serverops/backups/doku-checkout-20261226-185750-tableorder-predeploy`
  (dump DB, env, secrets, status git/image). Baseline sebelum deploy: schema 12,
  10 meja, 4 reservasi, 1 order kasir (`Taya`, Rp32.000, `awaiting_cashier`),
  4 payment attempt reservasi, 1 admin, 77 menu.
- **Deploy staging 26 Des 2026 19:08 WIB:** `git pull --ff-only` ke `6e86956`,
  image `kopi-backend/kopi-web:20261226-6e86956`, migrasi schema **v13**,
  seed idempotent, smoke publik lulus, API/worker/web healthy. Data pengguna
  tetap 10 meja, 4 reservasi, 1 order; `payment.qris=true`, `cashier=true`,
  `paymentMinutes=30` untuk Meja 01.
- **E2E order 002 (API + browser + simulator):** dibuat lewat UI
  `/meja/<token>` Meja 01, total Rp21.500, invoice `PAY-TO-20261226-002`;
  halaman DOKU Checkout QRIS-only tampil di Chrome asli; QR dibayar lewat
  QRIS Simulator sandbox, referensi `TW20261226191433049921`. Webhook masuk
  inbox `processed` (signature valid), attempt `paid`, order `queued`,
  `paid_at=19:14:33 WIB`, `paid_by=doku`, `queued_at=19:14:34 WIB`;
  audit `table_order_qris_confirmed`, event webhook `paid`. Rekonsiliasi
  periodik juga mencatat event `pending` selama halaman menunggu.
- **E2E order 003 (alur UI penuh di Chrome asli):** dibuat lewat UI, invoice
  `PAY-TO-20261226-003`; QRIS Simulator referensi
  `TW20261226191609043996`; webhook `processed` 19:16:10 WIB; order `queued`.
  Setelah kembali, pelanggan otomatis diarahkan ke
  `/meja/<token>?v=status` dan UI menampilkan “Pesananmu sudah masuk.”,
  “Lunas · QRIS”, serta “Lunas lewat QRIS DOKU.” tanpa error console.
  Tangkapan layar di `tmp/meja-live-shots/` (workspace):
  `full-01-pay.png`, `full-02-doku.png`, `full-03-qr.png`,
  `full-04-sim-paid.png`, `full-05-status-paid.png`.
- **Cleanup data uji:** setelah dump post-E2E
  (`db-post-e2e-with-test-orders.dump`), hanya order uji `002`/`003`
  beserta attempt/event/audit/inbox/job-nya yang dihapus dengan ID eksplisit;
  counter harian dikembalikan ke 1. Verifikasi pasca-cleanup: schema 13,
  10 meja, 4 reservasi, 1 order (`Taya`), 4 attempt reservasi, 1 admin,
  77 menu; inbox 0. Bukti di
  `/home/serverops/backups/doku-checkout-20261226-185750-tableorder-predeploy/`
  (`e2e-evidence-preliminary.txt`, `e2e-cleanup-verification.txt`,
  screenshot E2E).
- **Catatan:** login admin live tidak diuji karena kredensial staf tidak
  tersedia di sesi ini; jalur admin (Cek QRIS DOKU pending/review, fallback
  “Uang masuk”, `Belum masuk` ditolak untuk DOKU) diverifikasi lewat test
  backend + UI mock Playwright. QRIS production masih nonaktif; tidak ada
  transaksi production.

### 14.5 Gate yang tersisa

- QRIS production masih nonaktif; cutover production tetap ditunda.
- Belum ada transaksi QRIS production nyata untuk reservasi maupun pesanan
  meja. Setelah DOKU mengaktifkan QRIS production, ulangi E2E dengan uang nyata
  kecil dan verifikasi tiket/antrean/admin.
- QRIS statis legacy tetap ada di kode untuk kompatibilitas; penghapusan total
  dapat dilakukan terpisah setelah dipastikan tidak ada baris lama.
