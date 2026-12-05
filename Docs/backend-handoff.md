# Handoff: Integrasi Backend

Status: frontend sudah terhubung ke `GET /v1/menu` dan `GET /v1/site` pada
2026-10-07. Semua route tetap static prerender; fitur order/pembayaran di
frontend belum dibuat.

Baca dokumen ini sebelum menyentuh kode. Isi repo hanya bisa diverifikasi dengan
membaca kode, bukan README.

Dokumen terkait:

- [backend-contract.md](backend-contract.md) — bentuk setiap endpoint.
- [doku-integration.md](doku-integration.md) — detail payment gateway DOKU.
- [../backend/README.md](../backend/README.md) — cara menjalankan dan batas
  backend yang sudah ada.

---

## 1. Status quo

### Frontend

| Fakta                    | Bukti di kode                                                                  |
| ------------------------ | ------------------------------------------------------------------------------ |
| 100% static prerender    | `next build` menghasilkan 9 route `○ (Static)`                                 |
| API dibaca saat build    | `src/content/menu.ts`, `site.ts`, dan `request-core.ts`                        |
| Env hanya di server      | `BACKEND_URL`; pemeriksaan `.next/static` memastikan nilainya tidak terbundle  |
| Payload divalidasi       | `src/content/api-parse.ts`; data rusak menghasilkan fallback yang terlihat     |
| Sumber menu tunggal      | `backend/internal/catalog/data/menu.json`; JSON frontend lama sudah dihapus    |
| Importer menu            | `scripts/import-menu.py` menulis seed backend dan menjaga metadata editorial   |
| Data komponen interaktif | Server Component mengirim kategori sebagai props serializable ke MenuExplorer |

Riwayat penting: repo ini pernah memakai `@react-three/fiber` dan `motion`, lalu
keduanya dilepas pada commit `ae3701d`. Jangan menimpanya kembali tanpa alasan.

### Backend

| Fakta       | Nilai                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Bahasa      | Go 1.24, standar saja                                                                                 |
| Dependensi  | **nol**. Hanya `net/http`                                                                             |
| Entry point | `backend/cmd/api/main.go`                                                                             |
| Data        | in-memory, seed dari `backend/internal/catalog/data/*.json`                                           |
| Order       | in-memory, hilang saat restart                                                                        |
| DOKU        | Direct API non-SNAP, channel virtual account. `DOKU_ENABLED=false` secara default                   |
| Endpoint    | `/healthz`, `/v1/menu`, `/v1/site`, `/v1/orders`, `/v1/orders/{id}`, `/v1/payments/doku/notification` |
| Test        | 9 package + `internal/e2e`. `go test -race -shuffle=on ./...` hijau                              |

---

## 2. Aturan ukuran file

Dari pemilik:

- **Maksimal 50 baris** untuk file biasa: handler, adapter, helper, wiring.
- **Maksimal 100 baris** untuk logika bisnis.
- Melebihi 100 baris boleh, tapi tulis alasannya di sini.

Status saat ini: tidak ada file di atas 100 baris. Kalau menambah file baru,
pertahankan batas ini. Jangan menggabungkan file hanya supaya lebih sedikit —
boundari file di sini adalah batas tanggung jawab, bukan hitungan.

## 3. Batas ukuran file yang berlaku

Untuk frontend, aturan dari `Docs/rules.md` tetap berlaku: TypeScript strict,
Server Component sebagai default, `use client` hanya bila perlu, props
serializable, tidak ada akses `window`/`navigator`/WebGL saat render server.

---

## 4. Status integrasi dan pekerjaan yang tersisa

### 4.1 Menyambungkan frontend ke API — selesai

Implementasi yang sudah ada:

- `GET /v1/menu` mengisi home, CoffeeFlavors, MenuExplorer, featured menu,
  dan daftar harga penuh.
- `GET /v1/site` mengisi blok Visit, tautan Instagram/WhatsApp, jam buka, dan
  `featuredIds`.
- Respons API dibaca saat build dengan `cache: "force-cache"`. Header cache
  internal per-build mencegah cache build lama dipakai oleh build baru.
- Kegagalan jaringan, HTTP 500, JSON rusak, atau field wajib hilang menghasilkan
  fallback ramah pengguna; bukan halaman putih.
- `menu-presentation.ts` dan `menu.json` frontend sudah dihapus; formatter harga
  pindah ke `format.ts`, sedangkan deskripsi, tag, dan foto berasal dari backend.

Keputusan arsitektur: **dibaca saat build**. Perubahan menu terlihat setelah
build ulang; request pengguna tidak bergantung pada backend dan semua route
tetap static.

### 4.2 Env var frontend — selesai

`.env.example` di root berisi:

```bash
BACKEND_URL=http://127.0.0.1:8080
```

`BACKEND_URL` hanya boleh dibaca di server component. Jangan pernah
membuatnya `NEXT_PUBLIC_*`, karena tidak ada yang perlu mengetahui address
backend dari browser.

### 4.3 Yang belum ada sama sekali

Fitur berikut tidak ada di frontend maupun backend. Jangan mulai mengerjakan
tanpa permintaan pemilik:

- Keranjang dan checkout UI
- Halaman status pesanan
- Program loyalitas / poin TREN
- Refund
- Rate limit
- Paginasi menu

---

## 5. Aturan yang tidak boleh dilanggar

- TypeScript `strict`. Tidak ada `any`, tidak ada penonaktifan lint tanpa alasan.
- Harga disimpan sebagai integer. Jangan pernah mengubah harga jadi string lalu
  menghitung ulang di frontend.
- ID konten stabil. `kopi-dingin-palm-sugar-coffee-latte` tidak boleh diganti
  jadi `palm-sugar-coffee-latte`.
- Nullable adalah keadaan valid. `whatsapp` dan `maps` yang `null` berarti
  tombolnya **disembunyikan**, bukan dirender dengan `href` kosong.
- Tidak mengarang fasilitas, nomor telepon, rating, testimonial, atau harga.
- Tidak ada rahasia di frontend. `DOKU_SECRET_KEY` hanya boleh ada di backend.
- Aksesibilitas: satu H1 per halaman, heading berurutan, skip link, target
  sentuh minimal 44px, fokus terlihat, navigasi mobile jalan tanpa JavaScript.
- Jangan pasang ulang `@react-three/fiber` atau `motion`.
- Jangan mengubah `robots: noindex` tanpa persetujuan.

---

## 6. Urutan validasi

Frontend:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e    # butuh server produksi aktif
```

Backend:

```bash
cd backend
gofmt -l .           # harus kosong
go vet ./...
go test -race -shuffle=on ./...
go test -short ./...  # melewati test timeout di cmd/api yang makan 15 detik
```

Toolchain: pakai Go dari `~/go/bin/go`. `/usr/local/go` di mesin ini rusak
(source tree campuran) dan `go build` gagal untuk program apa pun.

Test backend yang mengunci kontrak DOKU:

- `internal/doku/contract_test.go` memeriksa path, nama header, dan bentuk body
  terhadap server tiruan. Kalau adaptor kembali ke bentuk SNAP, test ini gagal.
- `internal/doku/notifytypes_test.go` memakai payload notifikasi resmi yang
  disalin dari dokumentasi DOKU sebagai fixture.
- `internal/e2e/payment_test.go` menguji create → bayar → notifikasi → status
  `paid` melewati semua lapisan sekaligus.
- `cmd/api/main_test.go` menguji batas waktu server dengan koneksi body lambat.

Pengekanan tambahan wajib untuk integrasi:

- Uji parsing respons API terhadap satu payload contoh yang disimpan sebagai
  fixture, bukan dibangun ulang di test.
- Uji kondisi gagal: backend mati, 500, field tidak lengkap. Harus ada fallback
  yang terlihat pengguna, bukan halaman putih.
- Uji bahwa `BACKEND_URL` dan `DOKU_SECRET_KEY` tidak bocor ke bundle browser.
  Cek hasil `next build`.

Hasil terakhir 2026-10-07: seluruh perintah frontend dan backend di atas lulus,
termasuk dua suite browser, 72 item menu, enam viewport, axe accessibility,
fallback tanpa JavaScript, serta pemeriksaan rahasia di `.next/static`.

---

## 7. Batas yang diketahui dari backend

Jujur soal ini, supaya tidak ditemukan saat produksi:

- **Data hilang saat restart.** Catalog dan order in-memory. Order sudah punya
  unique constraint di memori (`PutIfAbsent` menolak invoice duplikat) tapi itu
  hilang bersama proses.
- **Tidak ada idempotency di `POST /v1/orders`.** Dua request identik membuat dua
  pesanan dengan dua invoice. DOKU punya proteksinya sendiri, tapi itu belum
  cukup.
- **DOKU belum pernah dites ke sandbox sungguhan.** Contract test memakai server
  tiruan dan fixture yang disalin dari dokumentasi resmi. Bentuk field dari
  server sungguhan harus diverifikasi minimal satu kali sebelum live.
- **Hanya virtual account yang didukung.** `qris`, `ewallet`, dan `card` ditolak
  dengan 400. Menambahkannya berarti menulis adapter DOKU per channel.
- **Tidak ada rate limit** pada `POST /v1/orders` maupun endpoint notifikasi.
- **Polling status sinkron.** `GET /v1/orders/{id}` memanggil DOKU langsung,
  sedangkan DOKU menyarankan jeda 60 detik setelah pembayaran.
- **Tidak ada auth pada endpoint baca.** `/v1/menu` dan `/v1/site` terbuka.

---

## 8. Yang harus dikembalikan ke pemilik

1. Ringkasan perubahan per file, satu baris per file.
2. Output asli dari setiap perintah di bagian 6.
3. Daftar asumsi yang dibuat karena kontrak tidak menjelaskan sesuatu.
4. Daftar pertanyaan yang menahan bagian tertentu.
5. Catatan apakah `noindex` masih perlu dipertahankan setelah backend menyambung.
