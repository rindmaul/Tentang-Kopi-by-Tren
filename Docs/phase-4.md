> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

> Pembaruan 16 September 2026: implementasi dan keputusan visual terbaru berada di [Redesign v2](redesign-v2.md). Keputusan v1 yang bertentangan (foto ruangan dan adegan dua loop) sudah diganti.

# Phase 4: Prototipe Beranda

Status: Prototipe lokal v1, siap ditinjau. Verifikasi: 16 September 2026.

## Implementasi

- Next.js 16.3.5, React 19, TypeScript strict, Tailwind v4 dan token CSS.
- Font Outfit lokal, lisensi disimpan bersama font.
- Header dengan navbar tepat di tengah pada desktop dan logo Tentang Kopi × TREN di kanan atas.
- Navigasi mobile dengan Escape, fokus kembali, serta fallback tanpa JavaScript.
- Hero Tentang Kopi by TREN terpusat di atas kandidat foto counter kedai.
- Bagian TREN, cerita kedai, tiga menu unggulan, alamat, jadwal, Instagram, dan footer.
- Halaman pendukung /menu, /tentang, /kontak, serta 404 agar tautan prototipe berfungsi.
- 58 item menu dari gambar pertama; Fried Sausage Rp15.000; unggulan mengikuti pilihan pemilik.
- Salin Alamat dengan umpan balik sukses/gagal, tanpa tautan Maps yang belum diverifikasi.
- Preview lokal di http://127.0.0.1:3000, metadata noindex.

## Penyesuaian dari rancangan

Foto counter dipakai sebagai kandidat hero untuk memperlihatkan suasana hangat. Foto asli tidak diedit; framing memakai object-fit/transform CSS. Aset ini masih referensi screenshot dan belum siap publikasi.

Tiga menu unggulan memakai daftar nama/harga dengan tautan kategori. Foto produk tidak dipetakan berdasarkan tebakan. Tampilan galeri dan fotografi produk dapat dilengkapi setelah sumber foto yang tepat tersedia.

3D dan transisi scroll lanjut belum diimplementasikan, sesuai urutan Phase 4: tinjau komposisi dahulu. Bagian TREN saat ini memakai logo asli. Motion telah terpasang tetapi belum diimpor; Three.js/Fiber belum dipasang. Jangan menganggap rencana 3d.md sebagai fitur yang sudah berjalan.

## Hasil pemeriksaan

| Pemeriksaan | Hasil |
| --- | --- |
| Build produksi | Lulus, empat rute diprarender |
| ESLint / TypeScript | Lulus |
| Unit data | Lulus, 2 pengujian untuk menu/harga/unggulan |
| Uji browser | Lulus navigasi, menu, clipboard, keyboard, reduced motion, dan tanpa JavaScript |
| Ukuran viewport | 320, 360, 390, 768, 1024, 1440 px; tidak ada overflow horizontal pada empat rute |
| Navbar desktop | Pusat geometris sesuai tengah viewport |
| Axe | Tidak ada pelanggaran pada tag WCAG 2 A/AA dan 2.1 AA yang diuji di empat rute |
| Lighthouse mobile | Performance 96, Accessibility 100, Best Practices 100 |
| SEO Lighthouse | 63; preview memang noindex |

Lighthouse dijalankan pada build produksi localhost dengan simulasi mobile dan Chromium desktop yang tersedia. Ini hasil laboratorium, bukan ukuran pengalaman pengguna nyata atau pengujian Safari/iPhone fisik. Laporan berada di test-results/lighthouse.report.json dan HTML; screenshot serta laporan browser berada di folder yang sama.

CLI Lighthouse sempat gagal saat membersihkan profil sementara Windows. Audit terakhir dijalankan melalui API Lighthouse dengan lifecycle browser Playwright dan selesai sukses.

## Yang ditinjau berikutnya

1. Kecocokan foto latar, ukuran judul, dan komposisi logo/navbar.
2. Ritme ruang kosong dan kehangatan warna.
3. Pemetaan foto menu dan ketersediaan aset bersih.
4. Setelah komposisi sesuai, tambahkan transisi scroll dan 3D mengikuti 3d.md.
5. Lengkapi pin Maps serta kebutuhan rilis sebelum publikasi.

Petunjuk menjalankan terdapat di [README](../README.md). Acuan desain tetap [design.md](design.md).
