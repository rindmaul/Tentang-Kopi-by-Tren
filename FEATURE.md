# Fitur Tentang Kopi by TREN

Dokumen ini menjelaskan seluruh fitur yang ada di dalam kode. `README.md` Covers cara menjalankan; dokumen ini Covers **apa yang benar-benar ada diimplementasikan**.

Situs marketing kedai kopi di Tangerang Selatan, bagian dari ekosistem TREN. Seluruh UI berbahasa Indonesia (beberapa copy Inggris), `robots: noindex` dipakai secara sengaja karena statusnya masih prototipe lokal.

---

## Ringkasan

| Aspek | Nilai |
|---|---|
| Framework | Next.js 16.3.5 (App Router, React 19.2) |
| Bahasa | TypeScript 5.9, `strict` aktif |
| Styling | Tailwind 4 + CSS Modules + dua stylesheet global |
| Animasi | GSAP ScrollTrigger, Motion (tidak lagi dipakai, sudah dilepas) |
| 3D | Three.js murni (bukan react-three-fiber) |
| Ikon | Phosphor Icons |
| Rendering | 100% static, 10 route ter-prerender |
| Data | JSON statis, tanpa database |
| Font | Outfit lokal via `next/font/local` |
| Node | 24 |

Tidak ada CMS, autentikasi, form kontak, backend, atau environment variable khusus. Reservasi meeting room memakai pembayaran QRIS dummy dan hanya tersimpan di browser (lihat bagian 7.1).

---

## 1. Peta halaman

| Route | File | Peran |
|---|---|---|
| `/` | `src/app/page.tsx` | Halaman utama, 8 section |
| `/menu` | `src/app/menu/page.tsx` | Jelajahi menu interaktif |
| `/galeri` | `src/app/galeri/page.tsx` | Galeri aktivitas & cabang TREN |
| `/galeri-kopi` | `src/app/galeri-kopi/page.tsx` | Galeri suasana kedai kopi |
| `/meeting-room` | `src/app/meeting-room/page.tsx` | Paket sewa ruang acara |
| `/meeting-room/reservasi` | `src/app/meeting-room/reservasi/page.tsx` | Form reservasi + pembayaran QRIS dummy |
| `/tentang` | `src/app/tentang/page.tsx` | Profil kedai dan hubungannya ke TREN |
| `/kontak` | `src/app/kontak/page.tsx` | Alamat dan jam buka |
| 404 | `src/app/not-found.tsx` | Halaman tidak ditemukan |
| `/icon.png` | `src/app/icon.png` | Favicon |

Layout bersama ada di `src/app/layout.tsx`: skip link, `Header`, `Footer`, dan dua stylesheet global.

---

## 2. Halaman utama `/`

### 2.1 Hero
Foto `outlet-malam.png` full-bleed, logo besar sebagai `h1`, ikon mouse dengan animasi scroll, label "SCROLL KE BAWAH", dan penanda "Tangerang Selatan".

`id="beranda"` menjadi target anchor navbar. `id="hero-end"` dipakai CSS sebagai batas bawah hero. Elemen `heroNavSurface` memberi `data-nav-surface="dark"` supaya navbar tetap terang di atas foto gelap.

### 2.2 Dunia TREN
Section `id="tren"` merangkai empat sub-komponen: `TrenBackground`, `TrenStory`, `TrenProduct`, `TrenPartnership`. Detail masing-masing di bagian 4.

### 2.3 CoffeeJourney (`id="kopi"`)
Animasi scroll panjang untuk transisi antar blok teks editorial. Lihat bagian 5.

### 2.4 CoffeeFlavors (`id="rasa"`)
Tiga kartu produk: Cafe Latte, Americano, Caramel Latte. Data dan atlas gambar
berasal dari `GET /v1/menu` berdasarkan id. Tiap kartu adalah link ke
`/menu#id` sehingga langsung menuju item yang benar di halaman menu.

Kalau respons atau id tidak tersedia, komponen menampilkan status fallback yang
terlihat, bukan melempar hingga menghasilkan halaman putih.

### 2.5 Proses (`id="proses"`)
Empat tahap "Dari Biji ke Cangkir": Biji → Giling → Seduh → Nikmati.

### 2.6 Menu unggulan (`id="menu"`)
Tiga item unggulan (Palm Sugar Coffee Latte, Nasi Ayam Lombok Ijo, Ice Chocolate) dengan harga, plus tombol "Lihat Menu".

### 2.7 Space & Community (`id="space"`)
Dua foto (area interior, bar kopi), link Instagram, dan slogan "meet. work. connect."

### 2.8 Lokasi (`id="lokasi"`)
Alamat, tombol salin alamat, jam buka, dan link Instagram.

---

## 3. Halaman menu `/menu`

### 3.1 Menu unggulan
Palm Sugar Coffee Latte dengan ilustrasi, deskripsi, harga, tag `Iced` dan `Coffee`, plus link scroll ke daftar pilihan.

### 3.2 MenuExplorer
Komponen client dengan pencarian dan filter:

- **Pencarian** — input `type="search"`, pencocokan ke `nama + tags` memakai `toLocaleLowerCase("id")`. Tombol hapus muncul selama ada teks.
- **Filter kategori** — sekumpulan tombol dengan `aria-pressed`, termasuk pilihan "Semua".
- **Penghitung langsung** — "N pilihan" dengan `role="status"` dan `aria-live="polite"`.
- **Empty state** — dengan tombol untuk mengembalikan ke semua menu.
- **Sisipan editorial** yang hanya muncul saat tidak difilter:
  - setelah Hot Drinks: blok "Mulai dari Bar" dengan foto mesin espresso;
  - setelah Makanan: blok lifestyle "Satu meja. Banyak cerita."
- Kategori "Additional Menu" dirender sebagai daftar teks, bukan grid foto, karena memang tidak punya foto produk.

### 3.3 Dua mode foto produk
- **Atlas** — satu file `.webp` berisi beberapa varian menu (`hot.webp`, `iced.webp`, `flavors.webp`, `non-coffee.webp`, `food.webp`, `snacks.webp`). Potongan yang benar dipilih lewat `object-position` negatif berdasarkan indeks tile (grid tiga kolom).
- **Foto tunggal** — satu berkas per item.

### 3.4 Full Menu
`<details>` berisi tabel `<dl>` untuk seluruh kategori dan rentang harga bila suatu item punya `maxPrice`.

### 3.5 Logika harga dan tag
- `menuPrice` (`src/content/menu-presentation.ts`) membagi harga dengan 1000 dan menambah akhiran `K`, sehingga tampil "20K" atau "10–25K". Efeknya harga diisi dalam ribuan rupiah.
- `rupiah` (`src/content/site.ts`) memformat penuh lewat `Intl.NumberFormat("id-ID", IDR)` dan dipakai di bagian lain (kartu menu, lokasi, harga unggulan).
- Tag diturunkan dari id item, bukan dari kategori saja: `chocolate`, `red-velvet`, dan `matcha` di kategori Hot Drinks ditandai non-kopi; `squash` di kategori Non Coffee mendapat tag `Sparkling`; `affogato` diganti jadi `Coffee` + `Ice Cream`.

---

## 4. Dunia TREN

### 4.1 TrenBackground — partikel latar
Kanvas 2D dengan 38 node dasar dan 16 node emas untuk mitra.

- Node bergerak acak dan memantul di tepi layar.
- Node yang berdekatan dihubungkan garis, dengan panjang garis mengikuti jarak.
- Empat tingkat kepadatan scene: `tren` (penuh), `produk` (redup), `kemitraan` (penuh + node mitra aktif), `off` (hilang).
- Scene ditentukan section mana yang sedang terlihat, dibaca lewat `IntersectionObserver`, lalu ditulis ke `document.body.dataset.trenScene` supaya kanvas membacanya.
- Lapisan dekoratif lain: grid halus dan globe dengan empat ring berputar, equator, serta empat node berdenyut.
- `prefers-reduced-motion` dihormati (animasi berhenti). Resolusi kanvas mengikuti `devicePixelRatio` dengan batas 2.

### 4.2 TrenStory — logo yang menyusut
GSAP ScrollTrigger dengan `scrub`. Logo TREN bergerak ke atas sambil mengecil, lalu blok profil perusahaan muncul secara fades-in.

Isinya antara lain: visi dan misi, teknologi auto-switch multi-provider tanpa kartu SIM, klaim jangkauan 160+ negara, sejarah produk (GT-1 tahun 2021 → GT-2), serta transisi nama badan usaha dari PT TREN Global Teknologi ke PT TREN World Technology pada 2026.

Animasi بالكامل dimatikan bila pengguna memilih reduced motion.

### 4.3 TrenProduct + tren-viewer — model 3D
Tiga produk ditampilkan sebagai model 3D yang bisa diputar: **TREN LITE** (biru), **TREN MOBILE** (kuning), **TREN HOME** (hijau).

Perilaku penting:
- **Lazy load** — modul Three.js baru diimpor saat elemen mendekati viewport, sehingga bundle 3D tidak diunduh untuk pengunjung yang tidak menggulir ke sini.
- **Cache model** — model yang sudah dimuat disimpan, sehingga berpindah produk tidak memicu unduhan ulang.
- **Penanganan klik cepat** — permintaan dengan penomoran urut dan promise transisi mencegah animasi terpotong di tengah jalan.
- **Crossfade** — frame lama disalin ke kanvas 2D, lalu dua animasi web berjalan berbarengan selama 360ms.
- **Kontrol** — rotasi dibatasi pada rentang polar tertentu; zoom dan pan dimatikan; tombol Depan, Belakang, dan Reset tersedia.
- **Keyboard** — container bisa difokus; panah kiri/kanan memutar theta, panah atas/bawah menggeser phi, `Home` mengembalikan posisi awal. Semua nilai di-clamp ke batas kontrol.
- **Fallback** — gambar poster selalu tersedia sebagai cadangan; bila konteks WebGL hilang, status jadi error, pesan fallback muncul, dan tombol view dinonaktifkan.
- **Efisiensi** — render berhenti saat tab disembunyikan; `dispose()` membersihkan geometri, material, tekstur, environment, listener, dan animasi.
- Pencahayaan:ACES tone mapping, environment dari `RoomEnvironment`, plus dua directional light.

### 4.4 TrenPartnership
Enam benefit kemitraan bisnis (pendapatan, pembayaran cepat, reward dan bonus, komunitas bisnis, waktu fleksibel, sistem dan dukungan), galeri tiga foto cabang yang sama dengan halaman `/galeri`, lalu `MeetingRoomTeaser` berisi harga paket, dan terakhir tautan ke situs TREN.

---

## 5. Animasi CoffeeJourney

Timeline GSAP yang di-scrub dengan ~15 tahap pada offset 0.32 sampai 2.2:

teks bridge pudar → efek "hangat" membesar → tetes kopi jatuh → aliran kopi SVG terbuka lewat `clip-path: inset` → cangkir muncul dengan `clip-path: circle` → enam percikan terlempar keluar dengan stagger → aliran habis → ilustrasi bergeser → blok teks masuk.

Detail teknis:
- Aliran kopi memakai SVG dengan gradient multi-stop, ditambah garis highlight.
- Atribut `data-pour-visible` di-toggle pada ambang progress tertentu untuk memicu perubahan gaya CSS tanpa lewat JS.
- Cabang animasi terpisah untuk mobile dan desktop, dengan jarak dan skala yang disesuaikan.
- Selalu dibersihkan kembali oleh `matchMedia().revert()` saat unmount.

---

## 6. Galeri

### 6.1 `/galeri` — Galeri TREN
- **Showcase** — foto besar bergantian kiri dan kanan. Tiap foto punya judul, paragraf, dan posisi objek khusus. Foto muncul satu per satu lewat `IntersectionObserver`, lalu di-*unobserve* supaya tidak diproses ulang.
- **Grid arsip** — 13 foto aktivitas TREN (presentasi, program ambassador, bonus residual, diskusi kerja, balkon), beberapa dengan posisi objek khusus.
- Partikel latar dipaksa aktif karena halaman ini tidak memiliki section TREN.

### 6.2 `/galeri-kopi` — Galeri kedai
Kolase lima foto (area kedai, sudut sofa, bar kopi, ruang bertemu, suasana kedai) dalam layout asimetris: dua landscape, dua portrait, satu foto lebar, plus satu blok teks.

---

## 7. Halaman meeting room

- Hero dengan tombol **Reservasi sekarang** dan tombol kontak.
- Paket: **mulai Rp500.000 untuk 3 jam**.
- Benefits: 5 minuman pilihan, 3 paket platter pilihan, TV dengan sound system dan mic, Wi-Fi dan karaoke, serta meja hingga sekitar 25 kursi.
- Dua pilihan ruang: indoor dan outdoor.
- Kontak memakai WhatsApp jika nomornya sudah diisi; kalau belum, otomatis jatuh ke Instagram. Foto ruang outdoor masih placeholder.

### 7.1 Reservasi `/meeting-room/reservasi`
Tampilan mengikuti desain "Reservasi Area Lantai 3 (dark)": latar #0E0D0C, aksen emas #C9A45C, kartu membulat, dan font Plus Jakarta Sans (lokal, `src/assets/fonts/plus-jakarta-sans-latin.woff2`, hanya dipakai di halaman ini). Konfigurasi paket ada di `src/content/reservation.ts`. Kode ada di `src/app/meeting-room/reservasi/`: `ReservationFlow.tsx` mengatur state dan perpindahan langkah, `booking.ts` berisi tipe dan helper murni, `parts.tsx` berisi komponen bersama (kalender, pemilih menu, rincian biaya), lalu satu file per langkah.

1. **Jadwal** (`StepSchedule.tsx`): info paket, grid foto (sementara memakai foto galeri kedai), fasilitas, cara kerja, dan ketentuan. Kartu samping berisi harga, kalender bulanan (H-1 sampai 60 hari ke depan), dan tombol jam mulai (slot 3 jam yang dihitung dari jam buka hari itu).
2. **Data & menu** (`StepDetails.tsx`): nama, WhatsApp (awalan +62), instansi (opsional), keperluan, jumlah tamu (1–25), susunan meja, ruang indoor/outdoor, dan catatan. User memilih **tepat 3 platter** dari Snacks dan **tepat 5 minuman** dari Ice Coffee, Hot Drinks, dan Non Coffee. Ada bagian opsional **Menu tambahan** (maks. 20 per item) dengan harga dari `menu.json`; item dengan rentang harga (Varian Pastry) tidak ditampilkan. Ringkasan dan total (paket + tambahan) ikut diperbarui langsung.
3. **Konfirmasi** (`StepReview.tsx`): kartu tinjauan dengan tombol "Ubah", ketentuan, rincian biaya, dan centang persetujuan. Setelah dikonfirmasi, kartu samping berganti ke QRIS dummy (`src/components/DummyQris.tsx`, tidak bisa dipindai) dengan kode `TK-MMDD-XXX`, countdown 15 menit, "Buat QR baru" saat habis, dan "Saya sudah bayar" untuk simulasi.
4. **Berhasil** (`StepDone.tsx`): QR check-in dummy, kode reservasi, ringkasan, alamat, tombol simpan ke kalender (file `.ics`), bagikan ke tamu (Web Share API atau salin ke clipboard), dan konfirmasi ke admin (WhatsApp dengan pesan otomatis bila `site.whatsapp` diisi, kalau tidak ke Instagram).

Reservasi terakhir disimpan di `localStorage` (`tentang-kopi:reservasi-v2`), sehingga di kunjungan berikutnya muncul banner "Lihat tiket". Tidak ada backend: admin tidak menerima data secara otomatis dan slot yang sudah dipesan tidak diblokir.

---

## 8. Header, navigasi, dan warna adaptif

### 8.1 Struktur navigasi
Navbar desktop memakai grid tiga kolom agar menu benar-benar di tengah dengan brand di kiri.

Dropdown yang ada: **TREN** (Galeri TREN, Meeting Room, Reservasi) dan **Tentang Kopi** (Galeri Tentang Kopi). Di navigasi mobile, item dropdown ditulis inline karena dropdown tidak bisa dipakai di sana.

### 8.2 Warna navbar mengikuti konten
`IntersectionObserver` melacak elemen bertanda `data-nav-surface='light'`. navbar berubah terang saat berada di atas permukaan terang, gelap di atas permukaan gelap, dan pensyaratannya diulang saat ukuran jendela berubah.

### 8.3 Aksesibilitas navigasi
Tombol mobile punya `aria-expanded` dan `aria-controls`; tombol Escape menutup panel dan mengembalikan fokus ke tombol; link aktif memakai `aria-current="page"`.

### 8.4 Fallback tanpa JavaScript
`<noscript>` memuat navigasi alternatif, karena menu utama bergantung pada JavaScript.

---

## 9. Footer, alamat, dan komponen bersama

### Footer
Brand, tautan "Kenali TREN", baris lokasi, dan navigasi bawah berisi Menu, Tentang Kami, serta Lokasi.

### Blok lokasi (`Visit`)
Alamat lengkap, jam buka per hari dengan label WIB, dan link Instagram. Dua varian: ringkas di halaman utama, penuh di `/kontak` dengan heading screen-reader-only.

### Salin alamat
Menggunakan Clipboard API dengan tiga status (idle, sukses, gagal). Pesan status diumumkan lewat `role="status"`, dan ikon tombol berubah ke centang setelah berhasil. Kegagalan clipboard memberi instruksi manual, bukan error kosong.

---

## 10. Data dan konten

### `GET /v1/menu`
72 item dalam 6 kategori: Ice Coffee 14, Hot Drinks 16, Non Coffee 10, Makanan
9, Snacks 8, Additional Menu 15. Sumber seed berada di
`backend/internal/catalog/data/menu.json`. Harga berupa bilangan bulat rupiah,
dengan `maxPrice` untuk item varian.

### `src/content/site.ts`
Adapter server-only untuk `GET /v1/site`. Payload memuat alamat lengkap, empat
baris jam buka, link Instagram, dan tiga ID unggulan. `whatsapp` dan `maps`
sengaja masih `null` karena belum dikonfirmasi.

### `src/content/format.ts`
Formatter rupiah dan format harga ringkas `K`. Deskripsi editorial, pemetaan
atlas, catatan kategori, dan tag kini menjadi tanggung jawab backend.

### `scripts/import-menu.py`
Importer dari XLSX ke seed backend memakai **hanya standard library Python**
(zipfile dan ElementTree, tanpa openpyxl). Metadata editorial yang sudah
direview dipertahankan; ID baru tanpa metadata ditolak untuk ditinjau manual.

---

## 11. Aset

- `src/assets/fonts/` — Outfit 300/400/500/600 dalam woff2 beserta lisensinya, dimuat via `next/font/local` dengan variabel `--font-outfit` dan `display: swap`.
- `public/images/` — foto outlet dan interior, foto galeri (path dengan spasi di-encode sebagai `%20`), foto produk, logo, enam atlas menu, dan tiga poster 3D.
- `public/models/tren/` — tiga berkas GLB (Lite, Mobile, Router) hasil pipeline Blender.
- `Assets/` — aset referensi asli dan referensi 3D.

---

## 12. Sistem desain

### Token
`globals.css` mendefinisikan palet gelap: latar `#171816`, teks `#f5f3ef`, muted `#c7c1ba`, aksen `#d8b487`, garis putih transparan, dan layer header. `world.css` menambahkan tema terang krem-coklat untuk halaman kopi beserta override header transparan dan font display serif.

### Utilitas bersama
Container dengan lebar maksimum 1328px dan padding 64px, padding section 116px, `scroll-padding-top` 110px untuk anchor, skip link, tombol, dan tautan teks bergaris bawah.

### Breakpoint
1050px, 900px (batas toggling navigasi mobile), 700px, 360px, plus `(max-height: 550px) and (orientation: landscape)` untuk ponsel yang diputar. Dukungan `prefers-reduced-motion` ada di CSS dan di seluruh animasi JS.

### Fokus dan individualism
`:focus-visible` memakai outline 2px dengan aksen warna, dan `::selection` memakai warna aksen.

---

## 13. Metadata dan SEO

Title dengan template per halaman, description per halaman, `lang="id"` di level root, beberapa blok copy Inggris ditandai `lang="en"`. `robots` disetel noindex dan nofollow. `poweredByHeader` dimatikan di `next.config.ts`, dan konfigurasi Next.js sengaja sangat minimal.

---

## 14. Tooling dan validasi

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan di 127.0.0.1 |
| `npm run build` | Build produksi |
| `npm run start` | Server produksi di 127.0.0.1 |
| `npm run lint` | ESLint 9 flat config |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit test integritas data menu |
| `npm run format` / `format:check` | Prettier |
| `npm run test:e2e` | Playwright plus axe-core |
| `node tests/performance.mjs` | Lighthouse, gagal bila skor performa di bawah 0.9 |

`tests/menu-browser.mjs` memverifikasi silang semua nama item dan format harga
terhadap seed backend. Berkas ini tidak dipanggil script npm mana pun, jadi harus
dijalankan manual.

---

## 15. Kebersihan kode

Tidak ada abstraksi tanpa implementasi, dan tidak ada dependensi yang tidak terpakai. Hal berikut pernah ada dan sudah dilepas:

- Komponen mati dari versi hero lama: `WorldStage`, `CoffeeExperience`, `CoffeeCanvas`.
- Dependensi: `@react-three/fiber`, `motion`, `@fontsource/outfit`, `@fontsource/pixelify-sans`. `three` tetap dipakai karena viewer 3D aktif.
- Sekitar 1.400 baris CSS dengan class yang tidak dirujuk di kode mana pun.
- 30 gambar di `public/` yang tidak dirujuk.
- Folder `output/` berisi screenshot QA dan sumber pipeline Blender.
