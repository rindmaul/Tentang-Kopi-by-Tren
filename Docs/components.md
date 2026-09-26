> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

> Pembaruan 16 September 2026: implementasi dan keputusan visual terbaru berada di [Redesign v2](redesign-v2.md). Keputusan v1 yang bertentangan (foto ruangan dan adegan dua loop) sudah diganti.

# Phase 3: Komponen

Status: Kontrak awal komponen; belum ada kode implementasi.

## 1. Pohon beranda

```text
RootLayout
├── SkipLink
├── SiteHeader
│   ├── PrimaryNav (tengah desktop)
│   ├── MobileNav (menu kiri pada mobile)
│   └── BrandLockup (Tentang Kopi × TREN, kanan atas)
├── main
│   ├── HeroSection (judul terpusat, kandidat foto kedai)
│   ├── TrenSection
│   │   └── SceneGate → SceneCanvas / ScenePoster
│   ├── TransitionBridge
│   ├── CafeStory
│   ├── SpaceGallery
│   ├── FeaturedMenu
│   └── VisitSection
└── SiteFooter
```

## 2. Layout dan UI

S = Server Component/default; C = Client Component kecil.

| Komponen | Jenis | Props/data | Tanggung jawab |
| --- | --- | --- | --- |
| SiteHeader | S + C kecil | navItems, brandAssets | Tiga zona seimbang agar navbar tepat di tengah |
| HeaderSurface | C | hero sentinel | Latar lembut ke solid senada setelah hero |
| BrandLockup | S | dua logo | Komposisi logo asli dengan tanda ×; satu tautan beranda, satu nama aksesibel |
| PrimaryNav | S/C untuk active state | items, currentPath | Tautan dan aria-current; tidak menduplikasi nama logo |
| MobileNav | C | items | Disclosure, Escape, fokus kembali, menutup setelah navigasi |
| SiteFooter | S | links, brand | Navigasi, Instagram, website TREN |
| Container | S | children, className | Batas lebar dan gutter |
| ActionLink | S | href, variant, children | Tautan navigasi; tidak memakai button untuk pindah halaman |
| Button | S atau diwarisi C | type, disabled, children | Aksi lokal seperti salin/reset |
| SectionHeading | S | id, title, body opsional | Heading konsisten dan hierarki semantik |

MobileNav harus memiliki fallback tanpa JavaScript, misalnya navigasi biasa dalam noscript. Header tetap kanan-logo dan tengah-navbar sesuai design.md. Pada layar sempit gunakan panel, bukan memaksa logo/navigasi bertabrakan.

## 3. Bagian konten

| Komponen | Jenis | Props | Perilaku |
| --- | --- | --- | --- |
| HeroSection | S | title, subtitle, background opsional, actions | H1 Tentang Kopi dengan by TREN; rata tengah; overlay menjaga kontras |
| TrenSection | S | copy, externalLink, children | Ringkasan TREN dan slot 3D setelah hero |
| TransitionBridge | C wrapper + konten S | children, warna token | Peralihan halus; konten tetap ada tanpa efek |
| CafeStory | S | title, body, media | Cerita dan foto utama |
| SpaceGallery | S | assets siap publikasi | Dua foto jika tersedia; layout merapat jika hanya satu |
| FeaturedMenu | S | tiga item hasil lookup | Nama/harga sama dengan menu lengkap, tidak ada klaim bestseller |
| VisitSection | S | site | Ringkasan alamat, jadwal, dan tindakan |

Hero menerima latar opsional karena foto final belum dipilih. Mode draft dapat menggunakan bidang charcoal; rilis tidak memuat label internal. Foto salah produk tidak digunakan sebagai pengisi.

## 4. Menu dan lokasi

| Komponen | Jenis | Props | Catatan |
| --- | --- | --- | --- |
| CategoryNav | S | categories | Anchor menuju heading, semua kategori tetap ditampilkan |
| MenuCategory | S | category, items | Daftar semantik, menyembunyikan kategori kosong |
| MenuItem | S | item, image opsional | Nama membungkus, harga utuh, deskripsi opsional |
| PriceLabel | S | Price | Fixed atau rentang, integer Rupiah |
| HoursTable | S | sevenDayHours | Empat kelompok jadwal; tanpa status buka sekarang |
| LocationActions | S | mapsUrl, address | Jika Maps ada: tautan arah; jika null: CopyAddress |
| CopyAddress | C | address | Clipboard dan aria-live; fallback salin manual |

## 5. Komponen 3D

| Komponen | Tugas |
| --- | --- |
| ScenePoster | Gambar statis tersedia sejak HTML awal; rasio tetap |
| SceneGate.client | Mengatur visible, reduced motion, consent hemat data, loading/error |
| SceneErrorBoundary.client | Menangkap error subtree 3D tanpa merusak halaman |
| SceneCanvas.client | Memuat Canvas, kamera, pencahayaan, dan visibility lifecycle |
| ConnectionLoops | Geometri dua loop serta material; tidak memuat konten bisnis |
| SceneControls.client | Putar kiri/kanan/reset dengan keyboard dan sentuh |

Props lintas server/client hanya serializable. State loading/ready/error memakai React state; gerak frame memakai ref agar tidak merender ulang halaman setiap frame. Detail berada di [3d.md](3d.md).

## 6. Kepemilikan state

- Navbar: lokal pada MobileNav.
- Header surface: observer lokal pada HeaderSurface.
- Clipboard: lokal pada CopyAddress.
- Transisi: Motion values lokal, tanpa global store.
- Adegan: state diskret pada SceneGate; target rotasi pada refs/scene controls.
- Menu/jadwal: data baca saja, tidak disalin ke useState.

## 7. Pemeriksaan komponen

Verifikasi hero terpusat dan navbar tidak bergeser akibat lebar logo; navigasi keyboard lengkap; harga unggulan konsisten; kategori berfungsi sebagai anchor; fallback gambar/3D tetap rapi; tidak ada tombol dengan href kosong.

Tidak perlu unit test setiap wrapper presentasi. Uji perilaku yang berisiko melalui alur pengguna dan kontrak data pada [rules.md](rules.md).

Lihat [architecture.md](architecture.md), [design.md](design.md), dan [responsive.md](responsive.md).
