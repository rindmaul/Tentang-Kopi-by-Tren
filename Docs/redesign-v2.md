> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

# Redesign beranda v2 — 16 September 2026

Dokumen ini menggantikan keputusan visual v1 yang memakai foto ruangan, serta rancangan adegan dua loop dalam 3d.md. Status: prototipe lokal, belum dipublikasikan.

## Arah visual

Referensi yang ditinjau: https://withmarble.com/?ref=lapaninja. Prinsip yang diadaptasi adalah dunia imajinatif memenuhi layar, tipografi sangat besar, dan latar yang menyambung antarbagian. Aset dan konten Marble tidak disalin.

- Hero: pulau kopi dengan cangkir porselen, laut teal, tanaman kopi, dan cahaya keemasan.
- Navbar tetap di tengah desktop; pasangan logo asli di kanan atas; nama brand terpusat.
- Palet bertransisi dari teal gelap ke hijau hangat dan aksen pasir. Palet ini usulan website, bukan warna resmi brand.
- Urutan: hero → manifesto → hubungan TREN dan kopi + cangkir interaktif → cerita → tiga menu unggulan → lokasi.
- Foto outlet/ruangan yang diberikan pengguna tidak ditampilkan di beranda maupun Tentang Kami. Arsip sumber tetap tersimpan.

## Implementasi dan batasan

- Hero adalah gambar raster bergaya 3D dengan parallax pointer halus, bukan dunia WebGL penuh.
- WorldStage menggunakan Motion values dan springs; reduced motion meniadakan parallax.
- CoffeeExperience memuat CoffeeCanvas secara dinamis hanya setelah pengguna mengaktifkannya. Model cangkir memakai geometri prosedural Three.js dan React Three Fiber.
- Tombol kiri, kanan, dan reset dapat dipakai dengan keyboard. Fokus berpindah ke kontrol setelah aktivasi.
- Canvas memakai frameloop demand, DPR maksimum 1,5; animasi berhenti ketika tidak terlihat atau tab tersembunyi.
- Reduced motion memakai poster. Error pemuatan/render dan kehilangan konteks WebGL mengembalikan poster dengan pesan status.
- Poster menampilkan ilustrasi konsep, bukan screenshot model cangkir yang identik. Saat modul dimuat, tersedia indikator teks.
- React 19.2.8, Fiber 9.7.0, Three.js 0.186.0; versi terkunci di package-lock.json.
- Tidak ada scroll hijacking, autoplay, maupun pemakaian aset 3D dari CDN.

## Asal aset visual

Mode: built-in imagegen, generate gambar baru. File lokal: `public/images/coffee-world-v2.png` (1672 × 941). Ilustrasi ini fiktif, bukan kondisi atau fasilitas kedai yang sebenarnya.

Brief prompt yang digunakan: premium stylized 3D cinematic coffee brand world, 16:9; fictional island garden in a dark teal sea at dusk; oversized ivory coffee cup with espresso in the center lower half; coffee plants with red cherries, terraced sandstone steps, amber lanterns and brass pathways; no people or buildings; sculptural realistic materials; petrol teal, foliage green, terracotta, ivory and copper; clean upper 40 percent sky for typography; no text, logos or interface; foreground fading into #10292c.

## Verifikasi

- Build produksi, TypeScript, ESLint, dan tes data menu berhasil.
- Tes browser: empat rute, 58 item menu, clipboard, navbar tengah, navigasi mobile, enam lebar layar (320–1440), reduced motion, tanpa JavaScript, dan axe WCAG A/AA berhasil.
- Hero dan render cangkir diperiksa secara visual di browser. Laporan otomatis dan screenshot tersedia di test-results.
- Lighthouse mobile pada build produksi: performa 91, aksesibilitas 100, best practices 100. SEO 63 karena prototipe sengaja noindex; skor dapat berubah antarperangkat/run.
- Metadata noindex tetap aktif karena belum dipublikasikan. Pin Maps dan kontak reservasi belum dikonfirmasi.
