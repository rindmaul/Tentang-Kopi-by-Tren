> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

> Pembaruan 16 September 2026: implementasi dan keputusan visual terbaru berada di [Redesign v2](redesign-v2.md). Keputusan v1 yang bertentangan (foto ruangan dan adegan dua loop) sudah diganti.

# Phase 3: Tech Stack

Status: Keputusan teknis awal untuk implementasi; paket belum dipasang. Desain tetap dapat berubah mengikuti arahan pemilik.

## 1. Pilihan utama

| Kebutuhan | Pilihan | Alasan proyek |
| --- | --- | --- |
| Framework | Next.js App Router | Empat halaman publik, metadata, gambar, dan pemisahan konten dari interaksi |
| UI | React | Komponen reusable dan integrasi 3D |
| Bahasa | TypeScript dengan strict mode | Kontrak menu, aset, dan props lebih jelas |
| Styling | Tailwind CSS v4 + CSS custom properties | Layout responsif dan token warna/spacing terpusat |
| Animasi | Motion, impor dari motion/react | Transisi ringan dalam komponen interaktif kecil |
| 3D | Three.js + @react-three/fiber | Satu adegan interaktif pada bagian TREN |
| Ikon | @phosphor-icons/react | Satu keluarga ikon; impor hanya ikon yang dipakai |
| Font | next/font/local, kandidat Outfit | Font lokal berlisensi dengan fallback system-ui |
| Konten | Modul TypeScript lokal | Tidak perlu layanan konten untuk versi awal |
| Pengelola paket | npm + package-lock.json | Instalasi berulang dengan npm ci |

Server Components menjadi dasar halaman, sedangkan state, event, dan API browser ditempatkan pada Client Components kecil. Dasar pemisahan ini mengikuti [dokumentasi Next.js](https://nextjs.org/docs/app/getting-started/server-and-client-components).

Tailwind v4 memakai integrasi PostCSS resminya, @tailwindcss/postcss, dan import CSS sesuai [panduan Next.js Tailwind](https://tailwindcss.com/docs/installation/framework-guides/nextjs). Token desain ditetapkan pada globals.css; tidak mencampur konfigurasi v3 dan v4.

## 2. Versi dan kompatibilitas

- Baseline: Next.js major 16, React/React DOM major 19, React Three Fiber major 9, Tailwind major 4.
- Pilih patch stabil yang kompatibel saat scaffold; periksa persyaratan Node dan peer dependencies, lalu kunci hasil dalam lockfile.
- Gunakan Node LTS yang masih didukung dan cocok dengan framework, lalu catat versi konkret di konfigurasi runtime proyek. Tidak menebak versi runtime mesin sekarang.
- Jangan memakai canary/beta atau --force/--legacy-peer-deps untuk menutupi konflik.
- Fiber 9 dipasangkan dengan React 19 sesuai [panduan kompatibilitas resmi Fiber](https://github.com/pmndrs/react-three-fiber).
- Three.js, Motion, TypeScript, dan alat uji memakai versi stabil kompatibel; angka patch diverifikasi saat pemasangan, bukan diklaim sudah terpasang.

## 3. Paket kondisional

- @react-three/drei hanya jika helper tertentu mengurangi pekerjaan nyata; adegan awal cukup memakai geometri sederhana.
- Tidak perlu global state manager untuk navbar, salin alamat, atau rotasi adegan.
- Tidak memakai GSAP bersama Motion untuk efek yang sama.
- Database, autentikasi, checkout, formulir, analitik, dan CMS belum masuk versi awal.

## 4. Rendering dan hosting

Pilihan awal: halaman publik diprarender dari data lokal, dengan deployment Next.js standar ke host yang mendukungnya. Ini mempertahankan jalur optimasi gambar bawaan. Hosting dan domain belum dipilih; belum ada pembelian atau deployment.

Static export bukan default rancangan ini. Jika dipilih kemudian, audit fitur yang memerlukan server dan ganti strategi optimasi gambar dengan aset praproses/custom loader yang sesuai. Pilihan deployment mengacu pada [dokumentasi Next.js](https://nextjs.org/docs/app/getting-started/deploying).

Data lokal diubah melalui kode dan dipublikasikan lewat build ulang. Jika pemilik membutuhkan editor nonteknis, tambahkan CMS melalui batas repository konten pada architecture.md.

## 5. Alat kualitas

| Alat | Tujuan |
| --- | --- |
| ESLint dan TypeScript | Aturan kode serta kontrak data |
| Prettier | Format konsisten |
| Vitest | Validasi harga, referensi unggulan, dan logika data |
| Playwright | Alur menu, navigasi mobile, lokasi, keyboard, dan fallback |
| Lighthouse | Performa serta indikasi aksesibilitas pada build produksi |

Script yang direncanakan: dev, build, start, lint, typecheck, format:check, test, test:e2e. Definisi nyata dibuat saat scaffold; gunakan ESLint CLI, bukan asumsi adanya next lint.

## 6. Sumber teknis tambahan

- [Next.js lazy loading](https://nextjs.org/docs/app/guides/lazy-loading): modul browser dipisahkan dari konten awal.
- [Motion useReducedMotion](https://motion.dev/docs/react-use-reduced-motion): preferensi gerak pengguna menjadi masukan perilaku.

Lihat [architecture.md](architecture.md), [components.md](components.md), [3d.md](3d.md), dan [rules.md](rules.md).
