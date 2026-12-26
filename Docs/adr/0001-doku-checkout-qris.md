# ADR 0001 — DOKU Checkout QRIS-only untuk Pembayaran Reservasi dan Pesanan Meja

- **Status:** Accepted
- **Tanggal:** 24 Desember 2026
- **Pengganti:** persyaratan QRIS Direct/SNAP dan QR pembayaran di dalam halaman reservasi pada `Docs/PRD-reservasi-doku-postgres.md`
- **Terkait:** `Docs/doku-checkout.md`, `Docs/plans/2026-12-24-doku-checkout-qris.md`

> **Addendum 26 Desember 2026:** keputusan DOKU Checkout QRIS-only diperluas ke
> **pesanan dari meja** (`/meja/<token>`) untuk pesanan QRIS baru; opsi bayar
> di kasir tetap. QRIS statis kafe tidak dipakai untuk pesanan baru dan hanya
> dipertahankan untuk baris lama. `payment_attempts` kini melayani reservasi
> dan pesanan meja (migrasi `000013`, `table_order_id`); detail alur, bukti
> E2E sandbox, dan gate production ada di `Docs/plans/2026-12-24-doku-checkout-qris.md` §14.

## Konteks

Alur reservasi semula dirancang memakai **DOKU QRIS Direct (SNAP B2B)**: backend meminta QRIS ke DOKU, menyimpan payload QR, lalu browser merender QR tersebut di halaman reservasi. Implementasinya sudah ada, tetapi di sandbox:

- `DOKU_MERCHANT_ID` dan `DOKU_TERMINAL_ID` QRIS Direct tidak tersedia di dashboard;
- Payment Simulator DOKU tidak menyediakan channel QRIS untuk alur Direct;
- generate QRIS Direct karenanya belum bisa diuji end-to-end.

Sementara itu, akun DOKU sudah memiliki **DOKU Checkout** (hosted payment page). Pada 24 Desember 2026 diuji:

- `POST /checkout/v1/payment` berhasil dengan Client ID + Secret Key sandbox;
- `payment.url` langsung membuka halaman **QRIS-only** DOKU;
- Check Status untuk invoice Checkout mengembalikan `order.status=ORDER_GENERATED`, `transaction.status=PENDING`, channel QRIS;
- QRIS Simulator DOKU tersedia untuk pembayaran sandbox.

Tidak ada transaksi QRIS Direct nyata di production. Target produk adalah production dalam dua minggu dengan pembayaran **QRIS saja** dan jalur yang sederhana.

## Keputusan

1. Pembayaran reservasi memakai **DOKU Checkout API** (`POST /checkout/v1/payment`), bukan QRIS Direct.
2. Channel dikunci dengan `payment.payment_method_types: ["QRIS"]`; pelanggan tidak melihat metode pembayaran lain.
3. Aplikasi **redirect** pelanggan ke `payment.url` DOKU (tab yang sama). Halaman aplikasi menampilkan tombol “Buka halaman pembayaran QRIS”; setelah selesai, pelanggan kembali ke `PAYMENT_RETURN_URL` dan status dipulihkan.
4. QRIS Direct dihentikan dari alur reservasi:
   - paket `backend/internal/qris` dihapus;
   - `DOKU_MERCHANT_ID`, `DOKU_TERMINAL_ID`, `DOKU_PRIVATE_KEY`, `DOKU_POSTAL_CODE` tidak lagi menjadi konfigurasi wajib;
   - kredensial Checkout cukup `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`, `DOKU_BASE_URL`.
5. `payment_attempts` ditambah kolom aditif:
   - `payment_product` (`qris_direct` untuk baris lama, `doku_checkout_qris` untuk baris baru);
   - `checkout_url`.
6. Webhook tetap di `/v1/payments/doku/notification`, diverifikasi dengan signature non-SNAP DOKU sebelum parsing. Hanya `transaction.status=SUCCESS` yang dapat mengubah state finansial; status lain dicatat sebagai event dan expiry tetap ditangani sweeper.
7. QR check-in pada tiket (`StepDone`) **tidak** berubah. Pesanan dari meja awalnya tetap memakai QRIS statis kafe; **diubah 26 Desember 2026** menjadi DOKU Checkout QRIS-only untuk pesanan QRIS baru (opsi kasir tetap; QRIS statis hanya untuk baris lama). Legacy `/v1/orders` (VA/DOKU Wallet) berada di luar cakupan dan tidak dipakai UI reservasi.
8. DOKU MCP dan Payment Link manual (produk no-integration) tidak dipakai untuk integrasi.

## Konsekuensi

- Pelanggan menyelesaikan pembayaran di halaman DOKU; QR pembayaran tidak lagi dirender di dalam aplikasi. Ini mengubah persyaratan UX pada PRD lama.
- Production perlu **mengaktifkan layanan QRIS** di dashboard DOKU production dan menyiapkan Client ID/Secret production. Sandbox sudah aktif.
- Satu `payment_attempt` menargetkan tepat satu reservasi atau satu pesanan meja. Tidak ada pembuatan link kedua secara otomatis; kegagalan ambigu menjadi `unknown` dan direkonsiliasi berdasarkan invoice.
- `docs/doku-integration.md` tetap berlaku untuk legacy VA/DOKU Wallet; reservasi dijelaskan di `Docs/doku-checkout.md`.
- Kode QRIS Direct dan kredensialnya tidak boleh dipakai lagi setelah cutover; kredensial lama yang pernah terekspos harus dirotasi/dipensiunkan.

## Alternatif yang ditolak

- **Menunggu QRIS Direct:** tidak ada kepastian provisioning; memblokir target dua minggu.
- **Payment Link dashboard:** produk no-integration; link dibuat manual dan tidak cocok untuk reservasi otomatis.
- **DOKU MCP:** bukan integrasi production yang diinginkan; tidak menguji endpoint aplikasi.
- **Checkout dengan semua channel:** melanggar kebutuhan QRIS-only.
