# Aset TREN Router dan TREN Mobile

## Berkas
- ../tren-router/tren-router.blend dan ../tren-mobile/tren-mobile.blend: mesh produk untuk pengeditan/integrasi.
- Versi *-studio.blend: scene dengan pencahayaan, kamera, teks dan kurva yang masih dapat diedit.
- GLB: produk saja, dengan material dan tekstur tertanam; orientasi Y-up dan satuan meter.
- hero.png / rear.png: render studio. evidence/contact_sheet.png: enam sudut dari impor GLB baru.
- modeling-contract.md: referensi dan asumsi.

## Menjalankan ulang
Jalankan dari folder proyek memakai PowerShell:

```powershell
& "$env:LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe" --background --factory-startup --python-exit-code 1 --python "$PWD/output/tren-products/build.py" -- router
& "$env:LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe" --background --factory-startup --python-exit-code 1 --python "$PWD/output/tren-products/build.py" -- mobile
& "$env:LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe" --background --factory-startup --python-exit-code 1 --python "$PWD/output/tren-products/validate.py" -- router
& "$env:LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe" --background --factory-startup --python-exit-code 1 --python "$PWD/output/tren-products/validate.py" -- mobile
node output/tren-products/preview-server.cjs
```

Preview: http://127.0.0.1:4177/. Pilih produk lalu geser untuk memutar, gunakan Depan/Belakang/Reset. Server hanya mendengarkan loopback. Hentikan dengan Ctrl+C bila dijalankan sendiri. Dependensi browser memakai instalasi lokal Three.js proyek.

## Batas akurasi
Dimensi router 90 x 75 x 205 mm dan mobile 82 x 17 x 152 mm adalah perkiraan dari foto. Penutup atas router dan sisi mobile disederhanakan karena referensi tidak lengkap. Warna mengikuti foto dengan perbedaan pencahayaan; material plastik dibuat prosedural, bukan hasil pemindaian. Layar mobile adalah rekonstruksi ilustratif. Model untuk visualisasi web, bukan cetak 3D/manufaktur. Tidak ada data kredensial perangkat dalam model. Integrasi ke halaman utama Next.js belum dilakukan.
