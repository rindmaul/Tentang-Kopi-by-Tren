# Kebutuhan Website — Tentang Kopi by TREN

Status: Revisi 3; informasi operasional dan aset diterima, rincian implementasi dan target kualitas merupakan usulan.
Tanggal: 15 September 2026

## 1. Dasar yang dikonfirmasi

- Nama: Tentang Kopi by TREN.
- Bagian dari ekosistem perusahaan teknologi dan konektivitas TREN.
- TREN memiliki solusi seperti TREN Mobile dan TREN Home.
- Kedai berada di Tangerang Selatan dan menjadi ruang untuk kopi, meeting, berkumpul, diskusi, kolaborasi, serta interaksi mitra.
- Fokus website: profil kedai, menu, dan arah ke lokasi.
- Karakter: modern, premium, minimalis, berorientasi teknologi, human, hangat.
- Pengalaman visual: tipografi besar, whitespace, animasi halus, 3D interaktif, dan transisi futuristik menuju hangat.

## 2. Kebutuhan fungsional

| ID | Kebutuhan | Kriteria penerimaan |
| --- | --- | --- |
| R-01 | Pengenalan kedai | Identitas Tentang Kopi terlihat sejak layar awal; menu dan lokasi dapat diakses langsung |
| R-02 | Menu | Item memiliki nama, kategori, deskripsi, harga atau keterangan harga yang disetujui; varian ditampilkan jika ada |
| R-03 | Cerita ekosistem | Menjelaskan TREN, menyebut TREN Mobile dan TREN Home secara ringkas, serta menjelaskan peran kedai; spesifikasi tidak dikarang |
| R-04 | Kontak | Saluran publik yang diberikan pemilik dapat dibuka dan tujuan tautannya telah diperiksa |
| R-05 | Lokasi dan jam buka | Alamat lengkap, jam operasional, dan tautan peta terverifikasi tersedia; tombol arah menuju kedai yang tepat |
| R-06 | Profil ruang | Menampilkan fungsi meeting, berkumpul, diskusi, dan kolaborasi dengan teks serta foto asli; fasilitas hanya dicantumkan setelah dikonfirmasi |
| R-07 | Transisi visual | Bagian TREN berubah bertahap menuju nuansa kedai yang hangat dengan tipografi dan navigasi konsisten |
| R-08 | 3D interaktif | Minimal satu elemen 3D merespons input pada perangkat yang mendukung; tersedia tampilan statis jika gagal atau gerak dikurangi |

## 3. Ruang lingkup versi awal

Termasuk profil, cerita ekosistem, suasana ruang, menu, lokasi, jam buka, kontak, animasi, dan 3D sesuai kebutuhan di atas.

Pemesanan WhatsApp, keranjang, checkout, pembayaran, akun pelanggan, serta reservasi otomatis berada di luar versi awal. Informasi bahwa kedai digunakan untuk meeting tidak berarti layanan booking atau ruangan privat sudah tersedia.

## 4. Kebutuhan visual dan interaksi

- Usulan komposisi: ruang kosong luas, heading sans-serif besar, hierarki sederhana, foto asli berukuran dominan pada bagian kedai.
- TREN memakai tema gelap menurut pemilik. Usulan warna website: hitam/charcoal dengan detail silver pada bagian TREN, beralih menuju charcoal hangat, kayu, dan cahaya lembut pada bagian kedai. Tentang Kopi belum memiliki warna resmi; ini usulan desain, bukan panduan brand resmi.
- Perubahan suhu warna merupakan kebutuhan eksplisit pemilik; sistem tipografi, tombol, dan navigasi tetap menyatu.
- Objek 3D final masih harus ditentukan. Konsep awal: bentuk konektivitas dengan perubahan pencahayaan menuju suasana kopi.
- Interaksi mouse dapat memberi pergeseran atau rotasi ringan; perangkat sentuh tidak bergantung pada hover dan tetap dapat menggulir halaman secara normal.
- Tidak ada informasi penting yang hanya tersedia di dalam objek 3D.
- Halaman menu dan lokasi mengutamakan keterbacaan serta akses cepat.

## 5. Target kualitas yang diusulkan

- Responsif: tidak ada gulir horizontal yang tidak disengaja pada lebar 360, 768, dan 1440 piksel.
- Aksesibilitas: navigasi keyboard, fokus terlihat, heading berurutan, teks alternatif foto, dan kontras teks normal minimal 4,5:1.
- Gerak: hormati prefers-reduced-motion dengan menghilangkan parallax dan gerak berkelanjutan; cerita dan seluruh tindakan tetap tersedia.
- Ketahanan 3D: saat pemuatan gagal atau WebGL tidak tersedia, gambar statis menggantikan objek tanpa membuat halaman kosong.
- Performa: teks, navigasi, dan tombol tampil tanpa menunggu 3D; aset 3D dimuat terpisah, rendering berhenti saat tidak terlihat, gambar dikompresi, serta ruang aset dipesan untuk mencegah pergeseran layout.
- Target awal Lighthouse Performance mobile minimal 90 pada halaman representatif dengan kondisi uji dicatat. Jika 3D menghambat target, optimalkan atau kurangi kompleksitasnya dan uji kembali.
- SEO: judul dan deskripsi tiap halaman, heading jelas, sitemap, serta informasi nama, alamat, dan kontak konsisten. Data terstruktur bisnis hanya memakai informasi yang sudah diverifikasi.
- Keandalan: semua tautan, navigasi mobile, fallback aset, serta halaman tidak ditemukan diperiksa.
- Keamanan: HTTPS saat publik dan tidak ada rahasia layanan di frontend.
- Privasi: tautan peta biasa cukup untuk versi awal; jika analitik atau peta tertanam ditambahkan, tentukan kebutuhan data dan pemberitahuan privasinya.
- Kompatibilitas: uji alur utama pada Chrome desktop dan browser mobile yang disepakati; batas pengujian dicatat.

## 6. Konten dan aset yang dibutuhkan

| Materi | Status |
| --- | --- |
| Konteks TREN, fungsi kedai, karakter brand | Sudah diberikan pemilik |
| Logo TREN dan Tentang Kopi | PNG referensi diterima; SVG/transparan resolusi tinggi belum tersedia |
| Warna dan font | Tentang Kopi belum memiliki warna resmi; TREN bertema gelap menurut pemilik; font belum ditentukan |
| Alamat lengkap dan tautan titik peta | Alamat diberikan; tautan pin Maps belum terverifikasi |
| Jam operasional | Jadwal tujuh hari diberikan, lihat bagian 6.1 |
| Menu, kategori, harga, varian | Gambar pertama ditetapkan sebagai acuan; Fried Sausage Rp15.000; tiga menu unggulan sudah dipilih |
| Foto kedai dan produk | ZIP diterima: 4 gambar kedai unik dan 6 gambar produk; berupa screenshot, perlu seleksi kelayakan publikasi |
| Kontak dan media sosial | Instagram diberikan; nomor WhatsApp belum diberikan; website TREN diberikan |
| Fasilitas, kapasitas, dan ketentuan penggunaan ruang | Perlu konfirmasi sebelum ditampilkan |
| Aset atau arahan objek 3D | Konsep belum final |

Konten contoh dalam desain harus ditandai dan diganti sebelum publikasi. Tidak mengarang alamat, menu, harga, atau fasilitas.

### 6.1 Data operasional dari pemilik

Alamat: Ruko Allerton Lane Blok CCI No.02, Sawah Lima, Ciputat, Serua Indah, Tangerang Selatan, Banten 15413, Indonesia.

| Hari | Jam buka (WIB) |
| --- | --- |
| Senin–Kamis | 10.00–21.00 |
| Jumat | 10.00–22.00 |
| Sabtu | 08.00–22.00 |
| Minggu | 08.00–21.00 |

- Instagram: [@tentangkopibytren](https://www.instagram.com/tentangkopibytren/), diberikan pemilik; parameter berbagi dihapus.
- Website TREN: [trenworld.com](https://trenworld.com/), diberikan pemilik dan dapat diakses; pemeriksaan mengarah ke /my. Tema gelap bersumber dari keterangan pemilik.
- Google Maps: belum ada tautan pin terverifikasi. Jangan menebak koordinat; alamat dapat ditampilkan selama perencanaan.
- Jadwal khusus hari libur belum diberikan.

### 6.2 Catatan sumber menu dan foto

- Salinan referensi tersimpan di Assets/references; detail ada di [catatan konten](content-notes.md).
- Pemilik menetapkan gambar pertama dengan logo Tentang Kopi (menu-01.png) sebagai acuan menu aktif. Gambar kedua hanya disimpan sebagai arsip dan tidak digabungkan.
- Koreksi pemilik: Fried Sausage Rp15.000; abaikan baris Rp18.000 yang duplikat.
- Menu unggulan: Palm Sugar Coffee Latte Rp20.000, Nasi Ayam Lombok Ijo Rp30.000, dan Ice Chocolate Rp15.000. Pilihan berasal dari pemilik; harga mengikuti gambar pertama.
- Foto yang diperiksa memuat antarmuka Google Maps; simpan sebagai referensi dan tinjau sumber/kelayakan sebelum memakai sebagai aset publik. Nama minuman tidak disimpulkan hanya dari tampilannya.

## 7. Keputusan teknis berikutnya

Baseline teknis Phase 3: Next.js App Router, TypeScript, Tailwind CSS, Motion, serta Three.js melalui React Three Fiber. Versi konkret dikunci saat scaffold. Hosting, domain, dan kebutuhan CMS tetap terbuka. Belum ada kebutuhan database transaksi atau autentikasi. Rincian ada di [tech-stack.md](tech-stack.md).

Pengelola konten belum diketahui. Usulan sementara: konten menu dan operasional dipisahkan dari komponen tampilan agar mudah diperbarui; halaman admin belum menjadi cakupan versi awal.

## 8. Syarat selesai

- R-01 sampai R-08 terpenuhi dengan konten terverifikasi.
- Struktur halaman dan desain detail telah ditinjau pemilik.
- Menu dan arah dapat diakses langsung pada mobile.
- Animasi normal, reduced motion, dan fallback 3D diperiksa.
- Pemeriksaan responsif, aksesibilitas dasar, performa, serta tautan selesai.
- Tidak ada placeholder publik; pengelola mengetahui cara memperbarui konten.

Lihat [visi](vision.md), [fitur](features.md), dan [halaman](pages.md).
