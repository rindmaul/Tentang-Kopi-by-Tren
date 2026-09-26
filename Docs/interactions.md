> Acuan terbaru: [Redesign v3 — PxPush](redesign-v3.md), termasuk logo kiri atas.

> Pembaruan 16 September 2026: implementasi dan keputusan visual terbaru berada di [Redesign v2](redesign-v2.md). Keputusan v1 yang bertentangan (foto ruangan dan adegan dua loop) sudah diganti.

# Phase 2: Interaksi dan Animasi

Status: Spesifikasi usulan v1; belum diimplementasikan atau diuji.

## 1. Prinsip

Interaksi membantu navigasi, memberi umpan balik, dan menghubungkan cerita TREN dengan kedai. Informasi utama hadir sebagai teks dan tautan biasa tanpa menunggu animasi atau 3D.

MOTION_INTENSITY 4 berlaku pada konsep terbaru yang elegan, santai, dan clean. Semua pilihan masih eksploratif. Halaman menu/lokasi memakai gerak ringan. Scroll tetap alami, tanpa intro wajib, audio otomatis, atau kursor pengganti.

## 2. Navigasi dan tindakan

| Komponen | Input | Respons |
| --- | --- | --- |
| Logo header | Klik/Enter | Kembali ke / |
| Tautan halaman | Klik/Enter | Membuka rute, menandai halaman aktif |
| Menu mobile | Klik/Enter/Space | Membuka panel di bawah header |
| Tutup menu | Tombol yang sama/Escape | Menutup panel, mengembalikan fokus ke tombol |
| Lihat Menu | Klik/Enter | Membuka /menu |
| Lihat Lokasi | Klik/Enter | Membuka /kontak |
| Kategori menu | Klik/Enter | Menuju heading kategori dalam halaman |
| Petunjuk Arah | Klik/Enter | Membuka pin peta terverifikasi |
| Salin Alamat | Klik/Enter | Menyalin alamat dan mengumumkan status |
| Instagram/TREN | Klik/Enter | Membuka tautan eksternal |

Menu mobile memakai disclosure nonmodal: aria-expanded dan aria-controls pada tombol, tidak mengunci scroll atau menjebak fokus. Tautan panel tersembunyi tidak dapat difokuskan. Setelah memilih tautan, panel menutup. Tautan eksternal dibuka pada tab yang sama secara default sehingga pengunjung dapat memakai tombol kembali.

Kategori menggunakan anchor, bukan tab yang menyembunyikan menu. Semua kategori tetap dalam dokumen. Heading tujuan tidak tertutup header sticky; navigasi keyboard mendapat fokus tujuan yang tepat.

Pin Maps belum tersedia: alamat dan Salin Alamat tetap berfungsi; jangan membuat koordinat tebakan atau tautan kosong. Hero memakai Lihat Lokasi. Petunjuk Arah diaktifkan setelah tautan benar tersedia.

## 3. Gerak

| Elemen | Gerak | Durasi usulan | Tujuan |
| --- | --- | --- | --- |
| Tombol/tautan | Warna dan border | 150–200 ms | Umpan balik |
| Menu mobile | Opacity/pergeseran kecil | 180–220 ms | Memperjelas panel terbuka |
| Heading hero | Reveal ringan tanpa menahan isi | 400–500 ms | Hierarki |
| Foto kedai | Opacity/translateY maksimal 16 px, sekali | 450–600 ms | Memperkenalkan bagian |
| Penghubung cerita | Warna/cahaya berubah | Mengikuti scroll bagian | Menghubungkan dua suasana |
| Poster ke 3D | Crossfade saat siap | 200–300 ms | Pergantian halus |

Kurva usulan ease-out. Teks tidak boleh tersembunyi permanen jika JavaScript gagal. Tidak perlu animasi semua baris menu atau looping dekoratif.

## 4. Adegan 3D

### Konsep

Satu objek abstrak berupa dua loop saling terhubung, dengan material silver dan sorotan hangat. Ini representasi koneksi, bukan perubahan logo atau model perangkat TREN. Bentuk final masih dapat ditinjau pada prototipe.

Adegan ditempatkan sebagai aksen tenang pada bagian TREN setelah hero. Hero berfokus pada nama brand terpusat dan kandidat latar foto kedai. Bentuk/penempatan 3D masih dapat berubah; canvas tidak bertahan sepanjang halaman.

### Peralihan suasana

- Dasar charcoal senada dengan sorotan hangat sejak bagian TREN; hindari pergantian hitam pekat ke bidang terang secara mendadak.
- Foto kedai muncul perlahan melalui perubahan opacity dan pergeseran warna latar yang kecil sepanjang bagian penghubung.
- Tipografi, teks, aksen tombol, dan navigasi konsisten; yang berubah adalah suasana.
- Foto latar hero statis secara default agar santai; tanpa zoom atau parallax terus-menerus.
- Header berubah dari lapisan gelap lembut di atas foto menjadi solid senada setelah hero, sekitar 200–300 ms. Kontras dan fokus tetap jelas.
- Reduced motion memakai warna dan foto statis senada tanpa crossfade.

### Input

- Pointer desktop memberi rotasi ringan maksimal sekitar 8 derajat dan kembali ke awal saat pointer keluar.
- Sentuh tidak memakai drag yang merebut scroll. Eksplorasi melalui tombol Putar Kiri, Putar Kanan, Reset.
- Tombol eksplorasi juga dapat dipakai keyboard, dengan langkah rotasi sekitar 15 derajat.
- Kontrol memiliki nama aksesibel; canvas dekoratif tidak menjadi satu-satunya sumber informasi.
- Tidak ada rotasi otomatis tanpa henti; posisi diam sudah cukup menjelaskan visual.

### Keadaan

| Keadaan | Tampilan | Kontrol |
| --- | --- | --- |
| Sebelum muat | Poster dengan rasio tetap | Kontrol belum muncul |
| Siap | Canvas menggantikan poster | Kontrol eksplorasi tersedia |
| Gagal aset/WebGL tidak tersedia | Poster tetap | Kontrol 3D tidak ditampilkan |
| Context WebGL hilang | Kembali ke poster | Tanpa retry terus-menerus |
| Reduced motion | Poster statis | Tanpa kontrol gerak |
| Hemat data bila terdeteksi | Poster, opsi Aktifkan Visual 3D | Muat setelah tindakan pengguna |
| Di luar viewport/tab tersembunyi | Tampilan tetap | Render dijeda |

Poster merupakan aset dari adegan yang sama, belum dibuat pada fase dokumen ini. Jika poster ikut gagal, latar bersih tetap mempertahankan layout. Jika kontrol sedang fokus ketika 3D gagal, jangan membuang fokus tanpa tujuan; kembalikan ke container visual yang berlabel atau kontrol aktivasi yang relevan.

## 5. Aksesibilitas

- prefers-reduced-motion menonaktifkan parallax, smooth scroll, transform reveal, dan gerak 3D.
- Transisi warna diganti warna statis per bagian; urutan cerita tetap utuh.
- Informasi tidak hanya muncul saat hover. Target sentuh minimal 44 × 44 px.
- Status penyalinan memakai aria-live polite, tanpa memindahkan fokus.
- Jangan mengumumkan setiap perubahan rotasi ke screen reader.
- Escape menutup panel, tidak menggulir halaman ke atas.
- Fokus tetap terlihat pada latar gelap dan tombol aksen.

## 6. Kinerja

- Konten utama hadir sebelum modul 3D; modul hanya dimuat di beranda.
- Anggaran awal model/tekstur terkompresi sekitar 1,5 MB maksimal, poster sekitar 200 KB maksimal. Target ini perlu diukur, bukan hasil uji.
- Geometri sederhana; hindari bayangan real-time berat dan efek tambahan tanpa manfaat.
- Batasi resolusi render, usulan pixel ratio maksimal 1,5 mobile dan 2 desktop; sesuaikan hasil profil.
- Render saat input berubah dan jeda saat tenang jika memungkinkan.
- Jika berat, sederhanakan adegan atau gunakan poster pada perangkat yang tidak memadai.
- Phase 3 memilih Motion untuk animasi dan Three.js melalui React Three Fiber untuk adegan. Resource GPU, listener, dan observer harus dibersihkan saat komponen dilepas. Detail teknis mengikuti [3d.md](3d.md).

## 7. Skenario penerimaan

1. Menu/lokasi bisa dibuka tanpa menunggu 3D.
2. Semua navigasi dan kontrol bekerja dengan keyboard.
3. Menu mobile menutup melalui Escape dan fokus kembali.
4. Reduced motion menghasilkan pengalaman statis yang lengkap.
5. Gagal JavaScript, WebGL, atau gambar tidak menghilangkan informasi utama.
6. Scroll vertikal sentuh tidak terganggu adegan 3D.
7. Pin belum tersedia: alamat terbaca dan dapat disalin; tidak ada tautan peta palsu.
8. Rendering berhenti saat canvas tidak terlihat atau tab tersembunyi.

Lihat [design.md](design.md), [content.md](content.md), dan [responsive.md](responsive.md).

