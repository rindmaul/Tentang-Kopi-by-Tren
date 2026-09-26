# Tentang Kopi by TREN

Prototipe lokal Phase 4 v3: cangkir krom di langit berawan dengan navbar tengah, logo kiri atas, judul besar, parallax lembut, dan cangkir 3D interaktif. Halaman Menu, Tentang Kami, dan Lokasi tersedia. Detail revisi dan aset: [Redesign v3](Docs/redesign-v3.md).

## Menjalankan

Runtime yang digunakan: Node.js 24.16.0 dan npm 11.13.0. Dependensi dikunci di package-lock.json.

```powershell
npm ci
npm run dev
```

Buka http://127.0.0.1:3000. Untuk preview produksi:

```powershell
npm run build
npm run start
```

## Pemeriksaan

```powershell
npm run lint
npm run typecheck
npm test
npm run format:check
```

Dengan server produksi aktif:

```powershell
npx playwright install chromium
npm run test:e2e
node tests/performance.mjs
```

Browser yang sudah terpasang dapat dipakai melalui environment variable CHROME_PATH yang berisi path executable. TEST_BASE_URL dapat mengubah alamat target. Laporan/screenshot disimpan di test-results (diabaikan Git).

## Struktur

- src/app: empat halaman, layout, dan CSS.
- src/components: header, komponen bersama, dan clipboard.
- src/content/menu.json: data 58 item hasil transkripsi menu pertama.
- src/content/site.ts: data bisnis dan lookup tiga menu unggulan.
- src/assets/fonts: font Outfit lokal dan lisensinya.
- Assets/references: aset asli yang diberikan pengguna.
- public/images: salinan aset untuk prototipe lokal; belum disetujui sebagai aset produksi.
- Docs: perencanaan dan [catatan Phase 4](Docs/phase-4.md).

## Status prototipe

- Belum dipublikasikan; metadata noindex dipasang sengaja.
- Hero memakai ilustrasi AI bergaya render 3D, bukan foto atau representasi outlet. Foto ruangan lama tidak ditampilkan.
- Menu unggulan ditampilkan sebagai teks/harga karena pemetaan foto belum dikonfirmasi.
- Pin Maps belum tersedia; alamat dapat disalin, tanpa pin tebakan.
- Hero memakai Motion untuk parallax. Cangkir prosedural Three.js/Fiber dimuat setelah tombol aktivasi ditekan; reduced motion dan kegagalan WebGL memakai ilustrasi statis.
- Tidak ada CMS, checkout, autentikasi, atau reservasi.
