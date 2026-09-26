# Rencana Halaman — Tentang Kopi by TREN

Status: Revisi 3; empat halaman di bawah merupakan usulan struktur berdasarkan brief dan aset terbaru.
Tanggal: 15 September 2026

## 1. Sitemap

```text
/             Beranda
/menu         Menu
/tentang      Tentang Kami
/kontak       Lokasi & Kontak
```

Navigasi: Beranda, Menu, Tentang Kami, Lokasi & Kontak.
Akses “Lihat Menu” dan “Petunjuk Arah” tersedia tanpa mengikuti seluruh cerita beranda.

## 2. Beranda — /

**Tujuan:** memperkenalkan kedai melalui cerita ekosistem TREN dan mengantar pengunjung menuju menu serta kunjungan.

| Urutan | Bagian | Isi | Arah visual |
| --- | --- | --- | --- |
| 1 | Pembuka | Tentang Kopi by TREN terpusat, tombol menu dan lokasi | Kandidat latar foto kedai, navbar tengah, logo Kopi × TREN kanan atas; elegan dan santai |
| 2 | Ekosistem TREN | TREN, TREN Mobile, TREN Home; pelanggan, mitra, dan komunitas | Charcoal senada, silver lembut, dan aksen 3D; deskripsi ringkas |
| 3 | Penghubung cerita | Konektivitas menuju pertemuan dan interaksi langsung | Warna, cahaya, dan material mulai menghangat |
| 4 | Tentang Kopi | Kedai di Tangerang Selatan untuk kopi, meeting, diskusi, dan kolaborasi | Foto ruang asli, komposisi lapang, nuansa hangat |
| 5 | Suasana ruang | Foto dan narasi aktivitas yang dapat dilakukan | Lebih intim, menonjolkan ruang serta manusia |
| 6 | Pilihan menu | Palm Sugar Coffee Latte Rp20.000, Nasi Ayam Lombok Ijo Rp30.000, Ice Chocolate Rp15.000; tautan menu lengkap | Foto produk dan informasi ringkas |
| 7 | Kunjungi kami | Alamat, jam buka, petunjuk arah | Informasi praktis, mudah dipindai |
| 8 | Footer | Identitas, navigasi, kontak, media sosial resmi | Konsisten dengan sistem visual |

**Usulan narasi penghubung, belum copy final:** “Dari konektivitas, tumbuh ruang untuk bertemu.”

**Fitur:** F-01, ringkasan F-02–F-06, F-07, F-08.

**Batas desain:** konteks TREN dibuat ringkas agar kedai tetap jelas sebagai fokus website. Tidak ada intro wajib, scroll terkunci, atau konten penting yang menunggu 3D selesai.

## 3. Menu — /menu

**Tujuan:** membantu pengunjung melihat pilihan sebelum datang.

Urutan:
1. Judul dan pengantar menu.
2. Navigasi kategori sesuai menu asli.
3. Daftar item dengan nama, deskripsi, harga, varian, dan foto jika tersedia.
4. Akses lokasi dan petunjuk arah.

**Visual:** mengikuti nuansa hangat Tentang Kopi; tipografi mudah dibaca, penempatan harga konsisten, animasi ringan. Tidak membutuhkan adegan 3D.

**Sumber:** gambar menu pertama dengan logo Tentang Kopi; Fried Sausage dikoreksi menjadi Rp15.000. Item dari gambar kedua tidak digabungkan.

**Kondisi:** kategori kosong disembunyikan; data yang belum diberikan tidak diganti dengan menu atau harga rekaan.

**Fitur:** F-02 dan akses F-05.

## 4. Tentang Kami — /tentang

**Tujuan:** menjelaskan hubungan TREN dan Tentang Kopi lebih mendalam.

Urutan:
1. Ringkasan hubungan kedua brand.
2. TREN sebagai perusahaan teknologi dan konektivitas.
3. TREN Mobile dan TREN Home dalam konteks ekosistem.
4. Pelanggan, mitra bisnis, dan komunitas.
5. Tentang Kopi sebagai ruang fisik untuk pertemuan dan kolaborasi.
6. Foto suasana dan fungsi ruang.
7. Tautan menuju menu serta lokasi.

**Visual:** transisi sejuk ke hangat dalam bentuk lebih sederhana dari beranda; sistem tipografi dan navigasi sama.

**Batas konten:** sejarah, spesifikasi layanan, fasilitas, dan klaim kemitraan hanya ditambahkan jika diberikan atau diverifikasi pemilik.

**Fitur:** F-03, F-06, F-07.

## 5. Lokasi & Kontak — /kontak

**Tujuan:** memudahkan kunjungan ke kedai di Tangerang Selatan.

Urutan:
1. Nama kedai dan alamat lengkap.
2. Jam operasional.
3. Tombol “Petunjuk Arah” menuju titik peta resmi.
4. Foto depan kedai jika tersedia untuk membantu pengenalan lokasi.
5. Kontak dan media sosial publik.
6. Informasi akses atau parkir jika sudah dikonfirmasi.

**Visual:** hangat, sederhana, dan mengutamakan informasi; tanpa 3D.

**Data tersedia:** alamat lengkap, jam buka tujuh hari, dan Instagram; gunakan data pada requirements.md. Tautan pin Maps dan nomor WhatsApp belum tersedia; foto depan kedai perlu dipilih dari referensi jika sesuai.

**Fitur:** F-04, F-05.

## 6. Sistem visual bersama

- Karakter: modern, premium, minimalis, teknologi yang tetap terasa human.
- Usulan pengaturan desain: DESIGN_VARIANCE 6, MOTION_INTENSITY 4, VISUAL_DENSITY 2; komposisi khas brand, gerak terarah, dan ruang kosong luas.
- Pendekatan berupa estetika brand kustom; belum memilih framework atau design system teknis.
- Heading sans-serif besar dengan ukuran responsif; font final mengikuti aset dan lisensi.
- Dua suasana dalam satu sistem: TREN gelap dengan detail silver/metalik, lalu kedai bernuansa charcoal hangat, kayu, dan cahaya lembut sebagai usulan. Logo referensi tersedia; Tentang Kopi belum memiliki warna resmi. Palet final ditentukan pada desain.
- Aksen, bentuk tombol, grid, dan navigasi konsisten selama transisi.
- Header mobile ringkas, menu dapat dibuka dengan keyboard, fokus jelas, dan halaman aktif ditandai.
- Fotografi tempat serta produk memakai aset asli; visual konseptual tidak dipresentasikan sebagai keadaan kedai sebenarnya.
- Motion tidak memengaruhi akses informasi. Reduced motion dan kegagalan 3D memiliki tampilan statis yang tetap utuh.
- Halaman tidak ditemukan memberi akses kembali ke beranda dan menu.

## 7. Alur pengunjung

| Kebutuhan | Alur |
| --- | --- |
| Mengenal hubungan brand | Beranda → Tentang Kami → Lokasi & Kontak |
| Melihat suasana | Beranda → Suasana ruang → Petunjuk Arah |
| Memeriksa menu | Navigasi → Menu → Petunjuk Arah |
| Langsung berkunjung | Navigasi → Lokasi & Kontak → Peta |
| Bertanya tentang ruang | Tentang Kami → Lokasi & Kontak → Saluran kontak |

## 8. Detail yang perlu diselesaikan sebelum desain final

Tautan pin Maps, seleksi aset screenshot untuk publikasi, palet final, konsep objek 3D, dan konfirmasi struktur empat halaman. Logo, acuan menu pertama, koreksi harga Fried Sausage, tiga menu unggulan, gambar kedai/produk, alamat, jam buka, dan Instagram sudah diterima. Pengelola konten belum ditentukan.

Halaman transaksi dan reservasi tidak termasuk sitemap versi awal. Halaman privasi dipertimbangkan sesuai layanan pengumpulan data yang benar-benar dipilih.

Lihat [visi](vision.md), [kebutuhan](requirements.md), dan [fitur](features.md).

## 9. Dokumen Phase 2

- [Desain dan wireframe](design.md): konsep visual, token, serta komposisi desktop/mobile.
- [Konten](content.md): copy, transkripsi menu, dan pemetaan aset.
- [Interaksi](interactions.md): navigasi, animasi, 3D, dan fallback.
- [Responsif](responsive.md): aturan layout dan matriks verifikasi.

Rincian desain dan label kategori terbaru mengikuti dokumen Phase 2; data bisnis tetap mengikuti requirements.md dan keputusan pemilik.

