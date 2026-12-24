# Integrasi DOKU Checkout — QRIS-only Reservasi

Dokumen ini menjelaskan integrasi pembayaran reservasi yang aktif: **DOKU Checkout** dengan channel **QRIS saja**. Untuk legacy `/v1/orders` (VA/DOKU Wallet) lihat `Docs/doku-integration.md`.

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

## 2. Konfigurasi

| Variabel | Nilai |
| --- | --- |
| `PAYMENT_MODE` | `mock` / `sandbox` / `production` |
| `DOKU_CLIENT_ID` | Client ID DOKU environment terkait |
| `DOKU_SECRET_KEY` | Secret Key DOKU environment terkait |
| `DOKU_BASE_URL` | `https://api-sandbox.doku.com` atau `https://api.doku.com` |
| `PUBLIC_BASE_URL` | origin publik, untuk `override_notification_url` |
| `PAYMENT_RETURN_URL` | halaman kembali, default `/meeting-room/reservasi` |
| `DOKU_SIGNATURE_SEPARATOR` | `newline` (default) |
| `DOKU_TIMEOUT_SECONDS` | timeout HTTP, default 10 detik |

Validasi start menolak campuran mode/base URL. `PAYMENT_MODE=production` hanya boleh dengan `APP_ENV=production`. `DOKU_MERCHANT_ID`, `DOKU_TERMINAL_ID`, `DOKU_PRIVATE_KEY`, dan `DOKU_POSTAL_CODE` tidak lagi dibutuhkan reservasi.

Mode `mock` (development/test) mengembalikan `pending` tanpa `checkoutUrl`, lalu `CheckStatus` sukses setelah 3 detik. Mode mock tidak aktif di production.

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
- `payment_due_date` dihitung dari sisa deadline reservasi, minimal 1 menit.
- `expires_at` = nilai lebih awal antara `payment.expired_date` DOKU dan deadline reservasi.
- `Request-Id` disimpan di `external_request_id`; body persis disimpan di `request_body` sebelum panggilan jaringan.
- Respons divalidasi: `payment.url` wajib HTTPS dan host DOKU (`doku.com`/`*.doku.com`); invoice/nominal/metode yang dikirim DOKU tidak boleh berbeda; metode harus QRIS.

## 4. Notifikasi dan status

### 4.1 Mapping status

| DOKU | Aplikasi |
| --- | --- |
| `transaction.status=SUCCESS` | `paid` + reservasi `confirmed` (setelah validasi nominal/klaim/tenggang) |
| `order.status=ORDER_GENERATED` / `ORDER_RECOVERED`, `transaction.status=PENDING`/`TIMEOUT`/`REDIRECT` | tidak mengubah state; event dicatat |
| `transaction.status=EXPIRED`, `order.status=ORDER_EXPIRED` | tidak mengubah state dari webhook; expiry dijalankan sweeper `ExpireDue` |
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
- `payment-refresh` (tombol “Periksa status pembayaran”) hanya mengantrekan rekonsiliasi; tidak membuat Checkout baru.
- Pemulihan crash `creating` menjadi `unknown` tanpa membuat order kedua.
- Error create: auth/konfigurasi (401/403/404) dikembalikan ke antrean; penolakan validasi (400/422) menggagalkan reservasi dan melepas klaim; timeout/5xx/409/respons invalid menjadi `unknown`.

## 5. Data

Migrasi `000012`:

- `payment_attempts.payment_product` — `qris_direct` (lama) atau `doku_checkout_qris`;
- `payment_attempts.checkout_url` — URL pembayaran DOKU.

Baris lama tidak diubah; `qr_content` tetap tersimpan untuk audit. Tidak ada backfill transaksi.

## 6. Operasional

- DOKU production: pastikan layanan **QRIS** aktif di Settings → Service, dan Client ID/Secret production terpasang.
- Production/sandbox notification URL: arahkan ke `/v1/payments/doku/notification`; request juga mengirim override.
- Backup DB sebelum migrasi/cutover dan sebelum membersihkan data test. Wajibkan backup off-site untuk production.
- Metrik internal: `/metrics` (jangan publik). Pantau job payment, payment review, pembayaran lewat deadline, heartbeat worker.
- Dry-run sandbox: buat reservasi → buka Checkout → bayar via QRIS Simulator → cek tiket/DB/webhook.

## 7. Bukti E2E sandbox — 24 Desember 2026

- Branch `fitur/doku-checkout-qris`, image staging `20261224-503f78e`, schema v12.
- Reservasi `TK-1224-KA5` dibuat lewat UI staging; CTA membuka halaman DOKU Checkout QRIS-only invoice `PAY-TK-1224-KA5` total Rp500.000.
- Pembayaran via QRIS Simulator (referensi `TW20261224210013015331`); webhook masuk inbox `processed`; reservasi `confirmed`, attempt `paid` pada 21:00:13 WIB; audit `payment_confirmed`; klaim aktif.
- `GO TO MERCHANT` kembali ke `/meeting-room/reservasi`; tiket confirmed + QR check-in tampil. Notifikasi email tercatat `disabled`.
- Belum: transaksi production (QRIS production masih `UPDATING`) dan cutover domain/kredensial/off-site.
