> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

> Pembaruan 16 September 2026: implementasi dan keputusan visual terbaru berada di [Redesign v2](redesign-v2.md). Keputusan v1 yang bertentangan (foto ruangan dan adegan dua loop) sudah diganti.

# Phase 2: Desain Responsif

Status: Aturan layout v1; hasil verifikasi menunggu implementasi.

## 1. Prinsip

Pengunjung ponsel mendapat informasi dan tindakan yang sama dengan desktop. Susunan satu kolom menjadi dasar. Efek visual dapat disederhanakan, sementara menu, alamat, jadwal, dan cerita tetap lengkap.

## 2. Rentang layout

| Lebar | Grid | Gutter luar | Navigasi |
| --- | --- | --- | --- |
| < 640 px | 4 kolom | 16–20 px | Panel |
| 640–1023 px | 8 kolom | 24–32 px | Panel |
| ≥ 1024 px | 12 kolom | Minimal 40 px | Horizontal jika muat |
| ≥ 1440 px | 12 kolom | Otomatis | Konten maksimal 1280 px |

Breakpoint mengikuti kecukupan konten. Jika logo/navigasi terlalu sempit, tetap gunakan panel meskipun mendekati lebar desktop.

## 3. Aturan bagian

| Bagian | Desktop | Tablet | Mobile |
| --- | --- | --- | --- |
| Header | Navbar tepat di tengah, Kopi × TREN kanan atas; sekitar 80 px | Navbar tengah jika muat, selain itu panel; logo kanan | Menu kiri, logo kanan; minimal 72 px, dua baris bila perlu |
| Hero | Nama brand terpusat di atas kandidat foto kedai | Teks terpusat, crop menyesuaikan | Teks terpusat dan tombol di bawah, foto tetap latar |
| TREN | Teks maksimal 60ch | Blok ringkas | Satu kolom |
| Penghubung | Kalimat besar, ruang luas | Judul mengecil | Kalimat membungkus alami |
| Interior | Foto lebar sekitar 16:9 | 4:3 | 4:3 atau 3:2 sesuai subjek |
| Suasana | Dua foto beda ukuran | Dua jika muat | Foto bertumpuk |
| Menu unggulan | Satu besar, dua kecil | Dua kolom | Tiga item bertumpuk |
| Menu lengkap | Dua kolom per kategori | Dua jika nama/harga muat | Satu kolom |
| Lokasi/jadwal | Dua kolom | Dua jika terbaca | Alamat → jadwal → tindakan |
| Footer | Kelompok berdampingan | Membungkus | Bertumpuk |

Tidak memakai carousel untuk menyembunyikan menu unggulan. Ketiga item dapat ditemukan melalui scroll biasa.

## 4. Tipografi

- H1 mobile 36–44 px, tablet 48–60 px, desktop 64–88 px.
- H2 mobile 28–34 px, tablet 36–44 px, desktop 40–56 px.
- Isi minimal 16 px; desktop dapat 18 px.
- Tombol/navigasi 16 px dengan target minimal 44 × 44 px.
- Harga tidak membungkus; nama boleh membungkus. Kolom nama fleksibel, kolom harga mengikuti isi.
- Alamat dan nama tidak dipotong dengan ellipsis.
- Jangan memaksakan line break desktop pada mobile. Hero boleh tiga baris pada layar kecil.
- Teks dapat diperbesar 200% tanpa menutupi kontrol.

## 5. Hero dan media

- Tinggi hero mengikuti konten; tidak memaksa satu layar atau memotong pada landscape.
- Teks/tombol berupa konten di atas latar foto; judul terpusat horizontal dan mendekati tengah vertikal dengan ruang aman untuk header.
- Jika memakai tinggi viewport, gunakan unit dinamis dan minimum yang aman.
- Foto hero mengisi bidang dengan crop/focal point khusus setiap ukuran. Overlay menjaga keterbacaan. 3D pindah ke bagian TREN setelah hero dengan rasio tetap.
- Pada layar pendek, kurangi ruang dekoratif sebelum mengecilkan teks.
- Sediakan gambar responsif sesuai ukuran layar; gambar di bawah layar awal dimuat bertahap.
- Crop mempertahankan subjek, logo, dan wajah; tidak ada pengeditan aset dalam fase dokumen ini.
- Logo memakai object-fit contain dengan proporsi asli.

## 6. Kategori dan daftar menu

- Lima kategori: Kopi Dingin, Minuman Panas, Non-Kopi, Makanan, Camilan.
- Desktop berupa baris tautan, mobile boleh membungkus beberapa baris.
- Anchor menuju bagian; kategori lain tidak disembunyikan.
- Jika kategori sticky, hitung offset header; pada layar pendek bar boleh statis.
- Heading kategori memakai scroll-margin-top agar tidak tertutup.
- Menu mobile berupa daftar semantik, bukan tabel yang memaksa gulir horizontal.
- Item tanpa foto tetap menampilkan nama/harga dengan layout utuh.

## 7. 3D pada layar kecil

- Kemampuan perangkat tidak ditentukan hanya dari lebar layar.
- Sentuh memakai tombol eksplorasi opsional, tanpa mengambil alih scroll.
- Canvas tidak menutupi teks/tombol atau menjadi penangkap gesture seluruh halaman.
- Kontrol di luar area visual, dengan jarak sentuh cukup.
- Poster memakai rasio sama dengan canvas untuk mencegah layout meloncat.
- Reduced motion, WebGL gagal, dan hemat data mengikuti [interactions.md](interactions.md).

## 8. Kondisi khusus

- Landscape mobile: hero tidak dipaksa satu layar.
- Zoom/pembesaran font: navigasi boleh menjadi panel dan isi kembali satu kolom.
- Safe area perangkat diberi ruang; tidak ada tombol tetap di bawah layar pada versi awal.
- Alamat panjang membungkus alami; tautan dapat memakai label pendek.
- Gambar gagal mempertahankan ruang dan informasi produk.
- Tanpa JavaScript, konten dan tautan navigasi tetap tersedia melalui fallback.
- Fokus keyboard tidak tertutup header sticky.

## 9. Matriks verifikasi

| Ukuran/kondisi | Fokus pemeriksaan |
| --- | --- |
| 320 × 568 | Reflow minimum, nama/harga, overflow |
| 360 × 800 | Hero, panel, tombol, unggulan |
| 390 × 844 | Target sentuh dan gambar |
| 768 × 1024 | Tablet, kategori, alamat |
| 1024 × 768 | Peralihan navigasi dan hero |
| 1440 × 900 | Komposisi desktop |
| 1920 × 1080 | Batas lebar dan ruang luar |
| 844 × 390 landscape | Header dan tinggi hero |
| Teks 200% / zoom hingga reflow setara 320 px | Informasi/kontrol utuh |
| Reduced motion / JavaScript gagal | Konten dan navigasi |
| WebGL/gambar gagal | Fallback stabil |

Target browser: Chrome desktop, Chrome Android, Safari iOS bila tersedia. Catat batas pengujian; simulasi ukuran tidak menggantikan perangkat nyata.

## 10. Penerimaan

Tidak ada scroll horizontal tidak disengaja, konten terpotong, tombol bertumpuk, harga terpisah dari produk, atau navigasi tersembunyi tanpa akses. Menu, alamat, dan jadwal dapat dibaca pada kondisi utama. Belum ada hasil uji browser pada fase ini.

Lihat [design.md](design.md), [content.md](content.md), dan [interactions.md](interactions.md).

