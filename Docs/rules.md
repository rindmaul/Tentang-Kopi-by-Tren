# Phase 3: Aturan Pengembangan

Status: Pedoman proyek untuk implementasi; bukan klaim pemeriksaan telah dijalankan.

## 1. Prioritas keputusan

1. Arahan terbaru pemilik.
2. Fakta bisnis dan cakupan yang telah dikonfirmasi.
3. Desain Phase 2 terbaru.
4. Rincian implementasi Phase 3.

Jika desain berubah, perbarui dokumen terkait secara konsisten. Jangan menjadikan pilihan eksploratif sebagai aturan permanen. File ini mendokumentasikan aturan proyek, bukan mengganti kebijakan alat atau instruksi lingkungan.

## 2. Batas versi awal

Empat rute: /, /menu, /tentang, /kontak, ditambah halaman 404. Fokus profil, menu, dan kunjungan. Tidak menambah checkout, login, reservasi, CMS, atau API tanpa kebutuhan baru yang jelas.

Pertahankan navbar tengah desktop, logo Tentang Kopi × TREN kanan atas, hero dengan judul terpusat, serta 3D pada bagian TREN setelah hero. Foto latar final masih dipilih. Transisi lembut, tidak mengunci scroll.

## 3. Kode dan dependensi

- TypeScript strict, hindari any dan penonaktifan lint tanpa alasan spesifik.
- Satu komponen utama per file; nama komponen PascalCase, utilitas camelCase, ID konten stabil.
- Page/layout tetap Server Components; use client hanya pada bagian interaktif yang membutuhkan.
- Jangan mengakses window, navigator, atau WebGL saat render server.
- Gunakan props serializable melintasi batas server/client.
- Periksa package.json dan kompatibilitas sebelum memasang paket; jangan memakai force untuk konflik peer dependency.
- Satu lockfile, satu pengelola paket. Instalasi ulang lewat npm ci setelah lockfile ada.
- Jangan memindahkan konten statis ke client state atau menambahkan global state tanpa kebutuhan.
- Token warna, spacing, dan tipografi terpusat; hindari nilai berbeda untuk komponen yang sama.

## 4. Data dan konten

- Sumber menu hanya gambar pertama, dengan koreksi Fried Sausage Rp15.000.
- Tiga unggulan melalui ID: Palm Sugar Coffee Latte, Nasi Ayam Lombok Ijo, Ice Chocolate.
- Harga integer IDR; tidak menyimpan teks harga sebagai sumber perhitungan.
- Tidak mengarang fasilitas, nomor WhatsApp, pin Maps, bahan, rating, atau testimonial.
- Status mapsUrl null adalah keadaan valid selama pengembangan; sediakan alamat/salin manual, bukan href kosong.
- Jangan mengklaim menu unggulan sebagai bestseller.
- Ejaan ambigu pada transkripsi ditinjau saat editing; jangan menambah varian karena salah baca.

## 5. Aset dan desain

- Simpan sumber asli di Assets/references; hanya aset terpilih masuk public.
- Logo tidak digambar ulang atau diregangkan. Komposisi × tidak dipresentasikan sebagai logo resmi baru.
- Screenshot dengan UI pihak ketiga tetap referensi sampai sumber/kelayakan publikasi ditentukan.
- Foto produk harus cocok dengan item; slot kosong pada draft lebih baik daripada pemetaan yang salah.
- Hero foto utama dimuat segera; aset bawah halaman lazy-load dan dimensinya ditentukan.
- 3D terpisah dari hero dan bundle global, dengan poster yang utuh.
- Reduced motion dan fallback mengikuti 3d.md serta interactions.md.

## 6. Aksesibilitas dan privasi

- Satu H1 utama, heading berurutan, html lang=id, skip link, landmark semantik.
- Tautan untuk navigasi, button untuk aksi; tombol memiliki type yang tepat.
- Fokus terlihat, target sentuh minimal 44 × 44 px, kontras teks normal minimal 4,5:1.
- Mobile menu bekerja dengan keyboard dan memiliki fallback navigasi tanpa JavaScript.
- Tidak menyampaikan konten penting hanya melalui hover/animasi/canvas.
- Clipboard error tetap memungkinkan penyalinan alamat secara manual.
- Tidak menambah pelacak, embed peta, atau pengumpulan data diam-diam.
- Tidak ada rahasia di frontend atau repository; konfigurasi domain/environment diverifikasi sebelum rilis.

## 7. Validasi yang direncanakan

| Pemeriksaan | Cakupan |
| --- | --- |
| Lint + typecheck | Kode berubah dan seluruh kontrak data |
| Unit data | ID unik, harga/rentang, kategori, lookup unggulan, URL nullable |
| Uji konten awal | 58 item sesuai transkripsi, Fried Sausage satu kali Rp15.000, unggulan cocok |
| E2E utama | Empat rute, kategori menu, lokasi, penyalinan, navigasi keyboard/mobile |
| Fallback | Reduced motion, WebGL error/context lost, gambar gagal, JS nonaktif |
| Layout | Matriks responsive.md, logo kanan dan navbar benar-benar tengah |
| Produksi | Build, tidak ada error console/hydration, chunk 3D terpisah |
| Performa | Lighthouse mobile target ≥90; catat perangkat, kondisi, halaman, dan hasil |

Tidak menulis tes untuk setiap wrapper atau snapshot panjang yang hanya menyalin markup. Pilih tes perilaku yang melindungi alur pengguna. Perubahan copy sederhana cukup diperiksa visual/konten; perubahan data dan state diuji sesuai risikonya.

Urutan verifikasi implementasi: format:check → lint → typecheck → test → build → test:e2e terhadap build produksi → inspeksi visual/performa. Script tersebut baru dijalankan setelah scaffold dibuat. Jangan mengklaim lulus jika belum dijalankan.

## 8. Alur pengerjaan

1. Scaffold dan kunci versi sesuai tech-stack.md.
2. Bentuk data runtime dari content.md dan validasi.
3. Bangun layout, hero, dan empat halaman tanpa ketergantungan pada 3D.
4. Periksa desain desktop/mobile dan aset kandidat.
5. Tambahkan transisi lembut serta adegan 3D terpisah.
6. Jalankan pemeriksaan sesuai perubahan.
7. Siapkan preview untuk ditinjau; publikasi mengikuti permintaan pengguna dan hosting yang dipilih.

## 9. Syarat siap rilis

Konten bisnis benar, foto layak, tidak ada placeholder publik, navigasi/menu/lokasi berfungsi, reduced motion/fallback berfungsi, domain/metadata benar, dan hasil pemeriksaan dicatat. Tautan pin Maps yang masih kosong harus diselesaikan untuk memenuhi kebutuhan petunjuk arah awal; jangan menyebut semua kebutuhan lokasi selesai hanya karena alamat sudah tampil.

Hosting, domain, aset bersih, pin Maps, dan pengelola konten masih perlu dituntaskan pada tahap yang relevan. Penentuan ini tidak menghalangi scaffold atau prototipe lokal.

Lihat [tech-stack.md](tech-stack.md), [architecture.md](architecture.md), [components.md](components.md), dan [3d.md](3d.md).
