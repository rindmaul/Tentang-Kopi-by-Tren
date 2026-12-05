> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

> Pembaruan 7 Oktober 2026: frontend sekarang membaca `GET /v1/menu` dan
> `GET /v1/site` saat build. Semua route tetap static; lihat
> [backend-handoff.md](backend-handoff.md).

> Pembaruan 16 September 2026: implementasi dan keputusan visual terbaru berada di [Redesign v2](redesign-v2.md). Keputusan v1 yang bertentangan (foto ruangan dan adegan dua loop) sudah diganti.

# Phase 3: Arsitektur

Status: Rancangan struktur; folder kode di bawah belum dibuat.

## 1. Alur sistem

```mermaid
flowchart TD
    A[Data lokal dan aset yang disetujui] --> B[Repository konten]
    B --> C[Halaman Next.js saat build]
    C --> D[HTML: profil, menu, lokasi]
    D --> E[Browser]
    E --> F[Interaksi kecil: navigasi dan salin alamat]
    E --> G[Bagian TREN terlihat dan gerak diizinkan]
    G --> H[Modul 3D dimuat terpisah]
    E --> I[Tautan Instagram, TREN, dan Maps jika valid]
```

API bisnis Go menyediakan katalog, data lokasi, dan fondasi order. Server
Components mengambil data saat build; Client Components menerima props
serializable seperlunya tanpa membaca `BACKEND_URL` di browser.

## 2. Struktur folder

```text
Docs/                         Dokumentasi fase 1–3
Assets/references/            Sumber asli; bukan folder publik
public/
  images/brand/               Logo siap publikasi
  images/outlet/              Foto terpilih dan dioptimasi
  images/menu/                Foto dengan identitas produk terverifikasi
  images/3d/                  Poster adegan
  models/                    Hanya jika ada model GLB
src/
  app/
    layout.tsx               Bahasa id, font, metadata, header/footer
    page.tsx                 Beranda
    menu/page.tsx
    tentang/page.tsx
    kontak/page.tsx
    not-found.tsx
    robots.ts
    sitemap.ts
    globals.css              Token dan style dasar
  components/
    layout/                  Header, navbar, brand lockup, footer
    ui/                      Button, Container, SectionHeading
    sections/                Hero, TrenSection, CafeStory, dan lainnya
    menu/                    CategoryNav, MenuCategory, MenuItem
    location/                HoursTable, LocationActions, CopyAddress
    motion/                  TransitionBridge, Reveal
    three/                   SceneGate, SceneCanvas, ConnectionLoops
  content/
    site.ts                  Identitas, alamat, jam, tautan
    menu.ts                  Kategori, item, ID unggulan
    pages.ts                 Copy tiap halaman dan metadata
    media.ts                 Manifest aset beserta status
  lib/
    content-repository.ts    Akses data lokal
    format-price.ts
    validate-content.ts
  types/content.ts
  assets/fonts/              Font lokal berlisensi
tests/
  unit/
  e2e/
```

Path import memakai alias @/ ke src/. Penamaan file/komponen ditetapkan konsisten saat scaffold. Folder kosong yang belum diperlukan tidak perlu dibuat hanya untuk mengikuti diagram.

## 3. Kontrak data

| Entitas | Field inti |
| --- | --- |
| SiteContent | name, address, timezone: Asia/Jakarta, hours, instagramUrl, trenUrl, mapsUrl: string atau null, whatsappUrl: string atau null |
| HoursEntry | day: 1–7, opens: HH:mm, closes: HH:mm; tujuh entri, dikelompokkan saat render |
| MenuCategory | id, label, order |
| MenuItem | id, categoryId, name, price, description opsional, imageId opsional |
| Price | union fixed: amount atau range: min/max; integer Rupiah, currency IDR |
| FeaturedMenu | Daftar tiga ID item, bukan salinan nama/harga |
| MediaAsset | id, sourcePath internal, publicPath opsional, width, height, alt, focalPoint opsional, status: reference/ready |

Tidak memakai string “15k” sebagai nilai numerik. Format Rupiah menggunakan Intl.NumberFormat id-ID dengan nol desimal. Harga rentang pastry tetap min/max. ID stabil, tidak bergantung pada harga atau posisi array.

Validasi: ID unik, kategori dan imageId valid, harga positif/integer, rentang min ≤ max, semua unggulan ada, URL publik aman, dan aset reference tidak masuk manifest rilis. Cocokkan 58 item dengan content.md; jumlah berubah hanya jika menu memang diperbarui pemilik.

## 4. Sumber kebenaran dan pembaruan

- Instruksi terbaru pemilik mengarahkan perubahan.
- content.md menjadi referensi editorial/transkripsi; src/content menjadi data runtime setelah implementasi.
- Perubahan menu memperbarui data runtime serta catatan konten dalam perubahan yang sama.
- Komponen membaca getSiteContent(), getMenu(), getFeaturedMenu(), dan getPageContent() dari content-repository.ts; semua lokal pada awalnya.
- CMS kelak mengganti implementasi repository dengan kontrak hasil yang sama, tanpa memaksa perubahan semua komponen.
- Tidak membangun endpoint internal hanya untuk mengambil data yang sudah tersedia saat build.

## 5. Batas server/client

Layout, halaman, menu, jadwal, teks, dan markup SEO memakai Server Components. Menu mobile, clipboard, transisi scroll, dan 3D memakai client island: bagian interaktif kecil yang diaktifkan di browser. Pemisahan mengikuti [Next.js Server/Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components).

SceneGate.client.tsx mengimpor SceneCanvas.client.tsx secara dinamis setelah kondisi layak. Konfigurasi ssr: false ditempatkan dalam Client Component, bukan Server Component, sesuai [panduan lazy loading](https://nextjs.org/docs/app/guides/lazy-loading).

Modul Three.js tidak boleh diimpor dari layout global atau barrel yang dipakai seluruh halaman. Halaman menu dan kontak tidak memuat chunk 3D dalam kunjungan langsung.

## 6. Aset dan metadata

- Salin hanya aset siap publikasi ke public; jangan mengekspos ZIP atau screenshot referensi secara massal.
- Hero memakai gambar responsif dengan ukuran/layout stabil, prioritas pemuatan sesuai API Next.js terpasang. Foto hero tidak lazy-load jika menjadi gambar utama layar awal.
- Gambar di bawah layar awal dimuat bertahap. Font lokal memakai fallback.
- metadataBase dan canonical menunggu domain produksi terverifikasi; jangan memakai domain contoh pada rilis.
- robots/sitemap dihasilkan dari empat rute publik; deployment preview harus noindex lewat konfigurasi environment/deployment.
- Data terstruktur bisnis hanya menyertakan informasi terverifikasi, tanpa rating, koordinat, atau nomor rekaan.

## 7. Kegagalan dan operasi

- Menu tidak bergantung pada fetch browser; kesalahan data ditangkap saat validasi/build.
- mapsUrl null menampilkan Salin Alamat; WhatsApp null menghilangkan tautannya.
- Clipboard gagal tetap menyisakan alamat yang bisa dipilih manual.
- 3D gagal hanya memengaruhi blok visual; poster dan konten tetap ada.
- Deploy memakai hasil build teruji. Simpan rilis sebelumnya untuk rollback bila alur utama gagal.

Lihat [tech-stack.md](tech-stack.md), [components.md](components.md), [3d.md](3d.md), dan [rules.md](rules.md).
