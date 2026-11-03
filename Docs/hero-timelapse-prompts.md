# Prompt Hero Timelapse Siang → Malam

Alur pembuatan video hero yang diputar mengikuti scroll (gaya halaman produk Apple). Adegan tetap sama dengan hero sekarang: meja kayu, latte dengan latte art rosetta, router TREN putih berantena dua, dan panel besi berlubang hijau dengan pepohonan di belakangnya. Bedanya, kali ini cahaya benar-benar berubah di dalam video, dari siang sampai malam.

Prompt untuk AI ditulis dalam bahasa Inggris karena hasilnya lebih stabil.

## Alur kerja

| Langkah | Alat | Hasil |
| --- | --- | --- |
| 1. Keyframe | Whisk / Gemini (edit gambar dengan referensi) | 4 gambar 16:9: Siang, Sore, Senja, Malam |
| 2. Animasi | Flow (Veo), mode *Frames to Video* | 3 klip 8 detik: Siang→Sore, Sore→Senja, Senja→Malam |
| 3. Pecah frame | ffmpeg (dikerjakan Claude) | ±150 frame WebP desktop + mobile |
| 4. Website | Canvas + GSAP ScrollTrigger (dikerjakan Claude) | Hero memutar frame sesuai scroll |

Kenapa harus 3 klip dan bukan 1: Veo maksimal 8 detik per klip. Lompatan langsung dari siang ke malam biasanya membuat model "memotong" atau mengubah bentuk benda. Dengan keyframe di tengah, perubahannya lebih kecil, dan karena frame akhir satu klip sama persis dengan frame awal klip berikutnya, sambungannya mulus.

Uap kopi dan sinyal router sengaja tidak dimasukkan ke video. Uap di video timelapse akan tampak bergetar saat di-scroll maju-mundur, jadi efek itu tetap dibuat dengan overlay CSS seperti sekarang.

---

## Langkah 1 — Keyframe

Unggah `public/images/hero/hero-siang.webp` sebagai gambar referensi untuk keempat keyframe. Untuk keyframe Malam, boleh juga tambahkan `hero-malam.webp` sebagai referensi gaya. Buat semuanya dalam rasio **16:9** di resolusi tertinggi yang tersedia.

Keyframe Siang dibuat paling dulu. Setelah hasilnya bagus, pakai **Siang yang baru** sebagai referensi untuk Sore, Senja, dan Malam supaya komposisinya terkunci.

### Blok konsistensi (tempel di akhir setiap prompt keyframe)

```text
CONSISTENCY LOCK: Keep the exact same camera position, lens, framing, and perspective as the reference image. Same eye-level three-quarter view across the wooden table. Every object stays in the identical position and size: the white ceramic cappuccino cup with rosetta latte art on its saucer at lower center-left, the small white TREN router with two vertical white antennas and a tiny green status LED to its right, the black slatted bench behind the table, the low white concrete ledge, and the tall green perforated metal screen panels with green-painted steel frames filling the background, with leafy trees and sky visible through the perforations. The latte art pattern, the "TREN" wordmark, the table wood grain, and the screen hole pattern must be identical. Only the light, shadows, and sky change. Photorealistic architectural lifestyle photography, 35mm lens, f/4, natural color, high dynamic range, ultra-detailed, 16:9. No people, no hands, no extra objects, no added text, no watermark, no steam.
```

### K1 — Siang (sekitar pukul 11.00)

```text
Midday version of this cafe table scene. Bright, clean, high white sunlight coming from above and slightly behind the screen. Crisp dappled leaf shadows and the fine dot-pattern shadow of the perforated green screen fall across the wooden tabletop and around the cup and router, with sharp edges and small bright sun spots. The cup and router cast short, compact shadows close to their bases. Through the perforations and above the ledge the sky is a clear saturated blue with a few soft white cumulus clouds; the tree leaves are fresh vivid green with sunlit highlights. Cool-neutral white balance, airy, fresh, energetic morning-to-noon mood.
```

### K2 — Sore / golden hour (sekitar pukul 17.00)

```text
Late afternoon golden hour version of this cafe table scene. The sun is low and to the right, raking almost horizontally through the green perforated screen. Long warm amber shadows stretch diagonally across the wooden tabletop: elongated shadows of the cup, saucer, and router antennas, and a stretched glowing dot-pattern of light projected by the perforated screen onto the table. The wood glows warm orange-honey, the white cup and router have warm rim light on their right edges. The sky seen through the perforations and above the ledge is peach, orange, and soft gold with backlit clouds; tree leaves are backlit with golden translucency. Warm white balance, nostalgic, calm, relaxed mood.
```

### K3 — Senja / blue hour (sekitar pukul 18.15)

```text
Dusk blue-hour version of this cafe table scene, just after sunset. No direct sunlight and no hard shadows anymore; soft even ambient light. The sky seen through the perforations and above the ledge shifts from deep violet-blue at the top to a thin fading band of orange and pink near the horizon. Trees become dark silhouettes. A warm cafe lamp just out of frame above the table is starting to glow, casting a gentle warm pool of light on the tabletop and a soft faint shadow under the cup and saucer, while the background stays cool blue. The router's small green LED is now noticeable. Mixed cool-blue and warm-amber color contrast, quiet, transitional mood.
```

### K4 — Malam (sekitar pukul 20.00)

```text
Night version of this cafe table scene. The sky seen through the perforations and above the ledge is a deep dark navy-black night sky with a few faint stars. Trees are dark silhouettes, with small warm string lights and distant warm windows glowing as soft bokeh dots behind the perforated screen. A warm overhead cafe lamp out of frame lights the table: a warm golden pool of light on the wooden tabletop, glossy highlights on the cup rim and latte surface, and soft, slightly diffused shadows of the cup, saucer, and router falling down and toward the camera. The router's green LED glows clearly with a tiny halo. The green screen panels are dim, deep forest green, lit only slightly by the lamp. Cozy, intimate, warm night atmosphere, low-key lighting.
```

### Cek sebelum lanjut ke Langkah 2

Letakkan keempat gambar berdampingan, lalu periksa:

- [ ] Posisi dan ukuran cangkir serta router sama persis. Coba tumpuk gambar dengan opacity 50%.
- [ ] Latte art dan tulisan "TREN" tidak berubah.
- [ ] Pola lubang panel dan rangka hijau sejajar.
- [ ] Area kiri atas (tempat judul) tidak terlalu terang dan ramai, supaya teks putih tetap terbaca.

Kalau ada yang bergeser, ulangi keyframe itu dan tambahkan kalimat ini di prompt: `Match the reference image pixel-for-pixel in composition; only relight it.`

---

## Langkah 2 — Animasi di Flow (Veo)

Buka Flow → **Frames to Video**. Pakai rasio 16:9, durasi 8 detik, dan model Veo dengan kualitas tertinggi yang tersedia. Matikan audio kalau ada pilihannya, karena audio tidak dipakai.

### Blok gerak (tempel di akhir setiap prompt klip)

```text
CAMERA: Locked-off static tripod shot. Absolutely no camera movement, no zoom, no pan, no dolly, no shake, no focus change. The cup, saucer, router, bench, ledge, and screen panels never move or change shape. The latte art and the TREN wordmark stay identical in every frame. Smooth continuous time-lapse with even pacing from the first frame to the last frame, no cuts, no flicker, no exposure pumping. No people, no hands, no steam, no new objects, no text.
```

### Klip A — Siang → Sore (first frame K1, last frame K2)

```text
Photorealistic time-lapse of a quiet cafe table from midday to golden hour. The sun slowly lowers and swings to the right: the crisp short dappled shadows on the wooden table gradually stretch, rotate, and lengthen into long diagonal amber shadows, and the dot-pattern light from the perforated green screen slides slowly across the tabletop and warms from white to gold. The shadows of the cup and router antennas grow longer in one steady direction. Through the perforations the blue sky warms to peach and gold while soft clouds drift slowly from left to right. Tree leaves sway very gently in a light breeze. Color temperature shifts smoothly from cool white to warm amber.
```

### Klip B — Sore → Senja (first frame K2, last frame K3)

```text
Photorealistic time-lapse of a quiet cafe table from golden hour into blue hour. The last warm sunlight slides off the tabletop and fades; the long amber shadows soften, blur, and dissolve as the sun sets. The sky seen through the perforated green screen deepens from gold and orange to violet and deep blue, leaving a thin glowing orange band at the horizon. Trees darken into silhouettes. Near the end, a warm cafe lamp above the table gently fades on, creating a soft warm pool of light on the wood, and the router's small green LED becomes visible. Clouds drift slowly; leaves barely move.
```

### Klip C — Senja → Malam (first frame K3, last frame K4)

```text
Photorealistic time-lapse of a quiet cafe table from blue hour into night. The sky seen through the perforated green screen darkens from deep blue to navy-black, and a few faint stars appear. One by one, small warm string lights and distant windows switch on behind the screen as soft bokeh dots. The warm lamp above the table grows to full brightness: the golden pool of light on the tabletop strengthens, highlights appear on the cup rim and latte surface, and soft shadows settle under the cup, saucer, and router. The router's green LED glows steadily with a small halo. The green screen panels dim to deep forest green. Calm, cozy, gradual change.
```

### Opsi hemat: satu klip saja (K1 → K4)

Pakai opsi ini kalau kuota Flow terbatas. Hasilnya biasanya kurang halus di tengah transisi.

```text
Photorealistic time-lapse of a quiet cafe table from bright midday to cozy night in one continuous shot. Crisp short dappled leaf shadows on the wooden table slowly stretch into long diagonal golden-hour shadows, then soften and disappear after sunset. The sky seen through the perforated green screen moves from clear blue with white clouds, to peach and gold, to violet blue hour with a fading orange horizon, to a dark navy night with faint stars. Trees turn into silhouettes, warm string lights appear behind the screen as bokeh, and a warm lamp above the table fades on, lighting the tabletop in a golden pool. The router's green LED glows at night.
```

### Tips generate

- Buat 2–4 versi per klip, lalu pilih yang **paling diam**: benda tidak bergeser dan kamera tidak bergoyang. Pergerakan yang terlalu sedikit lebih aman daripada terlalu banyak.
- Unduh versi **upscale 1080p** (atau 4K kalau tersedia), format MP4.
- Kalau benda masih bergeser atau berubah bentuk, tambahkan `Everything except light, sky, and leaves is completely frozen.` di awal prompt.

---

## Langkah 3 — Serahkan ke Claude

Simpan klip yang terpilih di folder `assets-src/hero/` (di luar `public/`, jadi tidak ikut terbit):

```text
assets-src/hero/
  k1-siang.png  k2-sore.png  k3-senja.png  k4-malam.png
  a-siang-sore.mp4  b-sore-senja.mp4  c-senja-malam.mp4
```

Setelah itu, Claude akan:

1. Menyambung ketiga klip dan membuang frame kembar di setiap sambungan.
2. Mengambil sekitar 150 frame dan menyimpannya sebagai WebP dalam dua ukuran: desktop (lebar 1920) dan mobile (potongan berfokus pada cangkir dan router, seperti `--ox: 58%` sekarang).
3. Mengganti foto dan overlay fase di [HeroStoryboard.tsx](../src/components/HeroStoryboard.tsx) dengan canvas yang memutar frame mengikuti scroll. Judul, pengantar, CTA, intro blur, uap, sinyal router, dan warna bingkai `--frame` tetap dipertahankan.
4. Memuat frame secara bertahap, dengan frame pertama sebagai poster supaya LCP tetap cepat. Untuk `prefers-reduced-motion`, yang tampil hanya keyframe Siang.
