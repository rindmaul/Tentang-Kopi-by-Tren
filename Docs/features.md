# Fitur Website — Tentang Kopi by TREN

Status: Revisi 3; cakupan mengikuti fokus profil kedai, menu, dan arah, dengan referensi aset dari pemilik.
Tanggal: 15 September 2026

## 1. Fitur versi awal

| ID | Fitur | Manfaat | Kebutuhan |
| --- | --- | --- | --- |
| F-01 | Beranda dengan akses langsung menu dan lokasi | Mengenal kedai dan merencanakan kunjungan | R-01 |
| F-02 | Menu per kategori | Melihat pilihan dan harga | R-02 |
| F-03 | Cerita TREN dan Tentang Kopi | Memahami hubungan teknologi, komunitas, dan ruang fisik | R-03 |
| F-04 | Kontak bisnis | Menghubungi kedai untuk informasi | R-04 |
| F-05 | Lokasi, jam buka, dan arah | Menemukan kedai di Tangerang Selatan | R-05 |
| F-06 | Suasana dan fungsi ruang | Mengenal tempat untuk kopi, meeting, diskusi, serta kolaborasi | R-06 |
| F-07 | Peralihan visual futuristik ke hangat | Menghubungkan cerita TREN dengan pengalaman kedai | R-07 |
| F-08 | Elemen 3D interaktif | Memberi pengalaman teknologi yang dapat dieksplorasi | R-08 |

## 2. Rincian perilaku

### F-01 — Beranda

- Identitas Tentang Kopi by TREN jelas sejak awal meskipun cerita dibuka dengan konteks TREN.
- Usulan tindakan utama “Lihat Menu”; tindakan pendamping “Petunjuk Arah”.
- Pengunjung dapat melompati cerita melalui navigasi langsung.
- Ringkasan suasana, lokasi, serta tiga menu unggulan pilihan pemilik: Palm Sugar Coffee Latte Rp20.000, Nasi Ayam Lombok Ijo Rp30.000, dan Ice Chocolate Rp15.000.

### F-02 — Menu

- Pengelompokan mengikuti gambar menu pertama (menu-01.png): Kopi Dingin, Minuman Panas, Non-Kopi, Makanan, dan Camilan. Label Minuman Panas mencakup kopi serta minuman panas lain. Gambar kedua tidak digunakan sebagai sumber menu aktif. Transkripsi ada di [content.md](content.md).
- Fried Sausage ditampilkan satu kali dengan harga Rp15.000 sesuai koreksi pemilik.
- Nama, deskripsi, harga, serta varian konsisten.
- Foto sesuai produk jika tersedia.
- Kategori kosong disembunyikan; ketersediaan hanya dinyatakan berdasarkan data yang dikelola.
- Pencarian belum diperlukan sampai ukuran menu diketahui.
- Tidak ada tombol tambah ke keranjang atau checkout.

### F-03 — Cerita ekosistem

- Perkenalan ringkas TREN sebagai perusahaan teknologi dan konektivitas.
- Penyebutan TREN Mobile dan TREN Home sebagai konteks, tanpa harga atau spesifikasi yang belum diberikan.
- Penjelasan ekosistem pelanggan, mitra, dan komunitas.
- Penghubung menuju kedai sebagai ruang bertemu dan berinteraksi.
- Tautan website TREN memakai https://trenworld.com/ sesuai informasi pemilik.

### F-04 — Kontak

- Instagram memakai https://www.instagram.com/tentangkopibytren/. Nomor WhatsApp belum tersedia; jangan memasang nomor contoh.
- Jika nomor WhatsApp digunakan, labelnya “Hubungi Kami” untuk pertanyaan umum.
- Tidak menyatakan bahwa pesan merupakan pemesanan atau reservasi yang terkonfirmasi.
- Formulir kontak belum termasuk.

### F-05 — Lokasi

- Alamat lengkap, jam operasional, dan tautan petunjuk arah.
- Alamat lengkap dan jadwal mingguan tersedia di requirements.md; pin Maps masih perlu diverifikasi dan tidak ditebak.
- Tautan peta cukup untuk versi awal.
- Informasi parkir atau akses transportasi hanya ditambahkan jika datanya tersedia.

### F-06 — Suasana dan ruang

- Tersedia empat screenshot kedai unik dan enam screenshot produk sebagai referensi. Pilih gambar yang layak dan pastikan sumber sebelum publikasi; screenshot yang diperiksa masih memuat antarmuka Google Maps.
- Narasi penggunaan: menikmati kopi, meeting, diskusi, berkumpul, dan kolaborasi.
- Kapasitas, Wi-Fi, stopkontak, ruang privat, atau fasilitas lain tidak diasumsikan.
- Galeri sederhana menjadi bagian profil kedai; tidak memerlukan halaman galeri khusus.

### F-07 — Transisi visual

- Perubahan bertahap dari komposisi presisi dan material sejuk ke pencahayaan serta fotografi hangat.
- Gerak mendukung perpindahan cerita; tipografi dan kontrol tetap konsisten.
- Scroll tetap alami tanpa penguncian untuk menonton animasi.
- Reduced motion menampilkan urutan bagian yang sama dengan perubahan statis.

### F-08 — 3D interaktif

- Usulan satu adegan utama pada beranda untuk menjaga fokus dan beban pemuatan.
- Konsep sementara: bentuk yang mengekspresikan konektivitas, dengan material atau cahaya yang menghangat ketika mendekati cerita kedai.
- Pada desktop, rotasi atau kedalaman merespons pointer; pada sentuh, gestur opsional tidak menghalangi scroll.
- Bila eksplorasi memakai drag, tersedia kontrol berlabel yang dapat dioperasikan keyboard; eksplorasi tidak diperlukan untuk membaca konten.
- Gambar statis tampil selama pemuatan, ketika gagal, atau saat gerak dikurangi.
- Model, sumber aset, dan detail interaksi ditetapkan pada tahap desain.

## 3. Kandidat pengembangan berikutnya

| Fitur | Syarat dipertimbangkan |
| --- | --- |
| CMS | Pemilik perlu memperbarui menu atau konten secara rutin |
| Pencarian menu | Jumlah item menyulitkan penelusuran per kategori |
| Agenda komunitas atau acara | Ada program aktif dan penanggung jawab konten |
| Reservasi ruang | Layanan, kapasitas, jadwal, dan proses konfirmasi telah ditentukan |
| Artikel | Ada rencana editorial dan pengelola |
| Bahasa tambahan | Ada kebutuhan audiens yang jelas |

Pemesanan online, checkout, pembayaran, dan akun pelanggan tidak termasuk versi awal. Penambahan alur transaksi memerlukan perencanaan terpisah.

## 4. Urutan pekerjaan berikutnya

1. Lengkapi aset brand dan informasi kedai.
2. Tinjau sitemap serta susunan cerita beranda.
3. Buat wireframe dan konsep visual, termasuk contoh transisi serta objek 3D.
4. Tentukan teknologi dan cara pembaruan konten.
5. Implementasikan lalu verifikasi kebutuhan dan alur kunjungan.

Lihat [kebutuhan](requirements.md) dan [halaman](pages.md).
