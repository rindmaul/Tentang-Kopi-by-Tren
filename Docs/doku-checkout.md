# Integrasi DOKU Checkout — QRIS-only Reservasi dan Pesanan Meja

Dokumen ini menjelaskan integrasi pembayaran aktif untuk **reservasi meeting room** dan **pesanan dari meja** (`/meja/<token>`): **DOKU Checkout** dengan channel **QRIS saja**, ditambah opsi **bayar di kasir** untuk pesanan meja. Untuk legacy `/v1/orders` (VA/DOKU Wallet) lihat `Docs/doku-integration.md`; QRIS statis kafe hanya dipertahankan untuk baris pesanan meja lama dan tidak dipakai untuk pesanan baru.

Keputusan arsitektur: `Docs/adr/0001-doku-checkout-qris.md`.

## 1. Produk dan alur

- API: `POST /checkout/v1/payment` (sandbox `https://api-sandbox.doku.com`, production `https://api.doku.com`).
- Auth: `Client-Id`, `Request-Id`, `Request-Timestamp`, `Signature` (HMAC-SHA256 non-SNAP), `Digest`.
- Channel: `payment.payment_method_types = ["QRIS"]`.
- Pelanggan diarahkan ke `response.payment.url`; QR ditampilkan oleh DOKU.
- Kembali ke `PAYMENT_RETURN_URL` setelah membayar; frontend memulihkan reservasi dari localStorage + sesi tamu.
- Webhook: `POST /v1/payments/doku/notification` (path tetap; diverifikasi sebelum parsing).
- Check Status: `GET /orders/v1/status/{invoice_number}`.

Alur:

1. `POST /v1/reservations` membuat reservasi, klaim slot, payment attempt (`queued`) dan job `payment_generate`.
2. Worker `Generate` menyusun body Checkout, menyimpan `Request-Id` + body, lalu memanggil DOKU.
3. Sukses: attempt `pending`, `checkout_url`, `expires_at`, `payment_product=doku_checkout_qris` disimpan. Frontend menampilkan CTA “Buka halaman pembayaran QRIS”.
4. Pelanggan membayar di halaman DOKU.
5. Webhook/rekonsiliasi menghasilkan bukti; `applyEvidence` mengonfirmasi reservasi hanya jika bukti sukses valid, nominal cocok, klaim aktif, dan masih dalam tenggang.
6. `StepDone` menampilkan tiket dan QR **check-in** (bukan QR pembayaran).

### 1.1 Pesanan dari meja

- `POST /v1/table-orders` dengan `paymentMethod=qris` membuat pesanan
  `awaiting_payment`, payment attempt DOKU (`table_order_id`), dan job
  `payment_generate`. Invoice memakai `PAY-TO-YYYYMMDD-NNN`.
- Worker mengisi `payment.checkoutUrl`; pelanggan membuka halaman DOKU
  Checkout QRIS-only dari halaman `/meja/<token>`. `callback_url` diarahkan ke
  `PUBLIC_BASE_URL/meja/<token>?v=status`, sehingga pelanggan kembali ke status
  pesanan di meja yang sama. Customer DOKU hanya berisi nama.
- Webhook (atau rekonsiliasi) dengan `transaction.status=SUCCESS` menandai
  attempt `paid` dan pesanan `queued` (`paid_by=doku`, `paid_at` terisi)
  sehingga langsung masuk antrean barista. Tidak ada klaim manual "Saya sudah
  bayar" untuk pesanan baru.
- Pembayaran yang masuk setelah pesanan dibatalkan/kedaluwarsa atau nominalnya
  tidak cocok masuk `payment_review` untuk ditinjau kasir. Pembayaran DOKU yang
  sudah tercatat tidak dapat diubah menjadi "belum masuk".
- `POST /v1/table-orders/{id}/payment-refresh` (guest + CSRF) mengantrekan
  rekonsiliasi; frontend memanggilnya lewat tombol "Periksa status pembayaran".
- Opsi **bayar di kasir** tidak berubah: pesanan `awaiting_cashier`, tanpa
  payment attempt; kasir mencatat uang masuk secara manual.
- QRIS statis kafe (`provider=static`) hanya untuk baris lama: klaim manual
  `payment-claim`, jalur Cek QRIS, dan `payment.state` lama tetap didukung.
  Wiring server dengan DOKU aktif tidak memuat QRIS statis untuk pesanan baru.

## 2. Konfigurasi

| Variabel | Nilai |
| --- | --- |
| `PAYMENT_MODE` | `mock` / `sandbox` / `production` |
| `DOKU_CLIENT_ID` | Client ID DOKU environment terkait |
| `DOKU_SECRET_KEY` | Secret Key DOKU environment terkait |
| `DOKU_BASE_URL` | `https://api-sandbox.doku.com` atau `https://api.doku.com` |
| `PUBLIC_BASE_URL` | origin publik, untuk `override_notification_url` dan return URL `/meja/<token>?v=status` |
| `PAYMENT_RETURN_URL` | halaman kembali, default `/meeting-room/reservasi` |
| `DOKU_SIGNATURE_SEPARATOR` | `newline` (default) |
| `DOKU_TIMEOUT_SECONDS` | timeout HTTP, default 10 detik |

Validasi start menolak campuran mode/base URL. `PAYMENT_MODE=production` hanya boleh dengan `APP_ENV=production`. `DOKU_MERCHANT_ID`, `DOKU_TERMINAL_ID`, `DOKU_PRIVATE_KEY`, dan `DOKU_POSTAL_CODE` tidak lagi dibutuhkan reservasi.

Mode `mock` (development/test) mengembalikan `pending` tanpa `checkoutUrl`, lalu `CheckStatus` sukses setelah 3 detik. Mode mock tidak aktif di production.
Untuk pesanan meja, `ORDER_QRIS_PAYLOAD` tidak dipakai saat DOKU aktif; variabel itu hanya fallback QRIS statis legacy.

## 3. Request Checkout

Body disusun server-side; angka dalam rupiah bulat; `payment_due_date` dalam menit:

```json
{
  "order": {
    "amount": 500000,
    "invoice_number": "PAY-<kode reservasi>",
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
    "name": "<nama>",
    "email": "<email>",
    "phone": "<telepon>"
  },
  "additional_info": {
    "override_notification_url": "https://<domain>/v1/payments/doku/notification"
  }
}
```

- `invoice_number` = `payment_attempts.merchant_reference`.
- Untuk pesanan meja, `invoice_number` = `PAY-TO-YYYYMMDD-NNN`,
  `callback_url*` = `PUBLIC_BASE_URL/meja/<token>?v=status`, dan `customer`
  hanya berisi `name` (DOKU sandbox menerima customer tanpa email/telepon).
- `payment_due_date` dihitung dari sisa deadline reservasi, minimal 1 menit.
- `expires_at` = nilai lebih awal antara `payment.expired_date` DOKU dan deadline reservasi.
- `Request-Id` disimpan di `external_request_id`; body persis disimpan di `request_body` sebelum panggilan jaringan.
- Respons divalidasi: `payment.url` wajib HTTPS dan host DOKU (`doku.com`/`*.doku.com`); invoice/nominal/metode yang dikirim DOKU tidak boleh berbeda; metode harus QRIS.

## 4. Notifikasi dan status

### 4.1 Mapping status

| DOKU | Aplikasi |
| --- | --- |
| `transaction.status=SUCCESS` | `paid` + reservasi `confirmed` (setelah validasi nominal/klaim/tenggang) |
| `transaction.status=SUCCESS` (pesanan meja) | attempt `paid` + pesanan `queued` (+ `paid_by=doku`); telat/mismatch menjadi `payment_review` |
| `order.status=ORDER_GENERATED` / `ORDER_RECOVERED`, `transaction.status=PENDING`/`TIMEOUT`/`REDIRECT` | tidak mengubah state; event dicatat |
| `transaction.status=EXPIRED`, `order.status=ORDER_EXPIRED` | tidak mengubah state dari webhook; expiry dijalankan sweeper (`ExpireDue` untuk reservasi, `ExpireUnpaid` untuk pesanan meja) |
| `FAILED` / `REFUNDED` | tidak mengubah state; event dicatat |
| status tak dikenal | tidak mengubah state; log/karantina bila payload invalid |

Hanya bukti sukses yang dapat melepas/mengonfirmasi pembayaran. Pembayaran yang datang setelah klaim dilepas atau nominal tidak cocok tetap masuk `payment_review` lewat `applyEvidence`.

### 4.2 Verifikasi

- Header wajib: `Client-Id`, `Request-Id`, `Request-Timestamp`, `Signature`; Client ID harus cocok dengan konfigurasi.
- Signature non-SNAP dihitung atas body mentah + path merchant; verifikasi dilakukan sebelum parsing.
- Timestamp yang jauh di masa depan ditolak; timestamp lama tetap diterima untuk retry DOKU.
- Inbox idempotent `(provider, merchant_id, request_id)` + hash body. Request ID sama dengan body berbeda dikarantina.
- Respons 503 saat DB gagal agar DOKU retry; 200 hanya setelah inbox/job tersimpan.
- Cloudflare/WAF harus meloloskan path webhook dan tidak boleh mengubah/menantang request DOKU.

### 4.3 Rekonsiliasi

- `payment-reconcile` memanggil Check Status berdasarkan invoice; 404/order belum ada dianggap pending/no-op.
- `payment-refresh` (reservasi) dan `POST /v1/table-orders/{id}/payment-refresh` (pesanan meja) hanya mengantrekan rekonsiliasi; tidak membuat Checkout baru.
- Pemulihan crash `creating` menjadi `unknown` tanpa membuat order kedua.
- Error create: auth/konfigurasi (401/403/404) dikembalikan ke antrean; penolakan validasi (400/422) menggagalkan reservasi dan melepas klaim, sedangkan pada pesanan meja attempt ditandai `failed` dan pelanggan dapat beralih ke kasir/membatalkan; timeout/5xx/409/respons invalid menjadi `unknown`.

## 5. Data

Migrasi `000012`:

- `payment_attempts.payment_product` — `qris_direct` (lama) atau `doku_checkout_qris`;
- `payment_attempts.checkout_url` — URL pembayaran DOKU.

Baris lama tidak diubah; `qr_content` tetap tersimpan untuk audit. Tidak ada backfill transaksi.

Migrasi `000013` (pesanan meja):

- `payment_attempts.reservation_id` menjadi nullable dan tetap unik;
- `payment_attempts.table_order_id` unik, FK ke `table_orders(id)` dengan
  `ON DELETE CASCADE`;
- FK komposit `(table_order_id, amount)` ke `table_orders(id, total)` dan check
  bahwa setiap attempt menargetkan tepat satu reservasi ATAU satu pesanan;
- tidak ada backfill: pesanan meja lama memakai QRIS statis tanpa attempt DOKU.

Respons API pesanan meja memuat `payment.provider` (`doku`/`static`) dan
`payment.checkoutUrl`; untuk `doku`, `payment.state` salah satu dari
`preparing`, `pending`, `unknown`, `failed`, `paid`, `expired`, `closed`.

## 6. Operasional

- DOKU production: pastikan layanan **QRIS** aktif di Settings → Service, dan Client ID/Secret production terpasang.
- Production/sandbox notification URL: arahkan ke `/v1/payments/doku/notification`; request juga mengirim override.
- Backup DB sebelum migrasi/cutover dan sebelum membersihkan data test. Wajibkan backup off-site untuk production.
- Metrik internal: `/metrics` (jangan publik). Pantau job payment, payment review, pembayaran lewat deadline, heartbeat worker.
- Dry-run sandbox: buat reservasi → buka Checkout → bayar via QRIS Simulator → cek tiket/DB/webhook.
- Dry-run sandbox pesanan meja: buka `/meja/<token>` → pilih menu → QRIS →
  buka Checkout → bayar via QRIS Simulator → verifikasi webhook, status
  `queued`, audit, dan antrean barista. Jangan menghapus data pengguna saat
  pengujian; gunakan meja yang sudah ada.

## 7. Bukti E2E sandbox — 24 Desember 2026

- Branch `fitur/doku-checkout-qris`, image staging `20261224-503f78e`, schema v12.
- Reservasi `TK-1224-KA5` dibuat lewat UI staging; CTA membuka halaman DOKU Checkout QRIS-only invoice `PAY-TK-1224-KA5` total Rp500.000.
- Pembayaran via QRIS Simulator (referensi `TW20261224210013015331`); webhook masuk inbox `processed`; reservasi `confirmed`, attempt `paid` pada 21:00:13 WIB; audit `payment_confirmed`; klaim aktif.
- `GO TO MERCHANT` kembali ke `/meeting-room/reservasi`; tiket confirmed + QR check-in tampil. Notifikasi email tercatat `disabled`.
- Belum: transaksi production (QRIS production masih `UPDATING`) dan cutover domain/kredensial/off-site.

## 8. Bukti E2E sandbox pesanan meja — 26 Desember 2026

- Branch `fitur/doku-checkout-qris`, commit `6e86956`, image staging
  `20261226-6e86956`, schema **v13**. Backup pre-deploy:
  `/home/serverops/backups/doku-checkout-20261226-185750-tableorder-predeploy`.
- Data pengguna dipertahankan: 10 meja, 4 reservasi, 1 order kasir (`Taya`,
  Rp32.000); tidak ada data pengguna yang dihapus.
- Order uji `002` (Meja 01, Rp21.500, invoice `PAY-TO-20261226-002`) dibuat
  lewat UI; halaman DOKU Checkout QRIS-only tampil di Chrome asli; QR dibayar
  via QRIS Simulator sandbox (referensi `TW20261226191433049921`). Webhook
  masuk inbox `processed` (signature valid), attempt `paid`, order `queued`
  (`paid_at` 19:14:33 WIB, `paid_by=doku`), audit
  `table_order_qris_confirmed`.
- Order uji `003` (invoice `PAY-TO-20261226-003`) menjalani alur UI penuh:
  QRIS Simulator referensi `TW20261226191609043996`; setelah kembali ke
  `/meja/<token>?v=status`, UI menampilkan “Pesananmu sudah masuk.”,
  “Lunas · QRIS”, dan timeline “Lunas lewat QRIS DOKU.” tanpa error console.
- Bukti tambahan: screenshot `full-01-pay.png`–`full-05-status-paid.png` dan
  `e2e-evidence-preliminary.txt`/`e2e-cleanup-verification.txt` di folder
  backup di atas. Setelah dump post-E2E, hanya order/attempt/event/audit/inbox/
  job uji `002`/`003` yang dibersihkan; counter harian dikembalikan ke 1.
- Login admin live tidak diuji (kredensial staf tidak tersedia); jalur admin
  DOKU pending/review diverifikasi lewat test backend dan UI mock Playwright.
- Belum: transaksi QRIS production (layanan QRIS production masih nonaktif).
