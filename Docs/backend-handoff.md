# Handoff: Integrasi Backend

Status: kontrak backend sudah ada dan kodenya sudah ada di `backend/`. Yang belum
dilakukan adalah **menyambungkan frontend ke API**.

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

| Fakta                      | Bukti di kode                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------- |
| 100% static prerender      | `next build` menghasilkan 9 route `○ (Static)`, tanpa route handler                |
| Tidak ada API              | tidak ada `src/app/**/route.ts`, tidak ada `fetch`, tidak ada `"use server"`       |
| Tidak ada env var aplikasi | satu-satunya `process.env` ada di `tests/*.mjs`                                    |
| Data statis di repo        | `src/content/menu.json`, `src/content/site.ts`, `src/content/menu-presentation.ts` |
| Importer menu              | `scripts/import-menu.py`, stdlib Python saja                                       |
| Konfigurasi Next minimal   | `next.config.ts` satu baris                                                        |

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
| DOKU        | terpasang tapi `DOKU_ENABLED=false` secara default                                                    |
| Endpoint    | `/healthz`, `/v1/menu`, `/v1/site`, `/v1/orders`, `/v1/orders/{id}`, `/v1/payments/doku/notification` |
| Test        | 4 package, `go test ./...` hijau                                                                      |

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

## 4. Pekerjaan yang tersisa

### 4.1 Menyambungkan frontend ke API (prioritas utama)

Ganti sumber data statis dengan fetch ke backend. Titik sentuhnya:

| File                               | Yang perlu diubah                                                                        |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `src/content/site.ts`              | Ganti konstanta `site` dengan hasil `GET /v1/site`                                       |
| `src/content/menu.json`            | Ganti dengan hasil `GET /v1/menu`                                                        |
| `src/content/menu-presentation.ts` | Tags dan deskripsi sudah datang dari server. Yang tersisa hanya `menuPrice` (format `K`) |
| `src/components/CoffeeFlavors.tsx` | Sumber gambar sudah dari API                                                             |
| `src/app/menu/page.tsx`            | Featured item dikirim `featuredIds` dari `/v1/site`                                      |
| `src/components/Shared.tsx`        | Blok `Visit`                                                                             |
| `tests/content.test.mjs`           | Sudah menguji file JSON; sesuaikan ke sumber baru, jangan dihapus                        |

**Keputusan yang harus diambil lebih dulu:** data dibaca saat build atau saat
request?

- **Saat build** (`generateStaticParams` + fetch di server component): semua
  halaman tetap static dan cepat, tapi `next build` gagal kalau backend mati,
  dan perubahan menu baru terlihat setelah build ulang.
- **Saat request** (`export const dynamic = 'force-dynamic'`): data selalu
  segar, tapi semua halaman jadi dynamic dan Lighthouse bisa turun.

Untuk situs marketing yang isinya jarang berubah, saat build hampir pasti lebih
tepat. Jangan combines keduanya tanpa alasan.

### 4.2 Env var frontend

`.env.example` di root sudah menaruh daftar env backend. Untuk sisi Next.js,
perlu tambahan:

```bash
BACKEND_URL=http://localhost:8080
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
go test ./...
```

Pengekanan tambahan wajib untuk integrasi:

- Uji parsing respons API terhadap satu payload contoh yang disimpan sebagai
  fixture, bukan dibangun ulang di test.
- Uji kondisi gagal: backend mati, 500, field tidak lengkap. Harus ada fallback
  yang terlihat pengguna, bukan halaman putih.
- Uji bahwa `BACKEND_URL` dan `DOKU_SECRET_KEY` tidak bocor ke bundle browser.
  Cek hasil `next build`.

---

## 7. Batas yang diketahui dari backend

Jujur soal ini, supaya tidak ditemukan saat produksi:

- **Data hilang saat restart.** Catalog dan order in-memory.
- **Tidak ada idempotency di `POST /v1/orders`.** Dua request identik membuat dua
  pesanan. DOKU punya proteksinya sendiri, tapi itu belum cukup.
- **DOKU belum pernah dites ke sandbox sungguhan.** Bentuk field respons bisa
  berbeda dari dokumentasi.
- **Channel baru terisi untuk virtual account.** QRIS dan e-wallet belum punya
  implementasi lengkap.
- **Tidak ada auth pada endpoint baca.** `/v1/menu` dan `/v1/site` terbuka.

---

## 8. Yang harus dikembalikan ke pemilik

1. Ringkasan perubahan per file, satu baris per file.
2. Output asli dari setiap perintah di bagian 6.
3. Daftar asumsi yang dibuat karena kontrak tidak menjelaskan sesuatu.
4. Daftar pertanyaan yang menahan bagian tertentu.
5. Catatan apakah `noindex` masih perlu dipertahankan setelah backend menyambung.
