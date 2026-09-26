> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

> Pembaruan 16 September 2026: implementasi dan keputusan visual terbaru berada di [Redesign v2](redesign-v2.md). Keputusan v1 yang bertentangan (foto ruangan dan adegan dua loop) sudah diganti.

# Phase 2: Desain Website

Status: Konsep v2 eksploratif sesuai arahan terbaru pemilik; semua pilihan dapat berubah; belum merupakan implementasi atau hasil uji browser.

## 1. Arah desain

Website profil Tentang Kopi by TREN untuk calon pengunjung, pelanggan, mitra bisnis, dan komunitas. Bahasa visual modern, premium, minimalis, berorientasi teknologi, dan hangat. Pendekatan berupa estetika brand kustom, bukan design system perusahaan lain.

Mengikuti skill design-taste-frontend: DESIGN_VARIANCE 6, MOTION_INTENSITY 4, VISUAL_DENSITY 2. Komposisi elegan dan santai, gerak lembut, serta ruang kosong luas. Data bisnis mengikuti [vision.md](vision.md) dan [requirements.md](requirements.md); rincian visual berikut merupakan usulan desain.

## 2. Konsep: Koneksi yang terasa dekat

**Pembuka Tentang Kopi by TREN → konteks TREN → peralihan lembut → ruang kedai → pilihan menu → kunjungan.**

TREN hadir melalui permukaan gelap, bentuk presisi, dan silver. Kehangatan bertambah melalui pencahayaan, material kayu, dan foto kedai. Identitas Tentang Kopi terlihat sejak layar pertama.

Satu tema dasar gelap digunakan di seluruh website. Peralihan bergerak dari charcoal sejuk menuju charcoal hangat sesuai permintaan pemilik. Logo, tombol, tipografi, dan aksen tetap konsisten; foto menjadi sumber utama nuansa hangat.

## 3. Palet usulan

Tentang Kopi belum memiliki warna resmi. Token ini merupakan usulan untuk website.

| Token | Warna | Pemakaian |
| --- | --- | --- |
| Background tech | #101214 | Pembuka dan konteks TREN |
| Background warm | #1C1917 | Kedai dan halaman praktis |
| Surface | #282421 | Panel kecil dan navigasi mobile |
| Text primary | #F5F3EF | Heading dan isi utama |
| Text secondary | #C7C1BA | Isi pendukung dan jadwal |
| Accent | #D8B487 | Tombol utama dan fokus |
| On accent | #171411 | Teks tombol utama |
| Border | #655D55 | Garis pemisah seperlunya |
| Silver | #BFC5CA | Material 3D dan konteks TREN |

Silver tidak menjadi warna tombol kedua. Aksen sama di seluruh website. Kontras pasangan teks dan tombol harus diverifikasi pada implementasi, termasuk saat latar berubah. Hindari teks di area foto yang ramai.

## 4. Tipografi dan tata letak

- Kandidat font: Outfit, dengan fallback system-ui, sans-serif. Periksa ketersediaan dan lisensi sebelum penggunaan; bukan font resmi brand.
- Satu keluarga huruf: bobot 400 isi, 500 navigasi, 600 judul.
- H1 desktop 64–88 px, tablet 48–60 px, mobile 36–44 px; line-height 1,05–1,12.
- H2 desktop 40–56 px, mobile 28–34 px; isi 16–18 px dengan line-height 1,6.
- Lebar paragraf maksimal sekitar 60 karakter per baris; harga memakai angka berlebar konsisten.
- Konten maksimal 1280 px; grid 12 kolom desktop, 8 tablet, 4 mobile.
- Skala jarak: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 px.
- Jarak antarbagian desktop 96–128 px, mobile 56–72 px.
- Sudut gambar/panel 12 px, tombol 8 px; konten tidak semuanya dibungkus kartu.

## 5. Logo dan fotografi

- Header kanan atas menampilkan dua logo berdampingan sebagai “Tentang Kopi × TREN”. Tanda × adalah pemisah komposisi, bukan perubahan bentuk logo atau klaim logo resmi baru. Navbar desktop berada tepat di tengah.
- Logo TREN muncul pada bagian ekosistem dan footer, dengan proporsi asli.
- PNG Tentang Kopi berlatar putih: pada draft dapat ditaruh di bidang putih bersih. Jangan menggambar ulang atau mengubah logo otomatis.
- PNG TREN berlatar hitam: gunakan pada bidang sesuai tanpa meregangkan gambar.
- Jangan memperbesar PNG kecil hingga kabur; aset resolusi tinggi tetap perlu disiapkan untuk publikasi.
- Foto referensi menunjukkan panel kayu, dinding gelap, logo bercahaya, dan area duduk.
- Screenshot yang masih memuat UI Google Maps merupakan referensi, belum otomatis layak menjadi aset publik. Pemetaan ada di [content.md](content.md).

## 6. Wireframe beranda desktop

Arahan terbaru pemilik: elegan, santai, clean; nama brand di tengah hero. Foto outlet/interior adalah kandidat latar, belum pilihan final.

```text
┌────────────────────────────────────────────────────────────────────┐
│           Beranda  Menu  Tentang Kami  Lokasi    [Kopi × TREN]      │
│           ← navbar terpusat di viewport →       kanan atas        │
│                                                                    │
│               FOTO OUTLET / INTERIOR (kandidat)                    │
│                 Lapisan gelap lembut untuk teks                    │
│                                                                    │
│                         Tentang Kopi                               │
│                            by TREN                                 │
│                                                                    │
│                 Kopi, pertemuan, dan percakapan.                    │
│                    [Lihat Menu] [Lihat Lokasi]                      │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│ TREN dan ekosistem · 3D kecil sebagai aksen opsional penempatan     │
│ Charcoal dengan pencahayaan hangat yang sudah hadir sejak awal     │
├────────────────────────────────────────────────────────────────────┤
│ Peralihan: warna senada, foto mulai hadir, gerak perlahan           │
│ Dari konektivitas, tumbuh ruang untuk bertemu.                      │
├────────────────────────────────────────────────────────────────────┤
│ Cerita kedai → foto suasana → tiga menu unggulan → lokasi → footer │
└────────────────────────────────────────────────────────────────────┘
```

- Navbar menggunakan tiga zona: ruang kiri penyeimbang, navigasi tengah, kelompok logo kanan. Lebar logo tidak boleh menggeser pusat navigasi.
- Judul berada di pusat komposisi hero secara horizontal dan mendekati tengah secara vertikal, memperhitungkan header. “Tentang Kopi” dominan, “by TREN” lebih kecil sebagai satu judul semantik.
- Foto latar diberi overlay charcoal lembut; tempat tetap terlihat dan teks terbaca. Jangan menggelapkan foto hingga suasana hilang.
- Kandidat awal interior: foto kedai/Screenshot 2026-09-15 193205.png. Masih screenshot dengan UI Google Maps; kelayakan crop dan sumber bersih harus ditinjau sebelum publikasi. Foto outlet lain tetap dapat dipilih.
- Jika belum ada foto yang cocok, mockup memakai bidang charcoal hangat berlabel internal sebagai alternatif sementara; latar final belum dikunci.
- Hilangkan pembagian hero teks kiri/3D kanan. 3D tetap bagian konsep keseluruhan, ditempatkan lebih tenang pada bagian TREN setelah hero; bentuk/penempatan dapat berubah.
- Hero memiliki dua tindakan sederhana di bawah pengantar. Lihat Lokasi menuju /kontak; Petunjuk Arah pada bagian lokasi menunggu pin terverifikasi, sementara gunakan Salin Alamat.
- Menu unggulan tetap Palm Sugar Coffee Latte Rp20.000, Nasi Ayam Lombok Ijo Rp30.000, dan Ice Chocolate Rp15.000, dengan pemetaan foto yang benar.

## 7. Wireframe mobile

```text
┌─────────────────────────────┐
│ [Menu]        [Kopi × TREN]  │
│                             │
│    Foto kedai + overlay     │
│                             │
│        Tentang Kopi         │
│           by TREN           │
│    Pengantar singkat        │
│        [Lihat Menu]         │
│        [Lihat Lokasi]       │
│                             │
├─────────────────────────────┤
│ TREN · 3D / poster kecil    │
│ Peralihan lembut            │
│ Cerita dan suasana kedai    │
│ Tiga menu unggulan          │
│ Alamat, jadwal, footer      │
└─────────────────────────────┘
```

Adaptasi mobile merupakan usulan: tombol Menu di kiri, kedua logo tetap di kanan; tautan navbar tampil terpusat di panel saat dibuka. Bila ruang terlalu sempit, gunakan dua baris header daripada mengecilkan logo atau target sentuh berlebihan.
## 8. Halaman pendukung

| Halaman | Urutan | Komposisi |
| --- | --- | --- |
| /menu | Judul → kategori → item/harga → lokasi | Daftar dua kolom desktop, satu kolom mobile |
| /tentang | Hubungan brand → TREN → kedai → foto → lokasi | Paragraf pendek dan foto dominan, tanpa adegan 3D tambahan |
| /kontak | Alamat → jadwal → arah → Instagram | Dua kolom desktop, bertumpuk mobile |
| 404 | Penjelasan → Beranda / Menu | Sederhana dan konsisten |

Menu ditulis sebagai teks yang dapat dibaca, bukan satu gambar besar. Navbar tidak perlu tombol lokasi tambahan yang menduplikasi tautan navigasi.

## 9. Komponen bersama

- Header sticky: lapisan gelap lembut di atas foto, beralih ke latar solid senada saat melewati hero; sekitar 80 px desktop dan minimal 72 px mobile. Navbar tengah, kelompok logo kanan atas. Keterbacaan lebih penting daripada transparansi.
- Tombol utama aksen dengan teks gelap; sekunder outline atau tautan bergaris bawah.
- Fokus keyboard terlihat dan tidak terpotong.
- Item menu: nama kiri, harga kanan, deskripsi opsional di bawah; nama boleh membungkus.
- Jadwal empat kelompok hari; tidak ada status “buka sekarang” pada versi awal.
- Footer tanpa nomor WhatsApp kosong. Ikon memakai satu keluarga yang konsisten.

## 10. Pemeriksaan fase desain

Konsep, token, dan wireframe telah dirumuskan. Belum ada klaim tampilan telah dirender atau lolos uji browser. Mockup/prototipe berikutnya memverifikasi komposisi, font, kontras, dan aset publik.

- Copy/menu mengikuti [content.md](content.md).
- Tindakan, keyboard, sentuh, dan 3D mengikuti [interactions.md](interactions.md).
- Aturan layar kecil mengikuti [responsive.md](responsive.md).
- Peta, foto siap publikasi, dan detail fasilitas tetap mengikuti status sumber dalam kebutuhan.

