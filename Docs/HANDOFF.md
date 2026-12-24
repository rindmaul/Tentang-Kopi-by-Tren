# Handoff Operator — Tentang Kopi by TREN

Dokumen ini menjelaskan cara menjalankan, mendiagnosis, dan memulihkan sistem.
Spesifikasi lengkap ada di AIMEMORY.md dan openapi/openapi.yaml.

## 1. Status fase

| Fase | Status        | Catatan                                                                                                       |
| ---- | ------------- | ------------------------------------------------------------------------------------------------------------- |
| 0–11 | Selesai       | Baseline, kontrak, DB, katalog, reservasi, worker, DOKU adapter, pembayaran, pelanggan, staf, email, performa |
| 12   | Berjalan      | VPS + Cloudflare Tunnel + Caddy; smoke; backup lokal manual (off-site belum aktif)                              |
| 13   | **Berjalan**  | DOKU Checkout QRIS-only sandbox E2E + aktivasi layanan QRIS production                                        |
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
| `PUBLIC_BASE_URL`        | origin publik untuk callback/override notification          |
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
- Status pembayaran: `unpaid`, `pending`, `paid`, `failed`, `expired`,
  `unknown`, `review`; status reservasi: `awaiting_payment`, `confirmed`,
  `payment_review`, `expired`, `cancelled`, `payment_failed`.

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

## 9. Bukti pengujian terakhir (3 November 2026)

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
- VPS + Cloudflare Tunnel sudah berjalan, tetapi backup off-site (`RCLONE_REMOTE`)
  belum aktif; aktifkan sebelum go-live production.
- Tanpa HA; satu VPS. RPO target 1 jam, RTO 2 jam.
- Image belum dipin digest immutable.
- Tidak ada rate limit HTTP; uji 200 rps lokal tidak menggantikan uji VPS.
- WhatsApp, CMS, dan refund otomatis di luar cakupan.

## 11. Serah terima

1. Isi kredensial dan jalankan deployment sesuai Docs/DEPLOY.md.
2. Jalankan smoke + restore drill di VPS; simpan bukti.
3. Lanjutkan Fase 13 dengan transaksi DOKU sandbox asli dan bukti redacted.
4. Perbarui AIMEMORY.md setiap perubahan status.
