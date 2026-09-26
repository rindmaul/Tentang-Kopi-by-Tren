# Redesign v3 — arah PxPush

Status: prototipe lokal, 16 September 2026. Dokumen ini menjadi acuan terbaru dan menggantikan arah Marble v2 untuk visual beranda.

## Keputusan

- Referensi ditinjau di https://pxpush.com/?ref=lapaninja: langit berawan, objek krom, tipografi besar, garis editorial, tekstur layar analog, dan bagian isi berwarna perak.
- Adaptasi untuk Tentang Kopi: cangkir espresso krom melayang, judul brand terpusat, informasi ringkas di bawah, dan transisi biru → perak → abu-abu hangat. Tidak menggunakan foto ruangan atau aset milik PxPush.
- Pasangan logo asli Tentang Kopi × TREN pindah ke kiri atas di semua halaman. Navbar tetap tengah pada desktop; tombol menu di kanan pada mobile. Urutan DOM logo juga dipindahkan ke awal header.
- Efek garis analog hanya dekorasi lembut pada hero. Parallax pointer dan entrance singkat menghormati reduced motion; tidak ada kedipan, marquee otomatis, atau scroll hijacking.
- Hero adalah ilustrasi raster bergaya 3D. Cangkir interaktif di bagian TREN tetap memakai model prosedural porselen dan kontrol putar dari v2; materialnya tidak identik dengan hero krom.
- Konten bisnis, menu, harga, dan jam operasional tetap mengacu data yang disetujui. Situs belum dipublikasikan dan masih noindex.

## Aset baru

File: `public/images/coffee-sky-v3.png`, 1672 × 941. Dibuat menggunakan skill imagegen, mode built-in generate. Dipakai untuk hero, poster cangkir, dan ilustrasi Tentang Kami. Aset lama tetap diarsipkan.

Prompt final:

> Create an original premium retro-futurist coffee campaign hero artwork, widescreen 16:9, photographic 3D render. A single sculptural polished CHROME ESPRESSO CUP with a circular handle on the right, filled with dark rich coffee, floating in midair at exact center, slightly tilted with its opening visible from an elevated three-quarter view. A thin matching floating chrome saucer beneath it. Cup occupies about 32 percent image width, centered at 55 percent image height. Background vast deep midnight-to-petrol BLUE SKY, voluminous realistic pale silver-blue cumulus clouds frame lower half and left/right edges, clear dark blue upper 35 percent intentionally empty for web typography. Chrome reflects clouds and subtle warm amber highlights from espresso. Calm surreal high-end design studio campaign, early 2000s futuristic photographic material, visually arresting, elegant rather than cartoon. Strong silhouette, realistic curved metal reflections, detailed coffee surface. NO text, NO letters, NO logos, NO watermark, NO UI, NO borders, NO land, NO buildings, NO island, NO people. Keep bottom corners dark blue with atmospheric clouds so small website copy will be legible. Image only, not a website screenshot.

## Pemeriksaan

- Build produksi mencakup pemeriksaan TypeScript; ESLint berhasil.
- Suite browser memeriksa logo kiri, navbar tengah, semua rute, 58 menu, clipboard, mobile navigation, overflow enam lebar layar, reduced motion, no-JS, dan axe.
- Screenshot desktop/mobile dan laporan terbaru berada di test-results. Skor Lighthouse v2 tidak berlaku untuk v3; gunakan laporan v3 terbaru.
- Hasil final: semua tes browser lulus. Lighthouse mobile build produksi v3: performa 95, aksesibilitas 100, best practices 100; SEO 63 dengan noindex yang disengaja. Skor lab dapat berubah antarperangkat/run.
