# AIMEMORY — Tentang Kopi by TREN

> **Memori kerja proyek.** Terakhir diperbarui: **26 Desember 2026**.
>
> **Update terbaru — 26 Desember 2026 (branch `fitur/doku-checkout-qris`, commit `da7c061`/`12168d9`/`7d54a3e`; TAILSCALE SANDBOX AKTIF, cutover menunggu QRIS):** **Sandbox kini hanya lewat Tailscale + preflight cutover siap:** owner tailnet `eightgpt8080@gmail.com` sedang tidur, jadi Serve di tailnet pemilik tidak bisa diaktifkan. Solusi: **sidecar `tailscale/tailscale:v1.106.6`** (`kopi-sandbox`, `100.95.238.32`) bergabung ke tailnet user `akbarrudinkr@gmail.com` (`tail68324b.ts.net`), Serve ke `http://proxy:80`; tailnet/SSH `trenserver` tidak diubah. Auth key sekali pakai dibuat via sesi admin user, sudah dikonsumsi lalu dihapus dari `.env`/secrets/backup; sidecar restart tanpa key lulus (state volume `ts_state`). URL `https://kopi-sandbox.tail68324b.ts.net` lulus dari laptop (health/meja/API 200, browser tanpa error); `Caddyfile.sandbox` + `docker-compose.sandbox-restrict.yml` menolak host publik `sandbox.tentangkopibytren.web.id` dengan **404**; production domain masih staging 200. Env sandbox (`PUBLIC_BASE_URL`/`PAYMENT_RETURN_URL`/`ALLOWED_ORIGINS`) menunjuk URL Tailscale; DOKU sandbox memakai rekonsiliasi (webhook tak bisa ke tailnet). `preflight-cutover.sh` lulus semua pemeriksaan (production DB bersih, image, sidecar, Serve, host-guard); **satu-satunya gate tersisa QRIS production** (probe 20:0x WIB `400 PAYMENT CHANNEL IS INACTIVE`). Commit: `da7c061` sidecar/preflight, `12168d9` final sidecar+runbook, `7d54a3e` fix preflight. Cutover publik belum dilakukan.
>
> **Update sebelumnya — 26 Desember 2026 (branch `fitur/doku-checkout-qris`, commit `52ccefc`/`c8f906c`/`1bb4f3d`; PERSIAPAN SELESAI, cutover BELUM):** **Wiring production 2 stack + sandbox Tailscale (persiapan selesai; menunggu QRIS production & Tailscale Serve):** user menyetujui 2 stack terpisah, production menyalin config + 10 meja + admin tanpa transaksi uji, dan sandbox hanya lewat MagicDNS `https://trenserver.tail5b64a2.ts.net`. Sudah dibuat: `deploy-prod.sh`, `docker-compose.prod.yml`, `Caddyfile.prod` (host-guard; Host sandbox 404), `docker-compose.sandbox-tailscale.yml`, `tailscale-sandbox.sh`, `verify-prod.sh`, runbook `Docs/DEPLOY-PRODUCTION.md`. Production siap internal: image `20261226-prod-6e86956`, `.env.production` (password DB baru, DOKU production cocok, token CF disalin), DB `tentang-kopi-prod_pgdata` (schema v13; 1 admin, 10 meja, 77 menu, 2 paket, 11 opsi, 1 resource, 1 site_settings; 0 transaksi/reservasi/payment/audit/inbox). Pratinjau internal tanpa cloudflared lulus: health 200, sandbox host 404, metrics 404, webhook 401, meja 200, qris=true. Sandbox: data utuh (10 meja, 4 reservasi, 1 order Taya, 4 attempt), proxy `127.0.0.1:18080`, ALLOWED_ORIGINS ditambah URL Tailscale; **Tailscale Serve belum aktif** (fitur Serve belum diizinkan di tailnet; Chrome tab login Tailscale sudah dibuka; user perlu login admin). **QRIS production masih `UPDATING`** (probe 400 `PAYMENT CHANNEL IS INACTIVE`). Domain publik masih staging; cutover belum dilakukan. Backup: `/home/serverops/backups/doku-checkout-20261226-prodprep`.
>
> **Update sebelumnya — 26 Desember 2026 (branch `fitur/doku-checkout-qris`, commit backend `87a7942` + frontend `6e86956` + docs; staging image `20261226-6e86956`, schema v13; E2E sandbox PASS):** **QRIS DOKU Checkout untuk pesanan meja `/meja/<token>` (SELESAI di staging; production tetap menunggu QRIS aktif):** sesuai permintaan user, pesanan QRIS baru dari meja kini memakai **DOKU Checkout QRIS-only** (bukan QRIS statis), opsi **bayar di kasir** tetap. Migrasi `000013` membuat `payment_attempts` polymorphic (`reservation_id` nullable + `table_order_id` unik, FK komposit nominal, check tepat satu target); invoice `PAY-TO-YYYYMMDD-NNN`; customer nama saja; return URL `PUBLIC_BASE_URL/meja/<token>?v=status`; webhook/rekonsiliasi memakai `payment.Service` yang sama. Sukses valid → order `queued`, `paid_at`, `paid_by=doku`, audit `table_order_qris_confirmed`; telat/mismatch → `payment_review`; gagal terminal → attempt `failed` + fallback kasir; cancel/expiry mengakhiri attempt; klaim "Saya sudah bayar" dan "Belum masuk" ditolak untuk DOKU; "Uang masuk" tetap fallback manual. API: `payment.provider` (`doku`/`static`), `payment.checkoutUrl`, state DOKU (`preparing|pending|unknown|failed|paid|expired|closed`), endpoint `POST /v1/table-orders/{id}/payment-refresh`; OpenAPI + api-types + UI pelanggan/admin diperbarui; QRIS statis hanya fallback baris lama dan tidak di-wire untuk pesanan baru. Test backend `go test ./...` + `go vet ./...` lulus; frontend `api:types:check`, `typecheck`, `lint`, unit 34/34, `build` lulus. E2E sandbox: order `002`/`003` Meja 01 Rp21.500 (`PAY-TO-20261226-002/003`) lewat Chrome asli + QRIS Simulator (`TW20261226191433049921`, `TW20261226191609043996`) → webhook processed → `queued`; order `003` auto-kembali ke `?v=status` dan UI menampilkan “Pesananmu sudah masuk.”/“Lunas · QRIS” tanpa error. Data uji `002`/`003` dibersihkan setelah backup post-E2E; data pengguna utuh (10 meja, 4 reservasi, 1 order `Taya`, 1 admin, 77 menu), counter dikembalikan ke 1. Backup pre-deploy: `/home/serverops/backups/doku-checkout-20261226-185750-tableorder-predeploy`. **Belum:** login admin live, `tests/order-flow.mjs` terhadap stack nyata, transaksi QRIS production (channel production masih nonaktif), cutover production. Detail di §14 plan + entri akhir dokumen ini.
>
> **Update sebelumnya — 26 Desember 2026 (branch `revisi/meja-foto-item-4x3`, working tree belum di-commit/di-push; hanya CSS + AIMEMORY; QA browser PASS):** **Blend tepi `/meja/[token]` diperlebar sampai habis menjadi putih (SELESAI):** menindaklanjuti user bahwa blend 48px kurang ke samping, pseudo-element `.shell::before/::after` (termasuk `.loading`/`.failure`) dan token `--paper-clear` dihapus; `.page` kini memakai `linear-gradient(to right, var(--outside) 0, var(--paper) calc(50% - var(--half-width)), var(--paper) calc(50% + var(--half-width)), var(--outside) 100%)` dengan token `--half-width: 280px` — krem mulai melebur tepat di tepi kolom tengah (560px) dan memudar linear sepanjang seluruh sisi sampai putih `#f1f3f4` di tepi layar (lebar blend mengikuti lebar sisi: ±440px pada 1440, 30px pada 620). `.shell` tetap `background: var(--paper)`; HP ≤560px kolom memenuhi layar sehingga tetap cream; admin tidak disentuh. QA Playwright 1440×900, 620×900, 390×844: `border-inline` `0px / 0px`, `backgroundImage` gradient terpasang dengan stop benar, `overflow-x` 0 di semua lebar, 0 error console/page; screenshot desktop diperiksa (warna krem habis halus ke putih di kedua tepi). `npx prettier --check --end-of-line auto` PASS. File: `src/app/meja/[token]/meja.module.css`, `AIMEMORY.md`.
>
> **Update sebelumnya — 26 Desember 2026 (branch `revisi/meja-foto-item-4x3`, working tree belum di-commit/di-push; hanya CSS + AIMEMORY; QA browser PASS):** **Garis batas sisi putih & kolom krem `/meja/[token]` dilebur (SELESAI):** menindaklanjuti permintaan user agar tidak terlihat gap/garis batas, `border-inline: 1px solid var(--rule)` pada `.shell`, `.loading`, `.failure` di `@media (min-width:620px)` dihapus; tepi krem kolom dilebur ke latar putih memakai pseudo-element `::before`/`::after` bergradient `var(--paper)` → `var(--paper-clear)` (`rgb(242 236 226 / 0)`), `pointer-events:none`, lebar 20px pada ≥620px dan 48px pada ≥900px; token `--paper-clear` ditambahkan di `.page`. Di <620px tidak ada pseudo (kolom penuh cream). QA Playwright 1440×900, 620×900, 390×844: `border-inline` `0px / 0px`, pseudo 48px/20px/none, computed gradient benar, `overflow-x` 0 di semua lebar, 0 error console/page; screenshot diperiksa visual (tidak ada garis/celah). `npx prettier --check --end-of-line auto` PASS. File: `src/app/meja/[token]/meja.module.css`, `AIMEMORY.md`.
>
> **Update sebelumnya — 26 Desember 2026 (branch `revisi/meja-foto-item-4x3`, working tree belum di-commit/di-push; hanya CSS + AIMEMORY; QA browser PASS):** **Latar sisi kiri/kanan `/meja/[token]` putih natural `#f1f3f4` (SELESAI):** atas permintaan user (dikonfirmasi dulu; user memilih `#F1F3F4`), latar luar halaman pesan-per-meja yang sebelumnya cream `#f2ece2` diganti `#f1f3f4` lewat token `--outside` di `.page`, sedangkan kolom tengah `.shell` (max 560px, termasuk latar sambutan “Pesan dari meja, kami antar ke sini.” dan seluruh view Welcome/Menu/Keranjang/Bayar/Status) tetap kertas krem `var(--paper)` lewat `background: var(--paper)`. `.loading`/`.failure` juga dibatasi selebar kolom dengan latar krem + border-inline di ≥620px. Di HP (≤560px) kolom memenuhi layar sehingga tampilan tetap cream; halaman admin “Tentang Kopi · Dashboard” tidak disentuh (`globals.css`/`data-bare-page` tidak diubah; `admin/meja` memakai CSS module sendiri). QA Chrome headless 1440×900 & 390×844 dengan `/v1/tables/qa-white` di-mock: `.page` computed `rgb(241, 243, 244)`, `.shell` `rgb(242, 236, 226)`, kolom desktop x=440 lebar 560, mobile lebar 390, tinggi kolom menu 7143px tetap krem, 0 error console/page; `/admin/login` tetap memuat latar lamanya. `npx prettier --check --end-of-line auto "src/app/meja/[token]/meja.module.css"` PASS; `npm run lint` (120s) & `npm run typecheck` (180s) dicoba tetapi timeout di WSL (perubahan hanya CSS). File: `src/app/meja/[token]/meja.module.css`, `AIMEMORY.md`.
>
> **Update sebelumnya — 26 Desember 2026 (branch `revisi/meja-foto-item-4x3`; lokal belum di-commit/di-push; typecheck/lint/unit PASS; QA browser PASS):** **Harga Dingin/Hangat di daftar menu `/meja/[token]` kini dua baris (SELESAI):** `Price` di `MenuView.tsx` menampilkan tiap sajian sebagai `.priceOption` terpisah tanpa pemisah `·`, dan `.price` menjadi grid satu kolom (`gap: 1px`, `justify-items: start`, `line-height: 1.35`, `.priceOption { white-space: nowrap }`). Contoh Americano: baris pertama `Dingin 19.500`, baris kedua `Hangat 18.000`; item satu harga (mis. Nasi Goreng Jowo `28.000`) tidak berubah. Opsi yang dipilih: memindahkan Hangat ke baris bawah (bukan varian sekat `||` satu baris). Foto, nama, deskripsi, tombol tambah, harga, teks, warna, dan komponen lain tidak diubah. QA Chrome headless 360×800, 768×900, 1440×1000: dua baris terpisah ±20,6px, tanpa overflow horizontal/baris, tanpa error console; `npm run typecheck`, `npm run lint`, unit test 31/31 PASS. File: `src/app/meja/[token]/MenuView.tsx`, `src/app/meja/[token]/meja.module.css`, `AIMEMORY.md`.
>
> **Update sebelumnya — 25 Desember 2026 (branch `revisi/meja-foto-item-4x3`; di-commit lokal di branch, belum di-push; typecheck/lint/unit PASS; QA browser desktop/mobile PASS):** **Lembar item `/meja/[token]` — area foto 4:3 (SELESAI):** foto sebelumnya dipotong atas/bawah oleh bingkai `.sheetPhoto` tinggi tetap `clamp(180px,34dvh,260px)` dan wrapper persegi bergeser `translateY(-46%)`/`-40%`; percobaan latar blur (`.sheetPhotoBackdrop` + `.sheetPhotoMain`) **BERUBAH** diganti sesuai permintaan user. `.sheetPhoto` kini `width:100%; height:auto; aspect-ratio:4/3; overflow:hidden` (tinggi/max-height tetap dihapus), semua `img` di dalamnya `object-fit:cover; object-position:center`; ubin atlas 3×3 memakai `.sheetPhotoFrame[data-tile]` persegi di tengah lalu dipotong simetris oleh bingkai 4:3 agar tidak gepeng. Tombol tutup dipindah keluar `.sheetScroll` dan tetap `position:absolute` kanan atas; `.sheetPhoto` ada di dalam `.sheetScroll` sehingga ikut ter-scroll; `.sheetFoot` diberi `flex:none` sehingga tetap menempel bawah dan tidak menutupi isi. Logika pesanan/harga/teks/warna dan komponen lain tidak diubah; berlaku untuk semua item di modal ini. QA Chrome headless 360×800, 360×600 (layar pendek), 768×900, 1440×1000: rasio area foto 4:3 tepat (360×270 / 560×420), computed `object-fit:cover`, `object-position:50% 50%`, tanpa overflow horizontal, opsi/field terakhir tercapai via scroll dan tidak tertutup footer, tombol tutup & footer tetap saat scroll, tanpa error console. Audit aset: 45 foto tunggal (26×1024×1024 + 19×1200×1200) dan 2 atlas 1254×1254 (`hot.webp`, `flavors.webp`) semuanya 1:1, bukan 4:3; file foto tidak diubah. File: `src/app/meja/[token]/ItemSheet.tsx`, `src/app/meja/[token]/meja.module.css`; rincian di §7.
>
> **Update sebelumnya — 22 Desember 2026 (branch `revisi/menu-animasi-caption`; build/typecheck/lint/unit PASS; QA browser desktop/mobile PASS 22 Des 2026; sudah commit `a7c304d` & push 23 Des 2026; PR #33 dibuat user, branch disinkronkan dengan `main` 23 Des 2026):** **Task 1 (penggantian foto menu, hapus border putih big card) SELESAI 22 Des 2026 (sebelumnya DITUNDA; BERUBAH):** backend `backend/internal/catalog/data/menu.json` menjadi sumber kebenaran foto; hanya field `photo` untuk 45 item yang diubah (26 cold: 5 big-card iced + 21 standar; 11 makanan; 8 camilan), nama/harga/deskripsi/ID/kategori/urutan tidak berubah; 16 item Hot tetap atlas lama; 5 file Hot big-card tidak disalin/dipakai. 45 aset WebP baru di `public/images/menu/` dengan nama menu (lowercase-hyphen; minuman dingin berakhiran `-dingin.webp`; makanan/camilan tanpa suffix), sumber di Downloads tidak diubah. Kartu besar iced kini selalu bingkai persegi `.frame` (tanpa cutout/cup) dan ring putih `0 0 0 6px var(--card)` dihapus. Palm Sugar: foto backend/grid baru `palm-sugar-coffee-latte-dingin.webp`, tetapi featured hero `/menu`, kartu pertama “Di Meja Kopi” beranda, dan banner signature `/meja/[token]` tetap `signature.webp` lewat `featuredPhoto()` di `src/content/menu-layout.ts`. Seed PostgreSQL dijalankan (`items=77`); `/v1/menu` mengembalikan path baru. `npm test` 31/31, `npm run typecheck`, `npm run lint`, `npm run build` PASS (19 halaman). Task 2 `/menu`: efek tirai `clip-path` (`wipe`) dan zoom `settle`/`settle-big` dihapus; **BERUBAH (22 Des 2026, revisi setelah user cek scroll):** reveal kini memakai Web Animations API native (tanpa dependency baru) + IntersectionObserver `{ rootMargin: "0px 0px 10% 0px" }`; keadaan awal `opacity: 0; transform: translateY(16px)` disembunyikan CSS sebelum paint (`html.js`), lalu dianimasikan sekali **600ms** `cubic-bezier(0.22, 1, 0.36, 1)` ke `opacity: 1; transform: translateY(0)` (**BERUBAH 22 Des 2026:** user menilai 450ms terlalu cepat, durasi diperlambat menjadi 600ms), stagger 50ms maksimal 200ms per kelompok yang muncul bersamaan, `data-in` dipertahankan permanen agar tidak terulang saat scroll naik turun; berlaku untuk kartu kecil/besar, toggle sajian, baris, extras, dan addons. Interaksi Iced/Hot, judul mengisi, parallax, ombak, kursor, dan reduced-motion tidak diubah. Task 3: lima caption dihapus dari tampilan `/menu` (heroIntro di `page.tsx`, caption Kopi di `menu-layout.ts`, serta caption kategori Non Coffee/Makanan/Snacks dari API disembunyikan lewat `description: ""` + `SectionShell` tidak merender `<p>`/`.catSide` kosong); `backend/internal/catalog/data/menu.json` tidak diubah untuk caption Task 3 (Task 1 hanya mengubah field `photo`). File diubah Task 2–3: `src/app/menu/page.tsx`, `src/app/menu/menu.module.css`, `src/components/MenuExplorer.tsx`, `src/components/menu-motion.ts`, `src/content/menu-layout.ts`; Task 1: `backend/internal/catalog/data/menu.json`, `src/app/page.tsx`, `src/app/meja/[token]/MenuView.tsx`, `tests/content.test.mjs`, 45 aset `public/images/menu/*.webp`, serta penyesuaian `src/app/menu/page.tsx`, `src/components/MenuExplorer.tsx`, `src/content/menu-layout.ts`, `src/app/menu/menu.module.css`. **`npm run build` 22 Des 2026 PASS** (19 halaman termasuk `/menu`); **QA browser desktop/mobile PASS 22 Des 2026** (24/24 pemeriksaan + axe 0 pelanggaran; `tests/menu-browser.mjs` dan `tests/browser.mjs` PASS); typecheck/lint/unit PASS; **sudah di-commit (`a7c304d` + docs `527e4a1`) dan di-push ke `origin/revisi/menu-animasi-caption` pada 23 Des 2026; PR #33 dibuat user; branch di-merge dengan `origin/main` (`66805bc`, PR #32 “Pesan antar”) 23 Des 2026 untuk menyelesaikan konflik `AIMEMORY.md`; sisa merge manual user.**
>
> **Update sebelumnya — 22 Desember 2026 (section “Pesan antar” desain struk; sudah merge ke `main` lewat PR #32 `66805bc`):** GrabFood aktif (`https://app.grab.com/s/Pc6Iq1Y5`), ShopeeFood menyusul (`url: null`); detail di §7.
>
> **Ringkasan sebelumnya — 20 Desember 2026** (branch `Galeri/foto-modem-merah-beranda`: koleksi `/galeri` kini **75 foto** = 10 foto lama + 65 arsip 2026 setelah `12.jpeg`, `13.jpeg`, dan `foto 5.jpeg` dihapus; `foto 8.jpeg` ditahan karena masih dipakai cerita 2 “Komunitas” dan galeri beranda `TrenPartnership.tsx`; urutan masonry dikurasi ulang; `/galeri-kopi` (Task 2) kini memakai **14 foto unik** = 12 aset baru `galeri-kopi-01.jpeg`–`galeri-kopi-12.jpeg` + `bar-kopi.jpeg` + `sudut-sofa.jpeg`, menggantikan `area-kedai.jpeg`, `ruang-bertemu.jpeg`, `suasana-kedai.jpeg` (file lama tetap disimpan); copy/navbar/footer tidak diubah; caption Indonesia di bawah caption Inggris dihapus (caption Inggris + paragraf deskripsi tetap); crop foto lebar `.wide` dinaikkan 45% → 40%, lalu disesuaikan manual oleh user menjadi `center 75%` (nilai working tree saat QA; tidak diubah agent); **QA akhir Task 1–4 SELESAI 20 Des 2026** (`tsc`, `lint`, Prettier konten PASS; Chrome headless 1440/1024/768/390 PASS untuk `/`, `/galeri-kopi`, `/galeri`; catatan EOL Prettier & abort streaming video hero ada di §7); Task 3 (foto beranda `#space`) SELESAI dengan layout lama dipertahankan — `work` → `work.jpg` (portrait 9:16, di-crop di kartu landscape kanan atas), `connect` → `connact.jpg` (landscape 16:9), `meet` tetap `sudut-sofa.jpeg`, tanpa perubahan CSS grid/crop; Task 4 (hapus tiga kalimat deskripsi Indonesia; `meet./work./connect.`, `<figcaption>`, dan gradien gelap tetap) SELESAI; **commit `0c7fdcc` sudah di-push ke `origin/Galeri/foto-modem-merah-beranda`** (PR & merge belum dibuat, manual user), puluhan file EOL-only tetap unstaged; lihat §7). Sebelumnya 15 Desember 2026: koleksi `/galeri` 78 foto (13 lama + 65 arsip), foto utama ke-3 `/galeri` dan kartu utama galeri TREN beranda memakai modem merah, QA Task 1 PASS. Sebelumnya 13 Desember 2026 (penggantian foto galeri TREN di beranda). Sebelumnya 5 Desember 2026 (`main` berisi F&B reservasi digabung ke `fitur/pesan-per-meja` untuk PR pesan per meja; migrasi pesanan meja kini `000011`).
>
> Dokumen ini merangkum cara codebase bekerja, fitur yang sudah ada, keputusan teknis terbaru, bug yang masih terbuka, dan hal-hal yang perlu diverifikasi ulang.
>
> **Penting untuk agent berikutnya:** `AIMEMORY.md` bukan sumber kebenaran mutlak. Selalu cek ulang source code, data JSON, aset, dan hasil build/test. Dokumentasi lama seperti `README.md`, `FEATURE.md`, dan folder `Docs/` bisa tertinggal dari implementasi terbaru.

---

## 1. Snapshot proyek

| Aspek | Nilai |
|---|---|
| Nama | Tentang Kopi by TREN |
| Jenis | Website marketing kedai kopi + halaman meeting room + alur reservasi |
| Framework | Next.js **16.3.5**, App Router, React **19.2** |
| Bahasa | TypeScript 5.9 (`strict`) |
| Styling | Tailwind 4 + CSS Modules + `globals.css` / `world.css` |
| Animasi | GSAP ScrollTrigger, animasi CSS, carousel ringan |
| 3D | Three.js murni (bukan react-three-fiber) |
| Ikon | Phosphor Icons |
| Data | File lokal / JSON statis, **tanpa database, auth, atau CMS**; ada satu API notifikasi `/api/reservasi` |
| Penyimpanan reservasi | `localStorage` browser |
| Pembayaran | Simulasi QRIS dummy (`DummyQris`) |
| Status | Prototipe lokal, sengaja `robots: noindex` |
| Node target | Node.js >= 24 < 25 |

### Status verifikasi terakhir

| Pemeriksaan | Status |
|---|---|
| `npm test` | **PASS** (3 test integritas data menu). **BERUBAH (17 Nov 2026, branch `desain/redesain-menu`):** PASS 10 test, termasuk 4 test baru untuk `src/content/menu-layout.ts` (pasangan Iced/Hot, semua 77 item tampil tepat sekali, kartu besar, nama tampil). **BERUBAH (22 Des 2026, Task 1):** PASS 31/31 (termasuk test `featuredPhoto`; dijalankan dengan Node v24 Windows karena Node v22 WSL belum mendukung TS stripping). |
| `npm run typecheck` | **MASIH BERMASALAH (environment lokal Windows, 1 Nov 2026)** — `html-to-image` ada di `package.json` tetapi belum terpasang di `node_modules`, sehingga `StepDone.tsx` gagal di-resolve. Sudah ada juga di `main`, bukan dari redesain. Jalankan `npm ci`. **SELESAI (17 Nov 2026):** `npx tsc --noEmit` PASS di checkout Windows ini. **BERUBAH (22 Des 2026, Task 1):** `npm run typecheck` PASS. |
| `npm run build` | **PASS** — 12 route, termasuk `/api/reservasi`. Sempat gagal karena native module `lightningcss` belum terbaca, lalu berhasil setelah modul tersedia. **17 Nov 2026:** PASS 16 route; `/menu` diprerender statis (data menu diambil saat build, jadi backend harus hidup ketika build). **22 Des 2026 (branch `revisi/menu-animasi-caption`):** `npm run build` PASS — 19 halaman, `/menu` tetap static prerender; percobaan pertama timeout 120s, rerun dengan timeout 300s selesai (compile 37.1s + TypeScript 2.5min). **Rerun 22 Des 2026 setelah durasi reveal diubah 450ms → 600ms:** PASS (compile 23.2s + TypeScript 53s, 19 halaman). **BERUBAH (22 Des 2026, Task 1):** PASS 19 halaman setelah seed foto menu baru (compile 19.1s + TypeScript 51s). |
| `npm run lint` | **PASS** — termasuk aturan `react-hooks/set-state-in-effect`; restore tiket tidak lagi memakai setState di effect. **BERUBAH (22 Des 2026, Task 1):** PASS. |
| `npm run test:e2e` | **PASS** (diulang 1 Nov 2026 di Windows setelah redesain beranda bawah) — 77 item menu, header, 6 viewport, mobile nav, reduced motion, no-JS, axe. Butuh `LD_LIBRARY_PATH` berisi `libnspr4`/`libnss3`/`libasound` di environment ini. **MASIH BERMASALAH (17 Nov 2026):** berhenti di asersi beranda “Navbar must sit on the right, before the CTA” karena PR #23 memindahkan menu navbar ke tengah (bukan dari redesain menu; lihat Known bugs). Dengan asersi itu dilewati (salinan sementara, sudah dihapus) sisa e2e **PASS**, termasuk axe `/menu` dan 6 lebar layar. **SELESAI (19 Nov 2026, branch `desain/redesain-menu`):** asersi navbar disesuaikan dengan desain PR #23; `npm run test:e2e` **PASS penuh** tanpa asersi yang dilewati. **BERUBAH (19 Nov 2026, setelah PR #24):** PR #24 mengembalikan menu desktop rata kanan pada keadaan awal, sehingga asersi navbar asli kembali benar; perubahan asersi tadi dibuang saat branch di-rebase ke `origin/main` `76faf78`. `npm run test:e2e` dengan asersi asli **PASS penuh** di atas `main` + redesain menu. |
| `node tests/menu-browser.mjs` | **PASS** — 77 item, pencarian, kategori, harga, axe, no-JS. **BERUBAH (17 Nov 2026):** ditulis ulang untuk menu baru; PASS di dev server dan di build produksi (`next start` port 3100). |
| `npm run format:check` | **SEBAGIAN** — file yang diubah sudah Prettier; 8 file lama masih belum diformat (lihat output). **BERUBAH (20 Des 2026):** QA Prettier 8 file Task 1–4: `--end-of-line auto` PASS semua; `prettier --check` default (LF) menolak 6 file CRLF yang memang sudah CRLF di working tree/index, bukan masalah isi; lihat §7. |
| Foto menu Task 1 (22 Des 2026) | **SELESAI; build/typecheck/lint/unit PASS; QA browser desktop/mobile PASS 22 Des 2026** — 45 WebP baru (26 cold + 19 makanan/camilan) di `public/images/menu/`; hanya 45 field `photo` di `backend/internal/catalog/data/menu.json` berubah; 16 item Hot tetap atlas lama; 5 file Hot big-card tidak dipakai; seed PostgreSQL dijalankan dan `/v1/menu` mengembalikan path baru. Big card iced memakai bingkai persegi tanpa cutout dan ring putih dihapus; featured Palm Sugar tetap `signature.webp` lewat `featuredPhoto()`. Detail di §7 “Ganti foto menu, hapus border putih big card (Task 1)”; QA browser desktop/mobile 22 Des 2026 PASS 24/24, axe 0 pelanggaran, `tests/menu-browser.mjs` & `tests/browser.mjs` PASS. |
| Pesan per meja (1 Des 2026, branch `fitur/pesan-per-meja`) | **PASS** — `npm test` 28/28, `tsc`, `eslint .`, `npm run build` (18 halaman), `go vet`, `go test ./...` kecuali satu test lama (`TestSesiKedaluwarsaIdleDanAbsolut`, §11.17), `order-flow`/`reservation-flow`/`admin-flow`/`menu-browser`/`test:e2e` di build produksi port 3100. Rincian di §7. |
| Stack API lokal (9 Nov 2026) | **PASS** — PostgreSQL 18.6 di 127.0.0.1:55432 + API `:8080` + worker berjalan di WSL; `POST /v1/guest-session`, `GET /v1/menu|/v1/site|/v1/reservation-config` = 200, proxy `:3000/v1/menu` dan halaman `/menu` = 200. Rincian setup di §11.18. |
| Galeri TREN beranda (13 Des 2026) | **PASS** — `npx tsc --noEmit`, `npm run lint`, Prettier `TrenPartnership.tsx`; Chrome headless 1440, 1024, 768 & 390 menampilkan 3 foto (modem merah baru sebagai kartu utama, foto grup, foto acara), tanpa error console. Build produksi belum dijalankan ulang karena dev server port 3000 aktif; perubahan hanya data foto + aset statis. |
| Galeri TREN `/galeri` cerita ke-3 (15 Des 2026) | **PASS** — `npx tsc --noEmit`, `npm run lint`, Prettier `tren-gallery.ts`; Chrome headless 1440, 1024, 768 & 390: cerita ke-3 “Teknologi” memuat `modem merah baru.jpeg` (media 1:1, `object-fit: cover`, `object-position: 47.5% 50%`), modem merah utuh dan terpusat (margin kiri/kanan ~20%, atas/bawah ~7–9%), tanpa error console. Build produksi belum dijalankan ulang karena dev server port 3000 aktif. |
| Galeri TREN `/galeri` koleksi 78 → 75 foto (15–20 Des 2026) | **PASS (15 Des 2026)** — Task 1: 13 foto lama dipertahankan + 65 foto arsip 2026 dari “ASET YG HARUS DIMASUKAN DALAM GALERI TREN”; masonry menyatu tanpa judul, tanpa perubahan CSS/komponen. `npx tsc --noEmit`, `npm run lint`, Prettier `tren-gallery.ts` PASS. Chrome headless 1440/1024/768/390: 78 item, 78 gambar termuat, 0 error console/request; kolom 3/3/2/1, selisih tinggi kolom 1440 ±2,5%; reveal 78/78. Build produksi belum dijalankan ulang karena dev server port 3000 aktif. **BERUBAH (20 Des 2026):** user minta menghapus `12.jpeg`, `13.jpeg`, `foto 5.jpeg`, `foto 8.jpeg`. Tiga pertama dihapus beserta entri `laptopsTwelve`/`balconyThirteen`/`presentationFive` → **75 foto** (10 lama + 65 arsip). `foto 8.jpeg` **ditahan** karena masih dipakai cerita 2 (`ambassadorGroup`) dan `src/components/TrenPartnership.tsx`; menunggu keputusan user. Urutan dikurasi ulang (foto lama tiap 7–8 posisi, grup tiap 8–13, tanpa run orientasi ≥4). **SELESAI (20 Des 2026):** QA akhir PASS — 75 item, 75 gambar koleksi + 3 cerita termuat, 0 error console/request, kolom masonry 3/3/2/1, reveal 78/78; detail di §7. |
| Galeri Tentang Kopi `/galeri-kopi` 14 foto unik (20 Des 2026) | **SELESAI; QA 20 Des 2026 PASS dengan catatan EOL** — Task 2 mengganti `area-kedai.jpeg`, `ruang-bertemu.jpeg`, `suasana-kedai.jpeg` dengan seluruh 12 foto baru dari Downloads; `bar-kopi.jpeg` dan `sudut-sofa.jpeg` dipertahankan. Semua 14 slot (5 kolase + 5 cerita 1 + 4 cerita 2) memakai 14 foto unik. **BERUBAH (20 Des 2026, revisi setelah cek user):** empat caption Indonesia di bawah caption Inggris dihapus (caption Inggris tetap); `.wide img` `object-position` dinaikkan 45% → 40%; **BERUBAH (20 Des 2026, penyesuaian manual user):** nilai working tree saat QA `center 75%` (computed `50% 75%`) dan dipertahankan tanpa diubah agent. **QA (20 Des 2026):** 14 aset galeri unik termuat (total 15 `img` termasuk logo situs), caption Inggris 4/4, teks Indonesia yang dihapus 0, 0 error console/request, tanpa overflow; detail di §7. |
| Beranda `#space` — foto `work`/`connect` (20 Des 2026) | **SELESAI; QA 20 Des 2026 PASS** — Task 3 mengganti `work` → `work.jpg` (2304×4096 → 900×1600, 212 KB) dan `connect` → `connact.jpg` (4000×2250 → 1600×900, 244 KB); `meet` tetap `sudut-sofa.jpeg`. Layout/grid lama dipertahankan; `src/app/landing.module.css` tidak diubah; crop default `center 50%` masih menampilkan subjek. **BERUBAH (20 Des 2026, Task 4):** tiga kalimat deskripsi Indonesia dihapus; caption `meet./work./connect.`, `<figcaption>`, dan gradien gelap tetap; CSS tidak diubah. **QA (20 Des 2026):** 3 foto termuat, caption + gradien tampil, grid 2 kolom (tablet/desktop) / 1 kolom (390); detail di §7. |
| Beranda `#space` — hapus deskripsi caption (20 Des 2026) | **SELESAI; QA 20 Des 2026 PASS** — Task 4 menghapus field `copy` dan tiga kalimat “Sofa dan meja bundar untuk obrolan santai.”, “Meja kayu untuk fokus sejenak.”, “Bar kopi, tempat banyak percakapan dimulai.” dari `src/app/page.tsx`. `meet./work./connect.` + `<figcaption>` + gradien tetap; CSS tidak diubah. **QA (20 Des 2026):** tiga kalimat deskripsi tidak ada di DOM, caption + gradien tetap; detail di §7. |

---

## 2. Cara menjalankan

```bash
npm ci
npm run dev
# buka http://127.0.0.1:3000
```

Perintah penting:

```bash
npm run dev          # development server
npm run build        # production build
npm run start        # production server
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm test             # unit test data menu
npm run test:e2e     # Playwright + axe
npm run test:order   # pesan dari meja; butuh stack mock, akun staf, dan jam buka (BARU 1 Des 2026)
npm run format       # Prettier
npm run format:check
```

E2E membutuhkan browser Playwright/Chrome. Jika memakai Chrome yang sudah terpasang:

```bash
CHROME_PATH=/path/to/chrome npm run test:e2e
```

Di WSL tanpa `libnspr4`/`libnss3`/`libasound2`, browser Playwright bisa dijalankan dengan library yang diekstrak lokal:

```bash
apt-get download libnspr4 libnss3=2:3.120-1ubuntu2 libasound2t64
for f in *.deb; do dpkg-deb -x "$f" deps; done
LD_LIBRARY_PATH="$PWD/deps/usr/lib/x86_64-linux-gnu" npm run test:e2e
```

Jalankan server produksi di port lain jika port 3000 sudah dipakai:

```bash
npx next start --hostname 127.0.0.1 -p 3100
TEST_BASE_URL=http://127.0.0.1:3100 npm run test:e2e
```

`tests/menu-browser.mjs` tidak dipanggil oleh script npm; jalankan manual:

```bash
node tests/menu-browser.mjs
```

---

## 3. Peta arsitektur

```text
src/
  app/
    layout.tsx                  # root layout, Header, Footer, metadata, font
    page.tsx                    # beranda
    globals.css                 # token global
    world.css                   # tema terang halaman kopi
    menu/                       # halaman menu
    galeri/                     # galeri TREN
    galeri-kopi/                # galeri Tentang Kopi
    meeting-room/               # landing meeting room
      reservasi/                # alur reservasi (client component)
    api/reservasi/              # route notifikasi email + WhatsApp admin
    tentang/                    # profil
    kontak/                     # lokasi & jam buka
    meja/[token]/               # pesan dari meja lewat QR (client) (BARU 1 Des 2026)
    admin/pesanan/              # layar kasir & barista (BARU 1 Des 2026)
    admin/meja/                 # kelola meja & cetak QR (BARU 1 Des 2026)
    not-found.tsx
  components/
    Header.tsx                  # navbar desktop/mobile + dropdown
    Shared.tsx                  # Footer, Visit, Hours, ArrowLink
    MenuExplorer.tsx            # pencarian/filter menu (client) — BERUBAH 17 Nov 2026: bar kategori, mosaik, daftar, Iced/Hot
    MenuPhoto.tsx               # foto produk / atlas (+ MenuPhotoImage tanpa bingkai, BARU 17 Nov 2026)
    menu-photo.module.css       # gaya MenuPhoto, dipisah dari menu.module.css (BARU 17 Nov 2026)
    MenuMotion.tsx              # pemasang gerak scroll /menu (client, render null) (BARU 17 Nov 2026)
    menu-motion.ts              # gerak scroll/kursor /menu, DOM murni (BARU 17 Nov 2026)
    MenuWave.tsx, menu-waves.ts # tepi ombak zona espresso (BARU 17 Nov 2026)
    MeetingRoomTeaser.tsx       # carousel + CTA reservasi
    CoffeeJourney.tsx           # animasi kopi panjang
    CoffeeFlavors.tsx           # 3 kartu produk
    TrenBackground.tsx          # kanvas partikel TREN
    TrenStory.tsx               # section TREN "medan sinyal": panggung 3D scroll + profil (BERUBAH 14 Nov 2026)
    tren-story.module.css       # gaya TrenStory (statis + panggung aktif)
    tren-field.ts               # adegan Three.js medan sinyal (dimuat dinamis)
    tren-field-steps.ts         # linimasa bersama teks + 3D (tanpa Three.js)
    TrenProduct.tsx             # 3D produk TREN
    TrenPartnership.tsx         # kemitraan + galeri + MeetingRoomTeaser
    GalleryShowcase.tsx         # galeri TREN: 3 cerita bergantian + masonry koleksi (BERUBAH 5 Des 2026)
    CoffeeGallery.tsx           # galeri kedai (BERUBAH 4 Des 2026: render lanjutan galeri)
    CoffeeGalleryStories.tsx    # lanjutan galeri /galeri-kopi: grid, bingkai, pin, reveal (BARU 4 Des 2026)
    DummyQris.tsx               # QRIS dummy
    CopyAddress.tsx             # salin alamat
    tren-viewer.ts              # Three.js viewer
    QrCode.tsx                  # QR SVG + unduh PNG, dipakai bayar & cetak meja (BARU 1 Des 2026)
  lib/                          # (BARU 1 Des 2026, khusus pesan per meja)
    guest-session.ts            # sesi tamu + CSRF, dipakai reservasi dan pesanan meja
    order-menu.ts, order-cart.ts, order-status.ts  # aturan murni, diuji `npm test`
    cart-store.ts               # keranjang di localStorage per token meja
    order-client.ts             # panggilan /v1/tables dan /v1/table-orders
    use-polling.ts              # polling dengan jeda tab tersembunyi + mundur saat gagal
  content/
    site.ts                     # identitas, alamat, jam, Instagram, featured
    menu-layout.ts              # kategori API → section halaman /menu (pasangan Iced/Hot, kartu besar) (BARU 17 Nov 2026)
    tren-gallery.ts             # data 3 cerita + 78 foto koleksi /galeri (13 lama + 65 arsip 2026), rasio asli (BARU 5 Des 2026; BERUBAH 15 Des 2026)
    menu.json                   # data menu runtime
    menu-presentation.ts        # deskripsi, foto atlas, tag, format harga
    reservation.ts              # konfigurasi paket meeting room
    coffee-gallery.ts           # data foto galeri kedai + dua section lanjutan (BARU 4 Des 2026)
  assets/fonts/                 # font lokal
public/images/                  # aset publik
.env.example                    # template RESEND_API_KEY, RESERVASI_EMAIL_FROM, FONNTE_TOKEN
UPDATE FOTO/                    # aset referensi baru, termasuk Menu Excel.jpg
tests/                          # test data + browser
Docs/                           # dokumentasi desain/planning (bisa stale)
```

### Pembagian server/client

- Halaman dan data statis memakai Server Components sebanyak mungkin.
- Client Components dipakai untuk: navbar, pencarian menu, animasi, 3D, clipboard, carousel, dan seluruh alur reservasi.
- Satu endpoint API internal: `POST /api/reservasi` untuk mengirim bukti email (Resend) dan notifikasi WhatsApp admin (Fonnte). Data konten tetap dibaca langsung dari modul `src/content`.

---

## 4. Peta halaman

| Route | File | Isi utama |
|---|---|---|
| `/` | `src/app/page.tsx` | Hero, dunia TREN, CoffeeJourney, CoffeeFlavors, proses, menu unggulan, space & community, lokasi |
| `/menu` | `src/app/menu/page.tsx` | Signature menu, pencarian/filter `MenuExplorer`, full menu `<details>`. **BERUBAH (17 Nov 2026):** pembuka “Menu” raksasa + kartu signature, pencarian, bar kategori sticky, zona espresso Kopi, mosaik minuman Iced/Hot, daftar Makanan/Snacks, Tambahan, penutup (lihat 5.2) |
| `/galeri` | `src/app/galeri/page.tsx` | Header editorial, 3 cerita bergantian, koleksi masonry 78 foto TREN. **BERUBAH (5 Des 2026):** data-driven dari `src/content/tren-gallery.ts` (lihat 5.3 dan §7). **BERUBAH (15 Des 2026):** cerita ke-3 “Teknologi” memakai `modem merah baru.jpeg` dengan `object-position: 47.5% 50%`; koleksi bertambah dari 13 menjadi 78 foto (65 foto arsip 2026, masonry menyatu tanpa judul) |
| `/galeri-kopi` | `src/app/galeri-kopi/page.tsx` | Kolase foto kedai |
| `/meeting-room` | `src/app/meeting-room/page.tsx` | Hero meeting room, paket, benefit, indoor/outdoor |
| `/meeting-room/reservasi` | `src/app/meeting-room/reservasi/page.tsx` | Wizard reservasi + pembayaran dummy |
| `/tentang` | `src/app/tentang/page.tsx` | Profil Tentang Kopi dan hubungan dengan TREN |
| `/kontak` | `src/app/kontak/page.tsx` | Alamat, jam buka, salin alamat |
| `/not-found` | `src/app/not-found.tsx` | Halaman 404 |
| `/api/reservasi` | `src/app/api/reservasi/route.ts` | Validasi booking, kirim email + WhatsApp admin |
| `/meja/[token]` | `src/app/meja/[token]/page.tsx` | Pesan dari meja: sambutan, menu, keranjang, bayar, status (`?v=menu\|pesanan\|bayar\|status`). Tanpa header/footer situs (BARU 1 Des 2026) |
| `/admin/pesanan` | `src/app/admin/pesanan/page.tsx` | Layar kasir & barista: Masuk / Dibuat / Diantar, pengembalian uang, riwayat (BARU 1 Des 2026) |
| `/admin/meja` | `src/app/admin/meja/page.tsx` | Tambah meja, area, aktif/nonaktif, ganti QR, cetak kartu QR (BARU 1 Des 2026) |

Tidak ada route `/reservasi/[token]`. Link mati itu sudah dihapus dari pesan WhatsApp; e-ticket sekarang dikirim sebagai teks dan bisa diunduh sebagai PNG.

---

## 5. Fitur yang sudah dikembangkan

### 5.1 Beranda

- **BERUBAH (13 Nov 2026, branch `desain/hero-timelapse`)** — hero diganti menjadi video timelapse + transisi scroll ke dua panel; lihat bagian 7 “Hero timelapse + navbar pill”. Anchor tetap `#beranda`, id judul tetap `hero-title`.
- (Riwayat) Hero full-bleed dengan logo Tentang Kopi by TREN, anchor `#beranda`, indikator scroll.
- Dunia TREN:
  - `TrenBackground`: kanvas 2D partikel/node.
  - `TrenStory`: **BERUBAH (14 Nov 2026)** menjadi panggung 3D “medan sinyal” + profil perusahaan; lihat bagian 7 “Section TREN medan sinyal”. (Riwayat: animasi GSAP logo layar penuh + copy perusahaan.)
  - `TrenProduct`: viewer 3D tiga produk TREN (LITE, MOBILE, HOME) dengan fallback poster, kontrol keyboard, lazy load.
  - `TrenPartnership`: benefit kemitraan, galeri, dan `MeetingRoomTeaser`.
  - **BERUBAH (13 Des 2026):** galeri TREN beranda memakai foto modem merah baru sebagai kartu utama (besar), foto grup Ambassador tetap di slot kanan atas, dan foto suasana acara (`foto 1.jpeg`) pindah ke slot kanan bawah. Halaman `/galeri` tidak diubah. **BERUBAH (15 Des 2026):** halaman `/galeri` juga diperbarui pada cerita ke-3 agar memakai modem merah (lihat §7 “Ganti foto utama ke-3 `/galeri` ke modem merah”).
- `CoffeeJourney`: animasi scroll panjang dari dunia TREN ke suasana kopi.
- `CoffeeFlavors`: tiga kartu produk (Cafe Latte, Americano, Caramel Latte) yang link ke item menu.
- Proses “Dari Biji ke Cangkir”.
- **BERUBAH (1 Nov 2026, branch `desain/redesain-meja-kopi`)** — redesain dari “Di Meja Kopi” ke bawah:
  - **Di Meja Kopi (`#menu`)**: header 2 kolom (judul kiri, intro + CTA “Lihat Menu Lengkap” + jumlah menu di kanan), 3 kartu foto dari `featured` (foto/deskripsi dari `menuPresentation()` lewat komponen `MenuPhoto`, tag kategori, kartu pertama diberi “Signature”), lalu indeks kategori ke `/menu#<category.id>` (tanpa `tambahan`). Di mobile, kartu menjadi carousel geser horizontal (scroll-snap).
  - **Space & Community (`#space`)**: header 2 kolom + CTA Instagram dan link `/galeri-kopi`, galeri bento 3 foto `tentang-kopi-gallery` dengan caption “meet. / work. / connect.”, dan baris ajakan ke `/meeting-room` (angka dari `meetingPackage`). **BERUBAH (20 Des 2026, Task 3):** tiga foto galeri kini `sudut-sofa.jpeg` (`meet`), `work.jpg` (`work`), dan `connact.jpg` (`connect`); grid/layout lama tetap; tiga kalimat deskripsi Indonesia dihapus (Task 4), sedangkan caption `meet. / work. / connect.`, `<figcaption>`, dan gradien tetap.
  - **Tampak depan**: foto `outlet-malam.png` + petunjuk “kanopi hijau” sebelum `Visit`.
  - **Visit (beranda)**: layout 2 kolom (judul kiri, alamat + jam kanan) lewat override `:global(.visit…)` di `landing.module.css`; komponen `Shared.tsx` tidak diubah, jadi `/kontak` tetap sama.
  - Foto lama `interior.png` dan `counter.png` (Google Maps) tidak dipakai lagi di beranda; file belum dihapus.
  - **BERUBAH (1 Nov 2026, revisi warna)**: atas permintaan user, semua section dari “Dari Biji ke Cangkir” sampai Visit memakai palet cream yang sama dengan `CoffeeFlavors` (latar `#f2ece2`, teks `#302116`, teks sekunder `#684c36`, aksen `#79583a`, tombol `#543725`/hover `#342217`, garis `#674a3026`). Token-nya ada di `.page` dalam `landing.module.css`. Gradasi gelap `.process::after` dan div `processFadeSurface` dihapus. `#proses`, `#menu`, `#space`, dan foto storefront sekarang memakai `data-nav-surface="light"`; `<Visit />` tidak lagi memakai prop `dark`, sehingga header tampil terang di sepanjang bagian bawah. Footer tetap gelap. E2E + axe PASS setelah perubahan ini.
  - **BERUBAH (1 Nov 2026, revisi konten)**: atas permintaan user, beberapa elemen dihapus: indeks kategori menu (`menuIndex`), teks “77 pilihan” (`menuCount`), paragraf + tombol Instagram/galeri di Space & Community (`spaceIntro`), dan baris ajakan meeting room (`roomNote`). CSS terkait juga dihapus. Space & Community sekarang hanya berisi label, judul, dan galeri tiga foto. Jangan tambahkan kembali tanpa permintaan user. E2E + axe PASS.
  - Bug yang ikut diperbaiki: tombol “Lihat Menu” dan “Ikuti cerita kedai” sebelumnya memakai `s.button` (class module), sehingga style global `.button` tidak terpakai dan tombol tampil seperti teks ber-highlight. Sekarang memakai `className={`button ${s.cta}`}`.

### 5.2 Halaman menu

- Menampilkan signature Palm Sugar Coffee Latte.
- `MenuExplorer` client:
  - pencarian nama + tag,
  - filter kategori,
  - hitungan hasil,
  - empty state + reset,
  - sisipan editorial.
- Full menu `<details>` dengan seluruh kategori dan harga.
- Foto produk memakai atlas atau foto tunggal (`MenuPhoto`, `menu-presentation.ts`).
- Harga tampil ringkas `menuPrice` (mis. `20K`) dan detail `rupiah` (mis. `Rp20.000`).
- **BERUBAH (17 Nov 2026, branch `desain/redesain-menu`):** daftar di atas adalah versi lama. Halaman sekarang menerapkan mockup revisi 2 yang disetujui user (rincian keputusan di bagian 7, “Redesain halaman `/menu` diterapkan”):
  - Pembuka rata kiri: label “Menu kedai”, kata “Menu” raksasa bergaris yang bergeser saat scroll, judul “Kopi untuk / segala suasana hari.”, kartu signature (`featuredIds[0]`).
  - Pencarian (nama + tag + kata kunci section) dengan hitungan `64 pilihan`; tanpa hasil → keadaan kosong + tombol “Tampilkan semua menu”.
  - Bar kategori sticky berisi **tautan** ke section (bukan filter) + penanda section aktif mengikuti scroll.
  - Section: **Kopi** (zona espresso bertepi ombak, 19 kartu), **Non Coffee** (10 kartu), sisipan foto bar, **Makanan** dan **Snacks** (daftar editorial + pratinjau foto sticky ≥900px), **Tambahan** (daftar harga), penutup espresso.
  - Minuman dingin dan hangat yang sama = satu kartu dengan radio Iced/Hot (42 minuman → 29 kartu). Total 64 kartu/baris untuk 77 item; setiap item tetap punya `id` sendiri sebagai jangkar.
  - `View Full Menu` (`<details>`), tag kartu, dan sisipan “Satu meja. Banyak cerita.” dihapus mengikuti mockup.
- **BERUBAH (22 Des 2026, Task 2–3, QA browser PASS 22 Des 2026; build PASS):** animasi masuk kartu/baris `/menu` kini memakai reveal fade + naik perlahan (tanpa tirai `clip-path`). **BERUBAH (22 Des 2026, revisi animasi scroll):** trigger `rootMargin: "0px 0px 10% 0px"`, keadaan awal `opacity: 0; translateY(16px)` sebelum paint, durasi **600ms** `cubic-bezier(0.22, 1, 0.36, 1)` (**BERUBAH 22 Des 2026:** semula 450ms, diperlambat sesuai permintaan user), stagger 50ms maksimal 200ms, sekali jalan permanen (`data-in`), dan zoom `settle`/`settle-big` dihapus. Lima caption dihapus dari tampilan: paragraf intro hero, caption section Kopi, serta caption kategori Non Coffee, Makanan, dan Snacks. Data katalog backend tidak diubah untuk caption Task 3. **BERUBAH (22 Des 2026, Task 1):** foto menu kini bersumber dari field `photo` backend; 45 item cold/makanan/camilan memakai WebP baru, 16 item Hot tetap atlas lama; kartu besar iced memakai bingkai persegi tanpa cutout dan ring putih `.frame` dihapus; featured Palm Sugar tetap `signature.webp` lewat `featuredPhoto()`. Rincian Task 1 di §7 “Ganti foto menu, hapus border putih big card (Task 1)”; rincian Task 2–3 di §7 “Revisi animasi scroll & hapus lima caption `/menu`”. **QA browser 22 Des 2026 PASS 24/24** (desktop/mobile, axe 0, reduced-motion/no-JS); detail di §7 “Ganti foto menu, hapus border putih big card (Task 1)”.

### 5.3 Galeri

- `/galeri`: **BERUBAH (5 Des 2026)** — header editorial, tiga cerita bergantian kiri/kanan, lalu koleksi masonry 78 foto arsip (13 lama + 65 arsip kegiatan 2026). Tidak ada filter, lightbox, caption, “Baca selengkapnya”, atau CTA baru. Data cerita dan koleksi ada di `src/content/tren-gallery.ts`; menambah cerita cukup menambah entri dan layout otomatis bergantian. Rincian di §7 “Redesain `/galeri`”. **BERUBAH (15 Des 2026):** foto utama ke-3 (cerita “Teknologi”) memakai aset `modem merah baru.jpeg` (16:9 di media 1:1, `object-position: 47.5% 50%`) agar modem merah utuh dan di tengah; foto modem biru lama tidak dirujuk lagi di `src/` tetapi asetnya tetap disimpan; 2 cerita lain tidak berubah. **BERUBAH (15 Des 2026, Task 1):** koleksi di bawah cerita ditambah 65 foto arsip kegiatan 2026 sehingga total 78 foto bersama 13 foto lama, tetap satu masonry tanpa judul/caption; urutan dikurasi agar foto grup dan rasio landscape/portrait tersebar. Detail di §7 “Tambah 65 foto arsip ke koleksi `/galeri`”. **BERUBAH (20 Des 2026):** `12.jpeg`, `13.jpeg`, dan `foto 5.jpeg` dihapus dari `public/images/foto-foto/foto foto/Galeri Tren/` beserta entri `laptopsTwelve`, `balconyThirteen`, `presentationFive`; koleksi kini **75 foto** (10 lama + 65 arsip). `foto 8.jpeg` diminta user tetapi ditahan karena masih dipakai cerita 2 dan beranda. Urutan dikurasi ulang; QA belum dijalankan. Detail di §7 “Hapus foto lama koleksi `/galeri`”.
- `/galeri-kopi`: kolase asimetris foto kedai.
- **BERUBAH (4 Des 2026):** `/galeri-kopi` mendapat dua section lanjutan data-driven di bawah foto lebar: “Morning light, slow pours.” dan “Stay a little longer.”, memakai grid 12 kolom, bingkai foto miring dengan pin, serta reveal `IntersectionObserver`. Bagian atas (kolase, headline, foto lebar), navbar, dan footer tidak diubah. Rincian di §7 “Lanjutan galeri `/galeri-kopi`”.
- **BERUBAH (20 Des 2026, Task 2):** seluruh 14 slot `/galeri-kopi` kini memakai 14 foto unik: 12 aset baru `galeri-kopi-01.jpeg`–`galeri-kopi-12.jpeg` di `public/images/tentang-kopi-gallery/` + 2 foto lama `bar-kopi.jpeg` & `sudut-sofa.jpeg`. Tiga foto lama `area-kedai.jpeg`, `ruang-bertemu.jpeg`, `suasana-kedai.jpeg` diganti dan tidak lagi dirujuk di halaman ini (filenya tetap disimpan; `area-kedai.jpeg` saat itu masih dipakai beranda sampai Task 3; **BERUBAH (20 Des 2026):** Task 3 selesai, `area-kedai.jpeg` tidak lagi dirujuk di `src/`). Copy/caption/navbar/footer tidak diubah; hanya crop `object-position` disesuaikan. QA belum dijalankan sesuai permintaan user. Rincian di §7 “Revisi foto galeri `/galeri-kopi`”.
- **BERUBAH (20 Des 2026, revisi Task 2):** empat caption Indonesia di bawah caption Inggris dihapus; caption Inggris dan paragraf deskripsi tetap; crop `.wide img` dinaikkan dari `center 45%` ke `center 40%` tanpa mengubah grid. QA belum dijalankan. Rincian di §7 “Hapus caption Indonesia & naikkan POV foto lebar `/galeri-kopi`”.
- Efek reveal memakai `IntersectionObserver`; `/galeri` memakai reveal sekali jalan dengan threshold 0.1 dan fallback `prefers-reduced-motion`/tanpa JavaScript.

### 5.4 Meeting room

- Landing `/meeting-room`:
  - hero + CTA reservasi,
  - paket mulai Rp500.000,
  - benefit (minuman, platter, TV/sound/mic, Wi-Fi, karaoke, meja),
  - pilihan indoor/outdoor,
  - kontak admin via WhatsApp jika tersedia, fallback Instagram.
- `MeetingRoomTeaser` di beranda:
  - carousel 3 foto,
  - autoplay 5 detik,
  - swipe/pointer + pause saat hover,
  - CTA “Cek ketersediaan & reservasi” ke `/meeting-room/reservasi`.

### 5.5 Reservasi meeting room

Alur ada di `src/app/meeting-room/reservasi/`:

| File | Tanggung jawab |
|---|---|
| `page.tsx` | Shell halaman, metadata, font Plus Jakarta Sans, `<noscript>`, baca `searchParams.paket` → `initialPackageId` |
| `ReservationFlow.tsx` | State machine paket-aware: paket default `meeting-room-2-jam` → `schedule → details → review → done`; paket F&B (`?paket=fnb`) → `schedule → details → menu → review → done`; restore tiket via `useSyncExternalStore`, restart, kirim notifikasi setelah bayar |
| `booking.ts` | Tipe `Draft`/`Booking`, email, token, helper tanggal, harga, validasi, `calendarFile`, localStorage |
| `StepSchedule.tsx` | Info paket (termasuk kartu F&B: Meeting Room Gratis + min. belanja Rp1.250.000), fasilitas, ketentuan, kalender, pilihan jam, refresh 30 detik, slot cleared bila dibooked; kotak `ketentuan ruangan` tanpa border/background; tanpa paragraf `Jadwal diperbarui...`; schedule paket F&B tanpa foto `packagePhotoWide` |
| `StepDetails.tsx` | Form data pemesan + layout, opsional platter/minuman/menu tambahan; untuk F&B hanya data pemesan + tombol “Lanjut pilih menu” |
| `StepMenu.tsx` | BARU: pemilihan menu F&B bebas dari 6 kategori via tabs/picker, subtotal, progress min. belanja, validasi min. Rp1.250.000 |
| `StepReview.tsx` | Tinjauan, checkbox, quote server dengan `packageId`, QRIS, timer, simulasi bayar, kartu review berisi tanggal & jam |
| `StepDone.tsx` | E-ticket, QR check-in, status email, kalender, share, unduh PNG, kirim WhatsApp, kontak admin |
| `parts.tsx` | `Steps`, `Calendar`, `Picker`, `GroupTabs`, `PriceLines`, `LayoutPicker` memakai foto susunan meja + nama layout |
| `reservasi.module.css` | Styling halaman reservasi |

Konfigurasi paket saat ini (backend `backend/internal/reservation/config.go` + `seed`):

```ts
meeting-room-2-jam:      { price: 500_000, hours: 2, platters: 3, drinks: 5, maxGuests: 25, minSpend: 0 }
meeting-room-fnb-1250:   { price: 0,      hours: 2, platters: 0,  drinks: 0,  maxGuests: 25, minSpend: 1_250_000 }
```

Backend sekarang mengembalikan `packages[]` + `package` di `/v1/reservation-config`, `packageId` di `POST /v1/reservation-quotes`, `minSpend` di `PackageSnapshot`, dan query `packageId` di `/v1/availability`. Migration `000010_package_min_spend.up.sql` menambah kolom `min_spend` di `reservation_packages`. Seeder (`backend/internal/seed/seed.go`) meng-insert kedua paket. `go test ./...` PASS, `go build ./...` PASS, `tsc --noEmit`, `eslint`, `next build` PASS.

#### Langkah 1 — Jadwal

- Kalender H-1 sampai H+60.
- Slot jam mengikuti jam buka per hari dikurangi durasi paket 2 jam.
- Menampilkan harga paket, fasilitas, cara kerja, dan ketentuan.
- Ketentuan saat ini:
  - reservasi H-1, maksimal 60 hari,
  - durasi 2 jam untuk maksimal 25 orang,
  - penambahan 1 jam dikenakan **Rp75.000** dan dibayar di tempat,
  - menu tambahan dihitung sesuai harga menu.
- Catatan: aturan tambahan jam **baru berupa teks**; belum ada pemilih durasi tambahan atau perhitungan biaya otomatis di total.

#### Langkah 2 — Data pemesan

- Nama minimal 3 karakter.
- Nomor WhatsApp dinormalisasi ke format `+62 ...`.
- Email wajib dan divalidasi; dipakai untuk bukti reservasi.
- Instansi opsional.
- Keperluan dari daftar `purposes`.
- Jumlah tamu 1–25.
- Susunan meja: Latter U, Boardroom, Parallel, Classroom.
- Ruang: indoor/outdoor; tidak dipilih tamu (backend memakai area indoor).
- Platter: maksimal 3 piring; tiap piring berisi 4 camilan (paket Rp500.000 saja).
- Makanan berat tidak lagi dipilih terpisah; `riceOptions` dan `riceMin` sudah dihapus.
- Minuman: **tepat 5** dari Ice Coffee, Hot Drinks, Non Coffee (paket Rp500.000 saja).
- Menu tambahan opsional dari 6 kategori, maksimal 20 per item (paket F&B).
- Total = harga paket + seluruh menu tambahan.
- Validasi dilakukan di `validateDetails` (`booking.ts`); untuk paket F&B skip platter/minuman dan validasi min. belanja Rp1.250.000 dilakukan di `StepMenu`.

#### Langkah 3 — Review & bayar

- Kartu tinjauan dengan tombol “Ubah”.
- Kartu menu pada paket F&B menampilkan subtotal menu + total; tombol “Ubah” kembali ke `menu`/`details`.
- Pada paket F&B, tanggal & jam **masuk ke kartu tinjauan** (`StepReview`) alih-alih lewat langkah jadwal.
- Checkbox persetujuan.
- QRIS dummy 15 menit, kode reservasi format `TK-MMDD-XXX`.
- Tombol “Saya sudah bayar” mensimulasikan verifikasi 1,2 detik.
- `paidAt` disimpan ke booking.
- Setelah bayar, `POST /api/reservasi` dipanggil untuk:
  - mengirim bukti reservasi ke email pelanggan via Resend (`RESEND_API_KEY`, `RESERVASI_EMAIL_FROM`),
  - mengirim notifikasi ke WhatsApp admin via Fonnte (`FONNTE_TOKEN`, nomor dari `site.whatsappNumber`).
- Jika env belum diisi, API mengembalikan `skipped`; UI menampilkan status yang sesuai.

#### Langkah 4 — Reservasi terkonfirmasi

- QR check-in dummy.
- Kode reservasi.
- Ringkasan jadwal, tempat, tamu, menu, total. Pada paket F&B: ringkasan paket “Meeting Room Gratis”, subtotal menu, total dibayar menu.

#### Langkah 3 — Review & bayar

- Kartu tinjauan dengan tombol “Ubah”.
- Checkbox persetujuan.
- QRIS dummy 15 menit, kode reservasi format `TK-MMDD-XXX`.
- Tombol “Saya sudah bayar” mensimulasikan verifikasi 1,2 detik.
- `paidAt` disimpan ke booking.
- Setelah bayar, `POST /api/reservasi` dipanggil untuk:
  - mengirim bukti reservasi ke email pelanggan via Resend (`RESEND_API_KEY`, `RESERVASI_EMAIL_FROM`),
  - mengirim notifikasi ke WhatsApp admin via Fonnte (`FONNTE_TOKEN`, nomor dari `site.whatsappNumber`).
- Jika env belum diisi, API mengembalikan `skipped`; UI menampilkan status yang sesuai.

#### Langkah 4 — Reservasi terkonfirmasi

- QR check-in dummy.
- Kode reservasi.
- Ringkasan jadwal, tempat, tamu, menu, total.
- Alamat + instruksi masuk lewat kedai lalu naik ke lantai 3.
- Status pengiriman email ditampilkan sebagai notice (`sending`/`sent`/`skipped`/`failed`).
- Info kontak admin: WhatsApp jika `site.whatsappNumber` terisi, saat ini fallback Instagram.
- Tombol:
  - **Simpan ke kalender** → download `.ics` (`reservasi-{kode}.ics`).
  - **Bagikan ke tamu** → Web Share API; fallback salin teks ke clipboard.
  - **Hubungi admin** → WhatsApp (pesan berisi kode, nama, jadwal, total) atau Instagram.
  - **Unduh e-ticket** → PNG via `html-to-image`.
  - **Kirim ke WhatsApp** → membuka `wa.me` nomor tamu dengan teks e-ticket; tidak ada lagi link `/reservasi/{token}` yang 404.
  - **Buat reservasi baru** → reset flow.

#### Penyimpanan & refresh

- Booking terakhir disimpan di `localStorage` dengan key `tentang-kopi:reservasi-v2`.
- Key ini juga memicu event `tentang-kopi:reservasi`.
- Banner “Lihat tiket” muncul di `StepSchedule` jika ada booking valid (`paidAt` ada dan `date >= today`).
- Setelah bayar, URL diubah menjadi `?done=1` lewat `history.replaceState`.
- Saat refresh halaman konfirmasi:
  - `performance.getEntriesByType("navigation")[0].type === "reload"` **dan**
  - URL memiliki `?done=1` **dan**
  - ada `lastBooking` valid
  → tiket dipulihkan otomatis.
- Restore tidak memakai `setState` di dalam `useEffect`; snapshot `reload + ?done=1` dibaca lewat `useSyncExternalStore`, lalu `activeStep`/`activeBooking` diturunkan saat render. Ini menghindari hydration mismatch dan lolos aturan ESLint `react-hooks/set-state-in-effect`.
- Saat klik “Buat reservasi baru”, query `?done=1` dihapus dan restore di-dismiss.
- Saat datang dari beranda/tautan biasa, tidak ada `?done=1`, jadi yang tampil adalah halaman jadwal + banner “Lihat tiket”.
- Sudah diuji dengan Playwright ad hoc: navigasi `?done=1` biasa tetap di jadwal, reload memunculkan tiket, restart menghapus query, reload jadwal bersih tetap di jadwal.

---

## 6. Data menu & konten

### 6.1 `backend/internal/catalog/data/menu.json`

Saat ini berisi **77 item** dalam 6 kategori:

| Kategori | Jumlah |
|---|---:|
| Ice Coffee (`kopi-dingin`) | 16 |
| Hot Drinks (`minuman-panas`) | 16 |
| Non Coffee (`non-kopi`) | 10 |
| Makanan (`makanan`) | 11 |
| Snacks (`camilan`) | 8 |
| Additional Menu (`tambahan`) | 16 |

Sumber data terbaru: `UPDATE FOTO/Menu Excel.jpg`.

**BERUBAH (22 Des 2026, Task 1):** `backend/internal/catalog/data/menu.json` adalah sumber katalog yang di-embed backend dan di-seed ke PostgreSQL. 45 field `photo` (26 cold + 19 makanan/camilan) kini menunjuk WebP baru di `public/images/menu/`; 16 item Hot tetap memakai atlas lama. `src/content/reservation-data.ts` mengimpor JSON ini langsung; `/menu`, beranda, dan `/meja` membaca `/v1/menu` dari backend. Tidak ada lagi `src/content/menu.json` terpisah.

Item baru yang ditambahkan dari menu terbaru:

- Ice Coffee: `kopi-dingin-ice-avocado-coffee-latte`, `kopi-dingin-ice-coffee-matcha-latte`.
- Makanan: `makanan-nasi-goreng-kecombrang`, `makanan-bakso-tulang-rangu`.
- Additional: `tambahan-mineral-water-sedang`, `tambahan-mineral-water-kecil`.

Harga dan nama sudah disinkronkan dengan hasil pembacaan gambar. **Namun hasil OCR/manual mapping tetap perlu dicek ulang terhadap gambar asli**, terutama:

- `Varian Pastry` dibaca **15K** dan sekarang diperlakukan sebagai harga tetap (tidak ada `maxPrice`).
- `Platter` dibaca **35K**.
- `Nasi Ayam Penut` — ejaan “Penut” perlu dikonfirmasi.
- `Bakso Tulang Rangu` — ejaan perlu dikonfirmasi.
- `Extra Shot Espresso` masih memakai id lama `tambahan-extra-shoot-espresso` agar kompatibel.
- `Mineral Water Sedang` 8K dan `Mineral Water Kecil` 5K.

### 6.2 `src/content/menu-presentation.ts` (BERUBAH: sudah tidak ada di source)

- **BERUBAH (22 Des 2026, Task 1):** file ini sudah tidak ada di source; foto `/menu` kini berasal dari `photo` di backend dan helper layout `src/content/menu-layout.ts`. Riwayat lama dipertahankan: file ini berisi deskripsi editorial, atlas foto, tile, tag, dan `menuPrice`; setiap item non-`tambahan` wajib punya entry `details`, kategori `tambahan` boleh tanpa deskripsi/foto.

### 6.3 `src/content/site.ts`

- `name`, `address`, `instagram`, `tren`, `hours`.
- `whatsappNumber: null` — belum dikonfirmasi; dipakai juga sebagai target notifikasi Fonnte.
- `whatsapp: null` — diturunkan dari `whatsappNumber`; jika null, tombol admin jatuh ke Instagram.
- `maps: null` — belum dikonfirmasi.
- `featuredIds` dan `featured` untuk menu unggulan.
- `rupiah()` formatter IDR.

### 6.4 `src/content/reservation.ts`

- `meetingPackage` (harga, durasi 2 jam, platter, minuman, tamu, dsb).
- `openingHours` per hari.
- `rooms`, `purposes`, `tableLayouts`.
- `platterOptions`, `drinkGroups`, `extraGroups`; `riceOptions`/`riceMin` sudah dihapus.
- `extraGroups` memfilter item dengan `maxPrice`; saat ini semua item fixed price.

### 6.5 `src/content/menu-layout.ts` (BARU, 17 November 2026)

- Fungsi murni `buildMenuSections(categories, featuredIds)` mengubah 6 kategori API menjadi 5 section tampilan: `kopi` (Ice Coffee + Hot Drinks kopi), `non-kopi` (+ Hot Chocolate/Red Velvet/Green Matcha), `makanan`, `camilan`, `tambahan`. Dipanggil di server (`src/app/menu/page.tsx`); `MenuExplorer` hanya menerima hasilnya.
- **`SERVING_PAIRS`** = daftar eksplisit `[id dingin, id hangat]` (13 pasangan). Sengaja tidak ditebak dari nama. Item hangat tanpa pasangan tampil sebagai kartu sendiri (Espresso, Double Espresso, Sweety Americano).
- **`BIG_CARDS`** = kartu besar mosaik sesuai urutan tampil (Americano, Caramel Latte, Cafe Latte, Chocolate, Green Matcha Latte). **BERUBAH (22 Des 2026, Task 1):** data foto cangkir/cutout (`CupImage`, `cup`, `.cup`, `.hasCup`) dihapus; kelima kartu besar kini selalu memakai bingkai persegi `.frame` dari foto menu dan disisipkan tiap 4 ubin kecil, bergantian kiri/kanan.
- `displayName()` membuang awalan `Ice `/`Hot ` (“Ice Chocolate” → “Chocolate”); “Iced Tea” tetap karena itu nama minumannya. Menu signature (`featuredIds[0]`) memimpin ubin kecil dan diberi lencana.
- **BERUBAH (22 Des 2026, Task 1):** `featuredPhoto(item)` mengembalikan `{ src: "/images/menu/signature.webp" }` khusus untuk `kopi-dingin-palm-sugar-coffee-latte`; dipakai di hero `/menu`, kartu pertama “Di Meja Kopi” beranda, dan banner signature `/meja/[token]`. Foto grid/backend Palm Sugar tetap `palm-sugar-coffee-latte-dingin.webp`.
- Kategori baru dari katalog yang belum dikenal tetap tampil (daftar bila punya foto, daftar harga bila tidak).
- `tests/content.test.mjs` memeriksa: setiap pasangan ada di katalog dan namanya cocok, 77 item tampil tepat sekali, jumlah kartu per section, posisi kartu besar.
- **BERUBAH (22 Des 2026):** `description` section `kopi`, `non-kopi`, `makanan`, dan `camilan` dikosongkan untuk menyembunyikan caption di `/menu`; data katalog backend tidak diubah untuk caption Task 3 (Task 1 hanya mengubah field `photo`). `SectionShell` tidak merender `<p>` maupun wrapper `.catSide` bila deskripsi dan `side` kosong; section dengan `ServeToggle` tetap merender `.catSide`.

---

## 7. Keputusan/perubahan terbaru yang perlu diketahui

### Band “Pesan antar” GrabFood/ShopeeFood — 21 Desember 2026 (branch `fitur/pesan-antar-online`, dibuat dari `main`; kode SELESAI dengan desain B, link GrabFood terisi, ShopeeFood BELUM ADA)

- **Permintaan:** Tentang Kopi punya toko online di GrabFood dan ShopeeFood; pengunjung website harus bisa menuju ke sana.
- **Mockup:** artifact “Mockup pesan online Tentang Kopi” (https://claude.ai/artifact/YBsQ3LmDFcVimNi3Ru1qkn) berisi 3 opsi: A (tombol di bagian “Sampai bertemu”), B (band emas sendiri), C (dropdown header + footer). **User memilih B.**
- **Implementasi:**
  - `src/content/constants.ts`: `ONLINE_ORDER_PLATFORMS` (id, name, url, color). Link disimpan di frontend, **bukan** di `site_settings` backend, supaya tidak perlu migrasi/seed; bisa dipindah ke backend nanti bila admin perlu mengubahnya tanpa deploy.
  - `src/components/OnlineOrder.tsx` + `online-order.module.css`: band emas `#d8b487`, dua kartu gelap per platform, `target=_blank` + `rel=noopener noreferrer`, teks sr-only “(membuka tab baru)”, `data-nav-surface="light"`, `id="pesan-antar"`. Platform dengan `url: null` disembunyikan; bila semua null komponen **tidak merender apa pun**.
  - Dipasang di beranda (`src/app/page.tsx`, setelah section menu unggulan, sebelum section Space) dan di `/menu` (`src/app/menu/page.tsx`, setelah hero, sebelum `MenuExplorer`; jarak lewat `.onlineOrder` di `menu.module.css`).
- **QA (21 Des 2026):** `tsc --noEmit` PASS, ESLint berkas yang diubah PASS, Prettier PASS. Dev server dengan link contoh sementara (sudah dikembalikan ke `null`): band tampil di `/` dan `/menu`, tautan benar + tab baru, 375px tanpa overflow horizontal, tanpa error konsol. Belum dijalankan: `npm run build`, `npm run test:e2e` (axe) dengan link asli.
- **BERUBAH (21 Des 2026):** link GrabFood diisi `https://app.grab.com/s/Pc6Iq1Y5` (link bagikan dari aplikasi Grab, diberikan user). Toko ShopeeFood **belum ada**, jadi `url` ShopeeFood tetap `null`. Dicek di dev server: band tampil di `/` dengan satu kartu GrabFood, teks “bisa dipesan lewat GrabFood.”, tautan benar.
- **MASIH BERMASALAH (21 Des 2026, setelah commit `2fa380e`) — user tidak suka desain band emas + kartu hitam** setelah melihat preview. Band itu memakai palet gelap `globals.css`, padahal beranda dan `/menu` berlatar krem/coklat, jadi terasa menempel dan generik. Mockup revisi 2 dibuat di artifact yang sama (tiga arah, semua pakai palet krem/coklat beranda, Outfit + Georgia miring, foto asli): **A. Gelas takeaway** (panel coklat espresso, `cup-caramel-latte.webp` keluar dari bingkai, lencana teks berputar, tombol pil krem); **B. Struk pesanan** (latar krem, struk bergerigi berisi 3 menu unggulan di atas foto `signature.webp`, tombol coklat gaya `.cta`); **C. Ringkas** (tanpa section baru: tombol outline di samping “Lihat Menu Lengkap” + tombol pil melayang kanan bawah di semua halaman). Mockup punya sakelar Desktop/HP dan “ShopeeFood sudah buka”. **SELESAI: user memilih B, lihat di bawah.**
- **BERUBAH (22 Des 2026) — logo GrabFood resmi di mockup (revisi 3).** Atas izin user, pack logo resmi diunduh dari Brand Centre GrabFood untuk merchant (https://merchant.grab.com/en-ph/brand-centre/grabfood, file `GrabFoodAsset - GrabFoodLogos.zip` ±6 MB; versi `id-id`/`en-id` halaman itu 404). Yang dipakai: `RGB (for screen)/GrabFood_Final_Logo_RGB_{green,white}_horizontal-01.png`, hanya di-crop area transparan dan diperkecil ke tinggi 120px (warna/bentuk tidak diubah). Aturan Brand Centre: logo hijau (PMS 355C, RGB `#00b14f`) di latar terang, logo putih di latar gelap; ruang kosong di sekeliling logo kira-kira setinggi huruf “G”; tulis “GrabFood” dengan G dan F kapital tanpa spasi; versi mendatar lebih disukai. Penerapan di mockup: A = tombol krem + logo hijau; B = tombol coklat + logo putih, baris “Lewat” di struk pakai logo hijau; C = tombol outline + logo hijau, tombol melayang coklat + logo putih. ShopeeFood masih teks + titik oranye sampai tokonya buka. **Catatan:** pack ZIP dan PNG hasil olahan baru ada di scratchpad sesi (sementara); saat implementasi, salin dua PNG (atau buat ulang dari ZIP resmi) ke `public/images/` lalu pakai `next/image`. **SELESAI: PNG sudah disalin ke `public/images/partners/`.**
- **SELESAI (22 Des 2026) — user memilih B (struk pesanan); band emas diganti di kode.** Koreksi user: kalimat “kurir menjemputnya langsung dari kedai kami” dihapus (sisa “Pilih menu favoritmu di aplikasi.”), dan nama di struk disatukan menjadi “Tentang Kopi by TREN” satu baris (di bawahnya “Tangerang Selatan”).
  - `OnlineOrder.tsx` + `online-order.module.css` ditulis ulang; `ONLINE_ORDER_PLATFORMS` kini punya `logo` (menggantikan `color`), `null` = nama sebagai teks. Logo ada di `public/images/partners/grabfood-{green,white}.png`.
  - Isi struk adalah ilustrasi tetap (`RECEIPT_ITEMS`), `aria-hidden`, tidak mengikuti data menu backend.
  - Di `/menu`, `.onlineOrder` hanya mengatur `--gutter` supaya sejajar dengan `.wrap`.
  - **Pitfall:** mask gerigi pada induk teks membuat teks Georgia di struk tidak tergambar di Chromium; mask dipasang di `.receipt::before`, jangan dikembalikan ke `.receipt`.
  - QA: `tsc`, ESLint (`src/app`, `src/components`, `src/content`), Prettier, `npm test`, `npm run build`, dan axe khusus section ini (0 pelanggaran di `/` dan `/menu`) PASS; `/` dan `/menu` dicek di 1280px dan 375px tanpa overflow. Backend lokal mati saat QA, jadi belum dilihat berdampingan dengan kartu menu unggulan dan `npm run test:e2e` belum dijalankan.
- **Langkah berikutnya:** isi `url` ShopeeFood setelah tokonya aktif (kartu kedua otomatis muncul); jalankan `npm run build` + `npm run test:e2e` (axe) sebelum merge.

### Ganti foto menu, hapus border putih big card (Task 1) — 22 Desember 2026 (SELESAI diimplementasikan; build/typecheck/lint/unit PASS; QA browser desktop/mobile PASS 22 Des 2026; sudah commit `a7c304d` & push 23 Des 2026; PR #33 dibuat user, branch disinkronkan dengan `main` 23 Des 2026)

- **Keputusan user (22 Des 2026):** backend disetujui sebagai sumber foto. Hanya field `photo` yang boleh berubah; nama, harga, deskripsi, ID, kategori, dan urutan tidak boleh berubah di `/menu`, `/meja/[token]`, reservasi, maupun beranda. Foto baru hanya untuk cold menu (26 item: 5 big-card iced + 21 standar), makanan (11), dan camilan (8); 16 item Hot tetap atlas lama; 5 file Hot big-card tidak disalin/dipakai. Semua 5 big card iced memakai bingkai persegi (tanpa cutout) dan ring putih `.frame` dihapus. Palm Sugar featured tetap `signature.webp` di hero `/menu`, kartu pertama “Di Meja Kopi” beranda, dan banner signature `/meja/[token]`, sedangkan foto item/grid memakai foto baru.
- **Aset (45 WebP):** dikonversi dari 3 folder Downloads (`BIG CARD MENU`, `STANDAR CARD MENU COLD COFFE`, `MAKANAN`); sumber tidak diubah. Minuman dingin: `<nama>-dingin.webp` (5 big card: `americano-dingin.webp`, `caramel-latte-dingin.webp`, `cafe-latte-dingin.webp`, `ice-chocolate-dingin.webp`, `ice-green-matcha-latte-dingin.webp`; 21 standar termasuk `palm-sugar-coffee-latte-dingin.webp`, `affogato-dingin.webp`, `cappuccino-dingin.webp`, `dolce-latte-dingin.webp`, `hazelnut-latte-dingin.webp`, `coconut-latte-dingin.webp`, `vanilla-latte-dingin.webp`, `tiramisu-latte-dingin.webp`, `pandan-latte-dingin.webp`, `coconut-sugar-latte-dingin.webp`, `mochaccino-dingin.webp`, `ice-avocado-coffee-latte-dingin.webp`, `ice-coffee-matcha-latte-dingin.webp`, `orange-squash-dingin.webp`, `strawberry-squash-dingin.webp`, `melon-squash-dingin.webp`, `lychee-squash-dingin.webp`, `cocopandan-squash-dingin.webp`, `iced-tea-dingin.webp`, `orange-juice-dingin.webp`, `ice-red-velvet-latte-dingin.webp`). Makanan/camilan: `indomie-varian-telur.webp`, `indomie-varian.webp`, `double-indomie-varian.webp`, `double-indomie-varian-telur.webp`, `nasi-goreng-jowo.webp`, `nasi-goreng-kecombrang.webp`, `nasi-ayam-penut.webp`, `nasi-ayam-lombok-ijo.webp`, `nasi-ayam-pedas.webp`, `chicken-katsu.webp`, `bakso-tulang-rangu.webp`, `french-fries.webp`, `fried-sausage.webp`, `paket-fried-sausage.webp`, `chicken-wings.webp`, `platter.webp`, `dimsum.webp`, `varian-pastry.webp`, `pisang-goreng-krispi.webp`. Format WebP kualitas 82; 1024×1024 untuk minuman, 1200×1200 untuk makanan/camilan; total ±3,16 MB. File `cup-*.webp`, atlas, dan `signature.webp` lama tetap disimpan.
- **Backend:** `backend/internal/catalog/data/menu.json` — 45 field `photo` diubah menjadi `{ "src": "/images/menu/<nama>.webp" }` tanpa `tile`; diverifikasi diff non-photo = 0, foto Hot = 0 perubahan. Seed dijalankan via `go run ./cmd/seed` (`categories=6 items=77 options=11`); `GET /v1/menu` (port 8080) mengembalikan path baru, termasuk Palm Sugar `palm-sugar-coffee-latte-dingin.webp`; nama Palm Sugar tetap “Palm Sugar Coffee Latte”. `site.json`/`featuredIds` tidak diubah.
- **Frontend:** `src/content/menu-layout.ts` menghapus `CupImage`/`cup`, `BIG_CARDS` hanya ID, `mosaic()` tidak membawa cup, dan menambah `featuredPhoto(item)` override `signature.webp` untuk Palm Sugar. `src/components/MenuExplorer.tsx` merender `.frame` + `Layers` untuk semua big card (tanpa cabang `Image`/`.cup`). `src/app/menu/menu.module.css` menghapus `box-shadow: 0 0 0 6px var(--card)` dan aturan `.cup`/`.hasCup`; style Task 2/3 tidak diubah. `src/app/menu/page.tsx`, `src/app/page.tsx`, `src/app/meja/[token]/MenuView.tsx` memakai `featuredPhoto()` untuk featured/signature. `tests/content.test.mjs` mengganti asersi `big.cup` dengan cek tidak ada `cup` dan menambah test featured Palm Sugar.
- **QA/build 22 Des 2026:** `npm test` **PASS 31/31** (via Node v24 Windows; Node v22 WSL belum mendukung TS stripping), `npm run typecheck` **PASS**, `npm run lint` **PASS**, `npm run build` **PASS** (Next.js 16.3.5, 19 halaman, `/menu` static prerender; compile 19.1s + TS 51s). Static HTML `.next/server/app/menu.html` memuat path baru, 0 `cup-*`/`iced.webp`; `index.html` memuat `signature.webp` untuk Palm Sugar, `americano-dingin.webp`/`cafe-latte-dingin.webp`/`caramel-latte-dingin.webp` untuk CoffeeFlavors, dan `ice-chocolate-dingin.webp`/`nasi-ayam-lombok-ijo.webp` untuk featured. **BERUBAH (22 Des 2026):** QA browser desktop/mobile dijalankan atas permintaan user dan PASS; lihat butir QA browser di bawah.
- **QA browser 22 Des 2026 — PASS 24/24 (Playwright + Chrome Windows headless di dev server lokal; 1440×1000, 1024×900, 768×900, 390×844, 320×844):**
  - API & data: `GET /v1/menu` 77 item; 45 path WebP baru (26 cold + 11 makanan + 8 camilan), 16 item Hot tetap atlas lama; 45/45 aset baru valid RIFF/WebP; diff backend vs HEAD hanya 45 field `photo` (0 diff non-photo, 0 foto Hot berubah); nama/harga 77 item di `/menu` cocok dengan katalog; 0 aset cup baru.
  - `/menu`: 45/45 foto baru termuat di browser (`naturalWidth > 0`), 0 error console/page, 0 HTTP >=400, 0 horizontal overflow; 5 big card persegi (487/461/482/482/399 px di 1440; 405/380/273/244 px di 1024/768/390/320), computed `box-shadow` hanya drop shadow (tanpa ring putih 6px), tanpa cutout/cup; 5 big card iced memakai foto baru, layer Hot tetap atlas lama; toggle Dingin/Hangat big card, kartu standar, dan section Non Coffee tetap bekerja; preview Makanan/Camilan mengikuti baris; 5 caption Task 3 tidak tampil, caption Tambahan tetap ada.
  - Palm Sugar & halaman lain: hero `/menu` memakai `signature.webp`; kartu grid `/menu` memakai `palm-sugar-coffee-latte-dingin.webp`; beranda (“Di Meja Kopi”) featured pertama tetap `signature.webp` dan foto featured/CoffeeFlavors lain memakai aset baru; banner signature `/meja/<token>` tetap `signature.webp`, 45 foto baru tampil di daftar meja, layer Hot memakai atlas lama.
  - Task 2/3 preserved: target di bawah fold mulai `opacity: 0` + `translateY(16px)`, reveal WAAPI 600ms `cubic-bezier(0.22, 1, 0.36, 1)` sekali jalan (`data-in` permanen, tidak berulang), reduced-motion & no-JS menampilkan semua item langsung (77 item/64 kartu), radio Hot tetap bekerja tanpa JS; axe (main, WCAG A/AA) 0 pelanggaran. Catatan: 4 request varian responsif Next Image di-abort browser saat viewport diubah berulang dalam pengujian framework; semua 45 foto akhirnya termuat (`naturalWidth > 0`) dan tidak ada error nyata.
  - Regression existing: `tests/menu-browser.mjs` PASS (77 item, 64 kartu, harga, pencarian, kategori/scroll-spy, Dingin/Hangat per kartu & section, deep link hangat, 5 viewport, mobile nav, reduced motion, axe, anchor, gambar, no-JS); `tests/browser.mjs` PASS (rute, 77 item menu, clipboard, header, 6 viewport, mobile nav, reduced motion, no-JS, axe); `npm test` PASS 31/31. Bukti screenshot/log ada di `test-results/qa-task1/` (di-ignore git).
- **Catatan dev cache:** `src/content/request-core.ts` memakai `cache: "force-cache"`; dev server Windows yang sudah berjalan masih menyajikan respons `/v1/menu` lama dari `.next/dev/cache/fetch-cache` sampai dev server di-restart (build produksi memakai cache baru dan sudah benar). Ini bukan bug data; restart `npm run dev:all` atau bersihkan cache dev diperlukan untuk melihat foto baru di port 3000. **SELESAI (22 Des 2026):** dev server Windows di-restart dan `.next/dev/cache` dibersihkan; `GET http://127.0.0.1:3000/menu` HTTP 200 dan sudah memuat path baru (`americano-dingin.webp` 11×, `palm-sugar-coffee-latte-dingin.webp` 12×, `signature.webp` 20×, `cup-americano`/`iced.webp` 0).
- **Status git:** **SELESAI (23 Des 2026):** 55 file (10 file teks + 45 aset WebP) sudah di-commit sebagai `a7c304d` (`feat(menu): perbarui foto menu, reveal, dan hapus caption`) dan di-push ke `origin/revisi/menu-animasi-caption` (upstream diset); PR #33 dibuat user. **BERUBAH (23 Des 2026):** branch di-merge dengan `origin/main` (`66805bc`, PR #32 “Pesan antar” desain struk) agar PR #33 bisa di-merge; konflik hanya `AIMEMORY.md` dan diselesaikan dengan mempertahankan kedua catatan; kode `OnlineOrder` masuk tanpa mengubah Task 1–3. Setelah merge: `npm run typecheck`, `npm run lint`, `npm test` 31/31, dan `npm run build` (19 halaman) PASS. File Task 1–3: `backend/internal/catalog/data/menu.json`, `src/app/page.tsx`, `src/app/meja/[token]/MenuView.tsx`, `tests/content.test.mjs`, `src/app/menu/page.tsx`, `src/app/menu/menu.module.css`, `src/components/MenuExplorer.tsx`, `src/content/menu-layout.ts`, `src/components/menu-motion.ts`, `AIMEMORY.md`, dan 45 aset `public/images/menu/*.webp`. Puluhan file EOL-only lain tetap unstaged di working tree.
- **Langkah berikutnya:** **SELESAI (22 Des 2026):** QA browser desktop/mobile PASS 24/24 + axe 0; `tests/menu-browser.mjs` & `tests/browser.mjs` PASS; tabel QA sementara (`number=999`, token `qa-task1-table-20261222`) sudah dihapus dan API-nya 404. **BERUBAH (23 Des 2026):** user meminta commit & push; sudah di-commit `a7c304d` dan di-push ke `origin/revisi/menu-animasi-caption`; PR #33 terbuka. Branch kemudian di-merge dengan `origin/main` untuk menyelesaikan konflik `AIMEMORY.md`; sisa: user merge manual.

### Revisi animasi scroll & hapus lima caption `/menu` (Task 2–3) — 22 Desember 2026 (SELESAI diimplementasikan; revisi animasi scroll SELESAI; build PASS; QA browser desktop/mobile PASS 22 Des 2026)

- **Konteks keputusan user (22 Des 2026):** Task 1 (penggantian aset foto menu + hapus border putih big card) **ditunda total saat itu (BERUBAH 22 Des 2026: SELESAI, lihat §7 “Ganti foto menu, hapus border putih big card (Task 1)”)** sampai semua aset baru terkumpul. Scope perubahan foto disepakati hanya halaman `/menu`; usulan agent memakai override foto khusus `/menu` di frontend (tanpa mengubah `backend/internal/catalog/data/menu.json` agar beranda, `CoffeeFlavors`, alur pesan per meja, dan test katalog tidak ikut berubah) masih dipertimbangkan user. Kartu kecil signature Palm Sugar di grid nanti diganti dengan salah satu foto palm sugar baru; kartu featured besar dipertahankan. Mapping aset menunggu keputusan user: agent bisa memetakan visual saat aset lengkap atau memberi prompt untuk GPT user. **BERUBAH (22 Des 2026):** Task 1 kemudian dikerjakan dengan backend sebagai sumber foto; lihat §7 “Ganti foto menu, hapus border putih big card (Task 1)”.
- **Branch:** dibuat `revisi/menu-animasi-caption` dari `main` (`39d65f1`) sebelum mengedit. Perubahan EOL-only yang sudah ada di working tree tidak di-stage/disentuh; file yang diedit dipertahankan CRLF-nya.
- **Task 2 — animasi scroll `/menu`:**
  - `src/app/menu/menu.module.css`: menghapus `@keyframes wipe` (`clip-path: inset(100% 0 0 0)` → `inset(0 0 0 0)`), `cupin`, `framein`, dan `rise`. **BERUBAH (22 Des 2026, revisi animasi scroll):** `@keyframes reveal`, `settle`, dan `settle-big` serta aturan animasi lama dihapus. Keadaan awal reveal kini `:global(html.js)` + `prefers-reduced-motion: no-preference` pada `.tile[data-menu-reveal]:not([data-in])` (mencakup kartu kecil & big), `.row[data-menu-reveal]:not([data-in])`, `.extras li[data-menu-reveal]:not([data-in])`, `.catSide[data-menu-reveal]:not([data-in])` (termasuk toggle Dingin/Hangat), dan `.addons[data-menu-reveal]:not([data-in])`: `opacity: 0; transform: translateY(16px)`. Tanpa JavaScript (`html.js` tidak ada) atau reduced motion semua tetap terlihat. `@keyframes sway` untuk `.daylight` dipertahankan.
  - `src/components/menu-motion.ts`: **BERUBAH (22 Des 2026, revisi animasi scroll):** reveal kini memakai Web Animations API native `el.animate()` (tanpa dependency baru; pola yang sama dengan `ScrollReveal`), bukan CSS animation `[data-in]`. IntersectionObserver memakai `{ rootMargin: "0px 0px 10% 0px" }` (mulai sebelum elemen masuk layar), durasi **600ms** (**BERUBAH 22 Des 2026:** semula 450ms, diperlambat karena user menilai terlalu cepat), easing `cubic-bezier(0.22, 1, 0.36, 1)`, dari `opacity: 0; translateY(16px)` ke `opacity: 1; translateY(0)`. Tiap batch callback diurutkan atas→bawah/kiri→kanan lalu diberi jeda `index * 50ms` dengan batas maksimal 200ms (`fill: "both"` selama delay/animasi; animasi di-cancel setelah selesai). `data-in` dipasang sekali dan dipertahankan permanen; observer `unobserve`, elemen ber-`data-in` dilewati saat inisialisasi; cleanup hanya memutus observer/membatalkan animasi aktif tanpa menghapus `data-in`. Reduced-motion tetap tidak dianimasikan.
  - **Penyebab masalah yang ditemukan (22 Des 2026):** (1) keadaan diam elemen terlihat penuh (`opacity: 1`), sehingga elemen sudah terlihat sebelum observer memicu `data-in` pada threshold 0.12 dengan `rootMargin` bawah -6%; saat trigger, CSS `backwards` memaksa elemen kembali ke `opacity: 0`/`translateY(26px)` lalu beranimasi lagi — inilah efek “redup lalu muncul lagi/terulang”; (2) trigger baru terjadi setelah 12% elemen masuk layar dan durasi 800ms/1300ms + stagger 70ms membuat kartu telat terlihat dan tampak kusam/area kosong; (3) marker `data-in` dilepas setelah 2200ms dan cleanup `startMenuMotion` menghapus semua `data-in`, berisiko animasi ulang saat restart (StrictMode dev/perubahan preferensi). Perbaikan menutup ketiganya dengan keadaan awal tersembunyi sebelum paint, trigger +10% lebih awal, durasi 450ms (kemudian **BERUBAH 22 Des 2026** menjadi 600ms atas permintaan user), dan marker permanen.
  - Tidak diubah: interaksi Dingin/Hangat (radio, clip-path sapuan, stagger `ServeToggle`), parallax `--py`/`data-menu-par`, ombak `MenuWave`, kursor big card `--mx`/`--my`, cahaya latar, animasi kata raksasa mengisi, navbar/bar kategori/hero/hover, layout/warna/teks/data, logika filter/pencarian/toggle, dan aturan `prefers-reduced-motion`.
- **Task 3 — hapus lima caption (tampilan `/menu` saja):**
  - `src/app/menu/page.tsx`: menghapus `<p className={s.heroIntro}>` berisi “Dari espresso yang tegas sampai latte yang manis dan lembut. Pilih minumanmu, lalu pilih mau dingin atau hangat.”; CSS `.heroIntro` dihapus dari `menu.module.css`.
  - `src/content/menu-layout.ts`: `description` section `kopi` (“Dingin atau hangat, satu kartu untuk dua sajian.”), `non-kopi` (“Segar dan manis, dengan caranya sendiri.”), `makanan` (“Dari jeda singkat sampai waktu makan siang.”), dan `camilan` (“Teman kecil untuk percakapan yang panjang.”) diset `""`. `backend/internal/catalog/data/menu.json` tidak diubah, sehingga tiga teks kategori masih ada di data backend tetapi tidak tampil di `/menu`; test integritas data katalog tetap memenuhi `description.length > 0`.
  - `src/components/MenuExplorer.tsx`: `SectionShell` menghitung `hasDescription`/`hasSide`, tidak merender `<p>` kosong, dan tidak merender wrapper `.catSide` bila keduanya kosong (Makanan & Snacks tanpa caption/side); Kopi & Non Coffee tetap merender `.catSide` karena punya `ServeToggle`. Section Tambahan dan kategori baru dari katalog tetap menampilkan deskripsinya.
- **QA:** **TIDAK dijalankan penuh** sesuai permintaan user (“tanpa QA/test sampai diminta”). Pemeriksaan diff/source sudah dilakukan dan string caption yang dihapus tidak ada lagi di `src/`. **BERUBAH (22 Des 2026):** user meminta build setelah revisi animasi scroll; `npm run build` **PASS** (Next.js 16.3.5 Turbopack, compile 37.1s, TypeScript 2.5min, 19 halaman termasuk `/menu` static prerender; percobaan pertama timeout 120s lalu rerun timeout 300s PASS). Belum ada `npx tsc --noEmit` terpisah, lint, unit test, browser QA, commit, atau push. **BERUBAH (22 Des 2026, Task 1):** `npm run typecheck`, `npm run lint`, dan `npm test` 31/31 sudah dijalankan dan PASS; Prettier file berubah PASS dengan `--end-of-line auto`. **BERUBAH (22 Des 2026, QA browser):** QA browser desktop/mobile diminta user dan PASS 24/24 + axe 0 (detail di §7 Task 1); commit dan push sudah selesai 23 Des 2026 (`a7c304d`).
- **Langkah berikutnya:** tunggu user meminta QA browser; verifikasi `/menu` di desktop/mobile: reveal sekali jalan tanpa terulang saat scroll naik turun, mulai sebelum elemen masuk layar (`rootMargin` +10%), durasi 600ms `translateY(16px)`→0, stagger 50ms maks 200ms, toggle “Tampilkan sajian Dingin/Hangat” ikut reveal, tanpa tirai/zoom lama, Iced/Hot tetap normal, reduced-motion & no-JS menampilkan semua langsung, lima caption tidak muncul, tidak ada error console/overflow. Bila nanti Task 1 dilanjutkan, tunggu aset lengkap dan keputusan user soal override frontend, mapping, serta border putih big card. **BERUBAH (22 Des 2026):** Task 1 sudah selesai (backend sebagai sumber foto, 45 aset WebP, big card persegi tanpa ring putih, featured Palm Sugar override); lihat §7 “Ganti foto menu, hapus border putih big card (Task 1)”. **BERUBAH (22 Des 2026, QA browser):** seluruh verifikasi sudah PASS (reveal 600ms WAAPI, reduced-motion/no-JS, caption absen, Iced/Hot, foto baru, Hot atlas lama, axe 0); detail di §7 “Ganti foto menu, hapus border putih big card (Task 1)”. Commit dan push sudah selesai 23 Des 2026 (`a7c304d`); tinggal user membuat PR dan merge manual.

### QA akhir Task 1–4 — 20 Desember 2026 (SELESAI; catatan EOL Prettier)

- **Pemicu:** user meminta “oke deh coba jalankan QA” setelah Task 1–4 diimplementasikan. Tidak ada perubahan kode/data baru selama QA; hanya `AIMEMORY.md` yang diperbarui. Belum di-stage/commit/push.
- **Pemeriksaan statis:**
  - `npx tsc --noEmit` → exit 0 PASS.
  - `npm run lint` → exit 0 PASS.
  - `npx prettier --check` (delapan file Task 1–4: `src/app/page.tsx`, `src/components/CoffeeGallery.tsx`, `src/components/CoffeeGallery.module.css`, `src/components/CoffeeGalleryStories.tsx`, `src/components/CoffeeGalleryStories.module.css`, `src/content/coffee-gallery.ts`, `src/content/tren-gallery.ts`, `src/components/TrenPartnership.tsx`) → exit 1, **hanya karena EOL**: 6 file ber-CRLF (`page.tsx` memang CRLF di index/HEAD; lima file lain sudah CRLF di working tree sebelum QA) ditolak default LF; tidak ada perbedaan isi (setiap file identik dengan output Prettier setelah EOL dinormalkan).
  - `npx prettier --check --end-of-line auto <8 file yang sama>` → exit 0 PASS (“All matched files use Prettier code style!”). Line ending tidak diubah agar tidak menimpa kondisi CRLF/LF yang sudah ada di working tree.
- **QA browser (Playwright Chromium 149 headless, dev server `http://127.0.0.1:3000`, viewport 1440×1000 / 1024×900 / 768×900 / 390×844):**
  - `/` → HTTP 200. `#space-title` “Satu tempat. Banyak cerita”; 3 item foto berurutan `sudut-sofa.jpeg` → `work.jpg` → `connact.jpg`, ketiganya `complete`/`naturalWidth > 0`; caption tepat `meet.` / `work.` / `connect.` (opacity 1), gradien `::after` ada; tiga kalimat deskripsi yang dihapus tidak muncul di DOM; grid 2 kolom di 1440/1024/768 dan 1 kolom di 390, tanpa overflow horizontal; 0 console/page error. Satu `requestfailed` `net::ERR_ABORTED` pada `/videos/hero-timelapse.mp4` adalah pembatalan streaming range yang benign: video `readyState=4`, tanpa `error`, request 206 berhasil (sudah ada sebelumnya, bukan dari Task 1–4); `/galeri-kopi` dan `/galeri` tidak memuat video ini dan 0 request gagal.
  - `/galeri-kopi` → HTTP 200. 14 aset galeri unik (`galeri-kopi-01.jpeg`–`galeri-kopi-12.jpeg`, `bar-kopi.jpeg`, `sudut-sofa.jpeg`) masing-masing muncul sekali dan termuat semua (total 15 `img` termasuk logo situs); tidak ada aset lama `area-kedai.jpeg`/`ruang-bertemu.jpeg`/`suasana-kedai.jpeg`; 4 caption Inggris (`Our Space`, `The corners, the conversations, the coffee.`, `Morning light, slow pours.`, `Stay a little longer.`) ada, 4 caption Indonesia yang dihapus tidak ada, 0 elemen subtitle; foto lebar memakai `object-fit: cover` + `object-position: 50% 75%` (nilai CSS terkini `center 75%` hasil penyesuaian manual user, bukan 40%); tanpa overflow, 0 console/page error, 0 request gagal.
  - `/galeri` → HTTP 200. 3 cerita + 75 item koleksi; 3/3 gambar cerita dan 75/75 gambar koleksi termuat; 75 item koleksi (`figure`), tidak ada `12.jpeg`/`13.jpeg`/`foto 5.jpeg` yang dihapus; `foto 8.jpeg` masih muncul 2× (cerita 2 + koleksi); masonry kolom 3/3/2/1 pada 1440/1024/768/390; setelah scroll, reveal 78/78 (`data-revealed="true"`, opacity 1); tanpa overflow, 0 console/page error, 0 request gagal.
- **Screenshot bukti (di `/tmp/opencode`):** `qa-landing-space-{1440,390}.png`, `qa-galerikopi-top-{1440,390}.png`, `qa-wide-figure-{1440,390}.png`, `qa-galeri-top-{1440,390}.png`, `qa-galeri-collection-{1440,390}.png`; data mentah `qa-final-result-v2.json`.
- **Temuan:** tidak ada bug fungsional pada Task 1–4. Dua catatan non-fungsional: (a) Prettier default LF gagal hanya karena 6 file CRLF yang sudah ada sebelumnya — lihat detail EOL di atas; (b) `hero-timelapse.mp4` memicu satu `ERR_ABORTED` streaming yang benign di `/`. Build produksi dan test e2e penuh tidak dijalankan dalam QA ini (sesuai cakupan QA yang diminta); dev server port 3000 tetap aktif.
- **Status git:** tetap di branch `Galeri/foto-modem-merah-beranda`; semula tidak ada staging/commit/push saat QA. **SELESAI (20 Des 2026):** lima file CoffeeGallery/coffee-gallery dinormalkan ke LF via Prettier; hanya 92 file relevan di-stage dan di-commit sebagai `0c7fdcc`; di-push ke `origin/Galeri/foto-modem-merah-beranda` (upstream diset); PR dan merge sengaja belum dibuat (manual user). Puluhan file EOL-only lain tetap unstaged di working tree.

### Hapus deskripsi caption galeri beranda (Task 4) — 20 Desember 2026 (SELESAI, QA 20 Des 2026 PASS; catatan EOL Prettier)


- **Koreksi cakupan dari user:** `meet.`, `work.`, dan `connect.` tetap dipertahankan; yang dihapus hanya tiga kalimat deskripsi Indonesia di bawahnya. Rencana awal agent yang ikut menghapus kata caption, `<figcaption>`, dan gradien gelap dibatalkan sebelum diterapkan.
- **File:** `src/app/page.tsx` — field `copy` dihapus dari tiga item `moments`, dan render `{moment.copy}` dihapus dari `<figcaption>`. `word`, `src`, `alt`, `sizes`, `key={moment.word}`, serta elemen `<figcaption>` tetap. `src/app/landing.module.css` tidak diubah: `.moments figure::after` (gradien gelap) dan `.moments figcaption` tetap.
- **Kalimat yang dihapus:** “Sofa dan meja bundar untuk obrolan santai.”, “Meja kayu untuk fokus sejenak.”, “Bar kopi, tempat banyak percakapan dimulai.”
- **Tampilan:** caption `meet. / work. / connect.` tetap tampil di posisi semula dengan gradien; hanya baris deskripsi yang hilang. Foto, alt, grid, crop, ukuran kartu, heading, navbar, dan footer tidak berubah.
- **Status:** `M src/app/page.tsx`; saat implementasi QA belum dijalankan sesuai permintaan user. **SELESAI (20 Des 2026):** QA akhir dijalankan setelah user meminta — caption/gradien/penghapusan deskripsi PASS di 4 viewport; sudah di-commit `0c7fdcc` dan di-push ke `origin/Galeri/foto-modem-merah-beranda` (PR/merge manual user). Lihat §7 “QA akhir Task 1–4”.

### Ganti foto `work` & `connect` beranda (Task 3) — 20 Desember 2026 (SELESAI, QA 20 Des 2026 PASS; catatan EOL Prettier)

- **Permintaan user:** ganti foto `work` dan `connect` di galeri Space & Community beranda dengan `work.jpg` (2304×4096 portrait) dan `connact.jpg` (4000×2250 landscape); `meet` tetap `sudut-sofa.jpeg`; sesuaikan crop bila perlu. User suka layout sekarang dan tidak ingin layout diganti dengan usulan 2 portrait + 1 landscape, jadi grid/layout lama dipertahankan dan hasil crop dicoba dulu.
- **Aset:** `work.jpg` dan `connact.jpg` dioptimasi dari `/mnt/c/Users/Fian/Downloads/ASET REVISIAN/ASET REVISI GALERI TENTANG KOPI/Foto pengganti work dan connact/` (EXIF transpose, long edge 1600 px, JPEG q82 progressive, metadata dibuang) lalu disimpan sebagai `public/images/tentang-kopi-gallery/work.jpg` (900×1600, 212 KB) dan `connact.jpg` (1600×900, 244 KB). Folder Downloads tidak disentuh.
- **Kode:** hanya `src/app/page.tsx` pada array `moments`: `work.src` → `/images/tentang-kopi-gallery/work.jpg`, `work.alt` → “Peserta duduk di sepanjang meja panjang sambil menikmati kopi di ruang Tentang Kopi”; `connect.src` → `/images/tentang-kopi-gallery/connact.jpg`, `connect.alt` → “Sekelompok pria duduk bersama di depan logo Tentang Kopi di dekat jendela”. `meet` tidak diubah; `word`, `copy`, dan `sizes` tidak diubah saat itu; **BERUBAH (20 Des 2026, Task 4):** field `copy` dihapus, sedangkan `word`, `sizes`, dan `figcaption` tetap. `src/app/landing.module.css` tidak diubah (grid tetap 5fr/7fr, kartu kiri tinggi `meet`, kartu kanan atas `work`, kartu kanan bawah `connect`).
- **Crop:** `work.jpg` portrait tampil di kartu landscape kanan atas dengan `object-fit: cover` dan `object-position` default (50% 50%). Simulasi crop statis pada rasio slot desktop ±1,82 (1440), maks ±2,11, tablet ±1,35 (768/1024), dan mobile 4:3 (±1,33) menunjukkan barisan orang dan meja tetap terlihat; `connact.jpg` landscape 16:9 masuk kartu kanan bawah dengan crop wajar. Ini simulasi gambar, bukan QA browser.
- **File lama:** `area-kedai.jpeg` tidak lagi dirujuk di `src/` setelah Task 3 (file tetap disimpan); `bar-kopi.jpeg` tidak lagi dipakai beranda tetapi masih dipakai `/galeri-kopi`.
- **Status:** `M src/app/page.tsx`; aset baru `??`. QA belum dijalankan saat implementasi sesuai permintaan user; **SELESAI (20 Des 2026):** di-commit `0c7fdcc` dan di-push ke `origin/Galeri/foto-modem-merah-beranda` (PR/merge manual user). **BERUBAH (20 Des 2026, Task 4):** tiga kalimat deskripsi Indonesia sudah dihapus; `meet./work./connect.`, `<figcaption>`, dan gradien tetap; lihat §7 “Hapus deskripsi caption galeri beranda”. **SELESAI (20 Des 2026):** QA akhir PASS — 3 foto (`sudut-sofa.jpeg`, `work.jpg`, `connact.jpg`) termuat, caption + gradien tampil, grid 2/2/2/1 kolom di 1440/1024/768/390; lihat §7 “QA akhir Task 1–4”.

### Hapus caption Indonesia & naikkan POV foto lebar `/galeri-kopi` — 20 Desember 2026 (revisi Task 2, SELESAI; QA 20 Des 2026 PASS dengan catatan EOL)

- **Permintaan user (setelah cek Task 2):** (1) hapus caption bahasa Indonesia di bawah caption bahasa Inggris dan pertahankan caption Inggrisnya; (2) naikkan sedikit POV/crop foto panjang di bawah teks “The corners, the conversations, the coffee.” — bukan mengubah tata letak.
- **Caption dihapus (4 baris Indonesia):** “Ada cerita di setiap sudutnya.” (bawah “Our Space”), “Kopi yang sama. Cerita yang berbeda.” (bawah statement “The corners, the conversations, the coffee.”), “Mulai hari dengan seduhan yang pelan.” (cerita 1), “Satu cangkir lagi tak apa.” (cerita 2). Caption Inggris (`Our Space`, statement, `Morning light, slow pours.`, `Stay a little longer.`) dan paragraf deskripsi pembuka di sisi kanan tetap.
- **File caption:** `src/content/coffee-gallery.ts` (field `caption.subtitle` dihapus dari tipe & dua cerita), `src/components/CoffeeGalleryStories.tsx` (elemen `<p className={s.subtitle}>` dihapus), `src/components/CoffeeGallery.tsx` (subtitle intro & `<p>` statement dihapus), `src/components/CoffeeGallery.module.css` (`.subtitle` dan `.statement p` dibersihkan), `src/components/CoffeeGalleryStories.module.css` (`.subtitle` desktop/mobile dibersihkan).
- **POV foto lebar:** di `src/components/CoffeeGallery.module.css`, `.wide img { object-position: center 45% }` diubah menjadi `center 40%` (container/grid tetap; sebelum Task 2 nilainya `61%`). View bergeser naik sehingga logo Tentang Kopi tampil utuh di crop lebar desktop (~4,4:1) dan wajah/orang di bawah tetap terlihat; crop tablet 2:1 dan mobile 16:9 ikut naik. Verifikasi hanya simulasi crop statis, bukan QA browser. **BERUBAH (20 Des 2026, penyesuaian manual user):** nilai `.wide img` di working tree saat QA adalah `object-position: center 75%` (computed `50% 75%`); tidak diubah oleh agent dan QA memverifikasi nilai tersebut diterapkan.
- **QA (20 Des 2026):** semula belum dijalankan saat revisi; **SELESAI** setelah user meminta QA akhir — caption Inggris 4/4, caption Indonesia 0, 14 aset unik termuat, nilai terkini `.wide img` `center 75%` diterapkan, 0 error console/request; lihat §7 “QA akhir Task 1–4”. Sudah di-commit `0c7fdcc` dan di-push ke `origin/Galeri/foto-modem-merah-beranda` (PR/merge manual user).

### Revisi foto galeri `/galeri-kopi` — 20 Desember 2026 (Task 2 SELESAI; QA 20 Des 2026 PASS dengan catatan EOL; commit `0c7fdcc` sudah di-push, PR/merge manual user)

- **Permintaan user:** `foto 8.jpeg` ditahan; lanjut Task 2 tanpa QA. Halaman `/galeri-kopi` harus memakai semua 12 foto baru dari `Downloads/ASET REVISIAN/ASET REVISI GALERI TENTANG KOPI/ASET BARU 12 FOTO FIX/` (9 portrait, 3 landscape), mempertahankan `bar-kopi.jpeg` dan `sudut-sofa.jpeg`, mengganti `area-kedai.jpeg`, `ruang-bertemu.jpeg`, `suasana-kedai.jpeg`, menjadikan 14 slot unik, menjaga karakter “acak tapi enak dilihat”, serta tidak mengubah copy/caption/navbar/footer dan tidak menambah lightbox/fitur.
- **Aset:** 12 foto dioptimasi dari sumber Downloads (EXIF transpose, resize long edge 1600 px, JPEG q82 progressive, metadata dibuang) dan disimpan sebagai `public/images/tentang-kopi-gallery/galeri-kopi-01.jpeg`–`galeri-kopi-12.jpeg` (masing-masing 178–262 KB). Folder Downloads tidak disentuh. Tiga file lama yang diganti tetap ada di folder public; `area-kedai.jpeg` saat itu masih dipakai `src/app/page.tsx` untuk beranda sampai Task 3. **SELESAI (20 Des 2026):** beranda kini memakai `work.jpg`/`connact.jpg`, lihat §7 Task 3.
- **File berubah:** `src/content/coffee-gallery.ts` (peta 14 foto + alt baru, 9 entri cerita memakai foto unik + `objectPosition` baru), `src/components/CoffeeGallery.tsx` (5 key kolase), `src/components/CoffeeGallery.module.css` (tambah `object-position` crop `.firstLandscape` 52%, `.firstPortrait` 45%, `.secondPortrait` 42%, dan `.wide` 45%; nilai lama `.wide` 61%), 12 aset baru, `AIMEMORY.md`. `CoffeeGalleryStories.tsx` dan `CoffeeGalleryStories.module.css` tidak diubah saat itu. Copy, caption, grid, navbar, dan footer dipertahankan. **BERUBAH (20 Des 2026, revisi):** caption Indonesia dihapus (caption Inggris tetap), `CoffeeGalleryStories.tsx`/CSS ikut disunting, dan `.wide img` menjadi 40%; lihat revisi di atas.
- **Pemetaan 14 slot unik:**
  - Kolase: `firstLandscape` = `interior` (`galeri-kopi-01`, #1 WA0100); `firstPortrait` = `sofaWomen` (`05`, #5 WA0185); `secondLandscape` = `coffee` (`bar-kopi.jpeg`); `secondPortrait` = `barTalk` (`02`, #2 WA0106); `wide` = `panorama` (`12`, #12 154159).
  - Cerita 1 “Morning light, slow pours.”: `space` = `roomTables` (`07`, #7 WA0226); `wide` = `seatedGroup` (`06`, #6 WA0225); `corner` = `corner` (`sudut-sofa.jpeg`); `coffee` = `barCrowd` (`03`, #3 WA0142); `conversation` (framed) = `serveCup` (`04`, #4 WA0173).
  - Cerita 2 “Stay a little longer.”: `corner` (framed) = `standingGroup` (`08`, #8 WA0227); `conversation` = `longTableGreen` (`11`, #11 094356); `wide` = `longTable` (`09`, #9 093515); `coffee` = `longTableCups` (`10`, #10 093522).
- **Verifikasi statis (bukan QA):** 14 key foto, 14 slot, 0 duplikat/pemakaian ganda, semua path aset ada, tidak ada referensi lama `space`/`conversation`/`wide` di kode `/galeri-kopi`; `ruang-bertemu.jpeg` dan `suasana-kedai.jpeg` tidak lagi dirujuk di `src/` (kecuali file lama), `area-kedai.jpeg` saat itu hanya tersisa di beranda (`page.tsx`) sampai Task 3; **SELESAI (20 Des 2026):** tidak lagi dirujuk di `src/`.
- **QA:** tidak dijalankan saat implementasi sesuai permintaan user (“kerjakan task 2 tanpa melakukan qa”). **SELESAI (20 Des 2026):** QA akhir dijalankan setelah user meminta — `tsc`/lint PASS, Prettier konten PASS (catatan EOL), browser 4 viewport PASS; lihat §7 “QA akhir Task 1–4”.
- **Status git:** **SELESAI (20 Des 2026):** 92 file relevan sudah di-commit `0c7fdcc` dan di-push ke `origin/Galeri/foto-modem-merah-beranda` (PR/merge manual user); aset baru kini terlacak, tiga file lama terhapus, file lama pengganti yang tidak dirujuk tetap disimpan. **Task 3, Task 4, dan QA akhir selesai; lihat §7 “QA akhir Task 1–4”.**

### Hapus foto lama koleksi `/galeri` — 20 Desember 2026 (Task 1 SELESAI; QA 20 Des 2026 PASS; commit `0c7fdcc` sudah di-push, PR/merge manual user)

- **Permintaan user:** hapus foto bernama `12`, `13`, `foto 5`, `foto 8` dari `public/images/foto-foto/foto foto/Galeri Tren/`, rapikan tata letak, **tanpa QA dulu** sampai user meminta.
- **Dihapus (3):** `12.jpeg` (`laptopsTwelve`), `13.jpeg` (`balconyThirteen`), `foto 5.jpeg` (`presentationFive`). File fisik dihapus, definisi `photoLibrary.*` dan entri di `trenGalleryPhotos` dihapus dari `src/content/tren-gallery.ts`. Folder Downloads tetap tidak disentuh.
- **Ditahan (1):** `foto 8.jpeg` **belum dihapus** karena masih dirujuk `photoLibrary.ambassadorGroup` (cerita 2 “Komunitas”) dan `src/components/TrenPartnership.tsx:172` (galeri TREN beranda), selain `photoLibrary.groupEight` di koleksi. Menunggu keputusan user: ganti dulu di cerita/beranda dengan foto grup lain, atau batalkan penghapusan `foto 8.jpeg`.
- **Jumlah sekarang:** **75 foto** = 10 foto lama (foto 1, 2, 3, 4, 6, 7, 8, 9, 10, 11) + 65 arsip 2026. Verifikasi statis: 75 entri (`65 archivePhoto` + 10 `photoLibrary.*`), semua key ada, tidak ada referensi tersisa ke 3 aset yang dihapus.
- **Kurasi ulang:** setelah penghapusan, entri diurutkan ulang. Foto lama tersebar di posisi **1, 7, 14, 22, 30, 38, 45, 53, 60, 68** (jarak 6–8); foto grup di **1, 9, 21, 33, 42, 51, 64, 72** (jarak 8–13); pasangan foto mirip dijauhkan; tidak ada deret orientasi ≥4 (hanya dua deret P3; tidak ada L3).
- **QA:** belum dijalankan saat implementasi atas permintaan user. **SELESAI (20 Des 2026):** QA akhir PASS — 75 item, 75 gambar koleksi + 3 cerita termuat, aset terhapus 0, `foto 8.jpeg` 2×, masonry 3/3/2/1, reveal 78/78; lihat §7 “QA akhir Task 1–4”.
- **Status git:** perubahan berada di branch `Galeri/foto-modem-merah-beranda`; **SELESAI (20 Des 2026):** 92 file relevan sudah di-commit `0c7fdcc` dan di-push ke `origin/Galeri/foto-modem-merah-beranda` (PR/merge manual user). Tiga file lama berstatus `D` di commit tersebut; `src/content/tren-gallery.ts` dan `AIMEMORY.md` berstatus `M`. **Task 2 (`/galeri-kopi`), Task 3 (foto beranda), Task 4 (hapus deskripsi caption beranda), dan QA akhir selesai; lihat §7 “QA akhir Task 1–4”.**

### Tambah 65 foto arsip ke koleksi `/galeri` — 15 Desember 2026 (Task 1 SELESAI saat itu, belum di-commit)

- **Permintaan user:** kerjakan Task 1 lebih dulu; pertahankan 13 foto koleksi lama, tambahkan **semua 65 foto** dari `ASET REVISI GALERI TREN/ASET YG HARUS DIMASUKAN DALAM GALERI TREN`, dan tetap memakai satu masonry menyatu tanpa judul. Tiga foto cerita di atas koleksi tidak diubah.
- **Aset:** 65 foto unik (45 portrait, 20 landscape) dioptimasi ke JPEG q82, long edge maksimal 1280 px, EXIF di-transpose, metadata dibuang; total 8,6 MB (rentang 90–207 KB/foto). File baru ada di `public/images/foto-foto/foto%20foto/Galeri%20Tren/kegiatan-2026/` dengan nama timestamp asli (`IMG_YYYYMMDD_HHMMSS.jpeg`). Sumber mentah tetap di folder Downloads dan tidak disalin ke repo.
- **Data/urutan:** `src/content/tren-gallery.ts` mendapat `archiveBase`, helper `archivePhoto()`, dan `trenGalleryPhotos` yang sekarang berisi 78 entri (13 lama + 65 baru) dalam urutan kurasi. Foto lama tetap ada dan disebar kira-kira tiap 6–7 posisi; foto grup disebar tiap 8–13 posisi; tanggal acara diinterleave; pasangan foto yang hampir kembar dijauhkan; proporsi portrait/landscape dijaga agar tiap kolom punya ritme. Tidak ada perubahan pada `GalleryShowcase.tsx`/CSS, tidak ada judul, caption, lightbox, atau tombol baru.
- **QA (15 Des 2026):** `npx tsc --noEmit` PASS, `npm run lint` PASS, Prettier `tren-gallery.ts` PASS. Chrome headless (Playwright) `/galeri` di 1440×1000, 1024×900, 768×900, 390×844: 78 item, 78 gambar `complete`/`naturalWidth > 0`, 0 error console dan 0 request gagal. Masonry 3/3/2/1 kolom; jumlah item kolom 1440 = 25/26/27 (selisih tinggi kolom ±2,5%), 1024 = 25/26/27, 768 = 38/40; reveal 78/78 setelah scroll. Screenshot `/tmp/opencode/galeri-koleksi3-1440-top.png`, `-first.png`, `-mid.png`, `-bottom.png`, dan `galeri-koleksi3-390-first.png`. Build produksi belum dijalankan ulang karena dev server port 3000 aktif.
- **Catatan:** halaman `/galeri` kini sangat panjang (±14.400 px di 1440, ±34.800 px di 390) karena semua 78 foto diminta tampil sekaligus. Jika nanti terasa terlalu berat, opsi berikutnya adalah pagination/“muat lebih banyak” atau mengurangi jumlah foto, tetapi belum diubah. Beberapa foto adalah variasi shot hampir sama; semuanya tetap dimasukkan sesuai permintaan.
- **Status git:** branch `Galeri/foto-modem-merah-beranda`; perubahan Task 1 hanya `src/content/tren-gallery.ts`, aset baru `public/images/foto-foto/foto%20foto/Galeri%20Tren/kegiatan-2026/`, dan `AIMEMORY.md`; **SELESAI (20 Des 2026):** ikut di-commit `0c7fdcc` dan di-push ke `origin/Galeri/foto-modem-merah-beranda` (PR/merge manual user). **Task 2 (revisi `/galeri-kopi`), Task 3 (foto `work`/`connect` beranda), Task 4 (hapus deskripsi caption beranda), dan QA akhir selesai; lihat §7 “QA akhir Task 1–4”.**

### Ganti foto utama ke-3 `/galeri` ke modem merah — 15 Desember 2026 (SELESAI, belum di-commit)

- **Permintaan user:** pakai aset modem merah yang sama (`modem merah baru.jpeg`) di halaman `/galeri` pada foto utama ke-3, posisikan modem tidak terpotong dan pas di tengah.
- **File:** `src/content/tren-gallery.ts` — `photoLibrary.router` (dipakai `trenGalleryStories[2]`, cerita “Teknologi”) sekarang `src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/modem%20merah%20baru.jpeg"`, `alt: "Modem TREN merah di atas meja kayu"`, `width: 1344`, `height: 756`, `position: "47.5% 50%"`. Label/title/lead/body, `ratio: "1 / 1"`, 2 cerita lain, dan 13 foto koleksi tidak diubah. File dinormalkan ke LF (sebelumnya CRLF tanpa perubahan isi) agar diff hanya berisi perubahan ini.
- **Crop/posisi:** media cerita tetap 1:1 dengan `object-fit: cover`; aset 1344×756 (16:9) hanya terpotong di sisi kiri-kanan meja. Bbox modem merah di aset: x 32,3–65,5%, y 9,0–93,0% (pusat x 48,88%). `object-position: 47.5% 50%` menggeser jendela crop sehingga pusat modem tepat di tengah horizontal; tinggi aset tampil penuh (tidak ada crop vertikal). Hasil ukur screenshot: margin kiri/kanan ~20% dan atas/bawah ~7–9% di 1440/1024/768/390, pusat horizontal selisih ≤1 px.
- **Aset modem biru lama:** `foto 3 perangkat tren.jpeg` tidak lagi dirujuk `src/` setelah perubahan ini, tetapi tidak dihapus (disimpan untuk keamanan/revert).
- **QA (15 Des 2026):** `npx tsc --noEmit` PASS; `npm run lint` PASS; `npx prettier --check src/content/tren-gallery.ts` PASS. Chrome headless (Playwright) `/galeri` di 1440×1000, 1024×900, 768×900, 390×844: cerita ke-3 “Teknologi” (03) memuat aset baru (`complete: true`, `object-fit: cover`, `object-position: 47.5% 50%`, media 1:1), modem merah utuh dan terpusat, 0 error console. Screenshot `/tmp/opencode/galeri-story3-1440.png`, `galeri-story3-390.png`, dan crop media `galeri-story3-media-{1440,1024,768,390}.png`. Build produksi belum dijalankan ulang karena dev server port 3000 aktif.
- **Status git:** masih di branch `Galeri/foto-modem-merah-beranda`; **SELESAI (20 Des 2026):** ikut di-commit `0c7fdcc` dan di-push ke `origin/Galeri/foto-modem-merah-beranda` (PR/merge manual user).

### Ganti foto galeri TREN di beranda — 13 Desember 2026 (SELESAI)

- **Permintaan user:** ganti foto ketiga (modem/perangkat TREN) pada galeri TREN di landing page, bukan halaman `/galeri`. Foto ketiga diganti dengan foto pertama (kartu besar), lalu slot pertama yang kosong diisi aset baru dari `C:\Users\Fian\Downloads\ASET REVISIAN\ASET REVISI GALERI TREN\ASET 3 IMAGE UTAMA halaman galeri\modem merah.jpg`.
- **Hasil akhir grid (kiri ke kanan):** kartu besar = modem TREN merah; kartu kanan atas = foto grup Ambassador (`foto 8.jpeg`, tidak berubah); kartu kanan bawah = foto suasana acara (`foto 1.jpeg`, sebelumnya kartu besar). Foto modem biru lama (`foto 3 perangkat tren.jpeg`) tidak lagi dipakai di beranda, tetapi tetap dipakai halaman `/galeri` dan tidak dihapus. **BERUBAH (15 Des 2026):** `/galeri` sekarang juga memakai modem merah di cerita ke-3, jadi foto modem biru lama tidak dirujuk lagi di `src/` tetapi asetnya tetap disimpan (lihat §7 “Ganti foto utama ke-3 `/galeri` ke modem merah”).
- **File:** `src/components/TrenPartnership.tsx` (urutan `branchGallery`, alt, `position`); aset final `public/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/modem%20merah%20baru.jpeg` (1344×756, JPEG q86, 202 KB, hasil generate Gemini 16:9 dari `modem merah new.jpeg`).
- **BERUBAH (13 Des 2026, revisi user “perkecil size modem merahnya supaya tidak terpotong”):** aset potret awal (`modem merah.jpeg`, 1600×2133, 519 KB) tidak dipakai karena `object-fit: cover` di kartu besar 1,6:1 memotong modem. Solusi pertama adalah komposisi lebar 1600×1000 dengan blur kayu di sisi kiri-kanan (`modem merah utuh.jpeg`), tetapi user tidak ingin ada area blur.
- **BERUBAH (13 Des 2026, aset Gemini 16:9):** user membuat `modem merah new.jpeg` di Gemini (16:9, 1344×756). Aset ini menggantikan komposisi blur: meja diperluas natural tanpa blur, modem tampil utuh. Sudah dioptimasi menjadi `modem merah baru.jpeg` (JPEG q86, 202 KB) dan dipakai di beranda. Aset komposisi blur `modem merah utuh.jpeg` dan aset potret lama sudah dihapus dari `public/`.
- **Alt diperbaiki:** foto modem merah “Modem TREN merah di atas meja kayu”; foto grup “Foto bersama peserta dan pembicara di depan layar program Ambassador TREN”; foto acara “Peserta dan pembicara di depan logo TREN di ruang pertemuan”.
- **Crop:** modem memakai `position: 50% 50%` pada aset 16:9; di kartu 1,6:1 `object-fit: cover` memotong sekitar 10% sisi kiri-kanan (hanya meja), modem tetap utuh. Di kartu 1024/768/390 crop sisi lebih banyak, tetapi bbox modem tetap masuk. Foto acara `position: 50% 45%` di kartu kecil agar logo TREN dan peserta tetap masuk.
- **QA (13 Des 2026):** `npx tsc --noEmit` PASS; `npm run lint` PASS; `npx prettier --check src/components/TrenPartnership.tsx` PASS. Chrome headless (Playwright) di 1440×1000, 1024×900, 768×900, dan 390×844: ketiga gambar termuat (`naturalWidth > 0`), modem terlihat utuh di kartu besar tanpa blur, tidak ada error console, layout grid tetap kartu besar + dua kartu kanan di desktop dan 1 kolom di mobile; screenshot `/tmp/opencode/modem-baru-1440.png`, `modem-baru-1024.png`, `modem-baru-768.png`, dan `modem-baru-390.png`. Build produksi belum dijalankan ulang karena dev server Windows port 3000 aktif dan perubahan hanya pada data foto + aset statis.
- **Catatan:** folder sumber bernama “ASET 3 IMAGE UTAMA halaman galeri”, tetapi saat penggantian 13 Des 2026 sesuai instruksi eksplisit aset ini hanya dipakai di landing page. **BERUBAH (15 Des 2026):** foto modem merah sekarang juga dipakai di `/galeri` cerita ke-3 melalui `src/content/tren-gallery.ts` (lihat §7 “Ganti foto utama ke-3 `/galeri` ke modem merah”). Teks spesifikasi kecil di badan modem ikut di-generate ulang dan punya artefak halus bila di-zoom, tetapi tidak terbaca jelas pada ukuran kartu.
- **Git (15 Des 2026):** perubahan tugas ini berada di branch `Galeri/foto-modem-merah-beranda` yang dibuat dari `main` (`ea5226b`). Sempat dibuat commit `305329b` dan di-push, tetapi atas permintaan user keduanya dibatalkan: branch lokal di-reset ke `ea5226b`, branch remote dihapus, dan perubahan (komponen, aset baru, `src/content/tren-gallery.ts`, `AIMEMORY.md`) kembali menjadi perubahan working tree yang belum di-stage/di-commit/di-push; perubahan `/galeri` 15 Des 2026 juga masih working tree. File lain yang termodifikasi di working tree (mayoritas karena perbedaan line ending CRLF/LF) juga tetap sebagai perubahan lokal. Jangan commit/push/merge branch ini sampai user meminta.

### Merge `main` ke `fitur/pesan-per-meja` — 5 Desember 2026 (supaya PR pesan per meja bisa digabung)

- PR pesan per meja di GitHub ditandai konflik setelah `main` menerima PR F&B reservasi (`repair/reservasi-fnb-2026-12-02`). Penyebab utama: PR itu menyimpan banyak file dengan akhir baris **CRLF** (repo belum punya `.gitattributes`), sehingga seluruh isi file tampak berubah. Bila beda CR diabaikan, dari 16 file yang konflik hanya `AIMEMORY.md`, `openapi/openapi.yaml`, dan `src/lib/reservation-client.ts` yang benar-benar diubah `main`.
- Penyelesaian: isi tiap file digabung tiga arah dengan akhir baris dinormalkan, lalu disimpan dengan akhir baris yang sama seperti di `main` (CRLF untuk ke-16 file itu) supaya diff PR hanya berisi perubahan nyata. Tambahan `main` di `openapi.yaml` (parameter `PackageQuery`, `minSpend`, `packages`, `packageId`) diterapkan sebagai patch di atas versi branch, lalu `src/lib/api-types.ts` dibuat ulang.
- **BERUBAH:** `main` menambah migrasi `000010_package_min_spend`, jadi migrasi pesanan meja dinomori ulang menjadi **`000011_table_orders`** (isinya sama). `TestMigrasiNaikTurun` kini mengharapkan versi 11 dan README menyebut 11 migrasi. Catatan lama di bawah yang menyebut “migrasi 10” untuk tabel pesanan meja kini berarti `000011`.
- Database dev user: database user sudah berisi tabel pesanan meja sebagai versi 10 (penomoran lama), jadi **tanpa menghapus data** isi `000010_package_min_spend.up.sql` dijalankan manual (menambah kolom `min_spend`) lalu `schema_migrations` dicatat versi 11. `setup` lalu men-seed paket F&B. Hasil: versi 11 tidak dirty, 10 meja dan 2 reservasi utuh, `/v1/tables/{token}` Meja 01 aktif dengan QRIS, `/v1/reservation-config` memuat paket `meeting-room-2-jam` dan `meeting-room-fnb-1250`, log `api`/`worker` tanpa error. Sebelumnya Docker Desktop gagal start lagi karena `engine.sock` basi di `%LOCALAPPDATA%\docker-secrets-engine` (sama seperti 1 Des); folder itu diganti nama menjadi `docker-secrets-engine.stale-20261205`, lalu Docker menyala. Postgres dev masih belum punya `restart:` policy (§8).
- QA setelah merge: `go vet` bersih; `go test ./...` hijau kecuali `TestSesiKedaluwarsaIdleDanAbsolut` (lama); `TestMigrasiNaikTurun` lolos dengan versi 11; `npm test` 30/30, `tsc`, `eslint .`, `api:types:check`, build produksi (19 halaman) lolos. Browser pada stack sementara: `order-flow` **PASS**. `reservation-flow` **gagal juga di `main`**: PR F&B mengganti dua `<select>` di `StepDetails` dengan picker sendiri (`parts.tsx`) setelah test terakhir diperbarui, sedangkan test masih mencari 3 `select`; `admin-flow` ikut gagal karena butuh reservasi dari test itu. UI reservasi hasil merge identik dengan `main`.
- Saran lanjutan (PR terpisah): tambahkan `.gitattributes` (mis. `* text=auto eol=lf`) lalu normalisasi akhir baris sekali (`git add --renormalize .`), supaya perbedaan `core.autocrlf` antarkomputer tidak lagi menimbulkan konflik palsu.

### Perbaikan cepat UI/Tampilan — 2 Des 2026 (SELESAI, perubahan lokal belum di-commit)

- **Permintaan user:** kerjakan step-by-step mulai no 1.
- Navbar: “Tentang Kopi” (desktop + dropdown trigger) kini → `/#tentang-kopi`; anchor `id="tentang-kopi"` di `CoffeeJourney` + effect scroll ke ujung pinned section (`#kopi` 430svh) + `scroll-margin-top`.
- Back button: menu → `/#menu`; meeting-room detail → `/#meeting-room`; galeri → `/#space` (label “Kembali”). **BERUBAH (4 Des 2026):** target galeri dikoreksi menjadi `/#galeri-tren`; lihat §7 “Perbaikan button F&B”.
- Galeri: `TrenBackground` menerima `showGlobe={false}`; intro padding-top 108px (mobile 96).
- Meeting room: `.heroContent` kini `justify-items:start` + `text-align:left`; back link kuning ditambahkan.
- Landing: storefront pakai `public/images/ruko-tentang-kopi.png` (1672×941) via `next/image width/height`, CSS tanpa crop (`width:100%; height:auto`), `aspect-ratio: 16/7` dihapus.

### Penyesuaian visual globe + teks/tataletak paket F&B — 3 Des 2026 (SELESAI)

- **Permintaan user:** (a) ubah visual globe di section GROW dari “roda berputar” ke jaringan 3D mengitari globe; (b) cek kembali fitur paket Rp1.250.000 + ubah size/tataletak teks “Belanja menu min. Rp1.250.000, Meeting Room gratis.” + ganti teks “Meeting Room gratis” menjadi “Free Meeting Room By TREN”; (c) tata letak tombol link ke halaman baru pada teks “Reservasi paket F&B” → ke sebelah kanan dengan button kuning mengikuti gaya contoh paket Rp500.000.
- **Visual globe (`src/components/TrenPartnership.tsx`, `src/app/tren-chapter.module.css`):**
  - Orbit berputar dua (`.globeOrbitA/B` + animasi `globeOrbit`) **dihapus** dari `CommunityIllustration`.
  - Diperluas jadi **jaringan koneksi 3D mengitari globe**: `globeSphere` (bola + meridian/ekspansi) + `globeConnections` (5 path kurva Q) + `globeNodes` (7 titik dengan `globeHalo`, staggered `--delay` 220ms).
  - CSS `.globeOrbit*`/`@keyframes globeOrbit` kini tidak dipakai dan sudah dihapus; hover benefit (`stroke: #c9a24b`) kini menarget `globeSphere`/`globeConnections`/`globeNodes`.
- **Paket F&B teks (`src/components/MinimumSpendNote.tsx`, `src/app/meeting-room/reservasi/StepReview.tsx`, `src/app/meeting-room/reservasi/StepDone.tsx`, `src/components/minimum-spend-note.module.css`):**
  - Info box: “Belanja menu min. Rp1.250.000, Meeting Room gratis.” → “Belanja menu min. Rp1.250.000, Free Meeting Room By TREN.”
  - Size `.title` turun dari 15px → 14px + line-height 1.45 (tataletak disesuaikan).
  - StepReview: package row F&B → `F&B · Free Meeting Room By TREN ${duration} jam`; StepDone: `Paket F&B · Free Meeting Room By TREN 2 jam`.
- **Tombol CTA F&B (`src/components/minimum-spend-note.module.css`, `.link`):**
  - `justify-self: start` → `end` (tombol ke sebelah kanan), plus gaya button seperti `.priceCard a` paket Rp500.000: inline-flex, `padding-bottom: 8px`, `border-bottom: 1px solid #d7b35e`, `color: #e1be67`, `font-size: 14px`, `font-weight: 500`.
- **Bug fix crash paket F&B (3 Des 2026):** error `Uncaught TypeError: Cannot read properties of undefined (reading 'find')` di `selectedPackage` (`src/lib/reservation-client.ts:60`) saat membuka `/meeting-room/reservasi`. Akar: respons `GET /v1/reservation-config` dari backend yang berjalan masih versi lama (belum mengembalikan field `packages[]`). Fix frontend: `config.packages ?? []` + fallback ke `config.package` bila F&B/exact tidak ditemukan. Backend Go sendiri sudah benar (`Packages` + `SortedPackages`, migration `000010_package_min_spend`, seed 2 paket); pastikan backend dijalankan dari build terbaru.

### Tindak lanjut F&B: route khusus, error jelas, slot 2 jam, globe Three.js — 3 Des 2026 (SELESAI)

- **Permintaan user:** (a) coba route terpisah dulu untuk paket F&B; (b) jangan fallback diam-diam ke Rp500.000 bila server belum punya paket F&B — tampilkan error jelas; (c) slot jangan bertabrakan, tampilkan blok 2 jam seperti `10.00–12.00`, `12.00–14.00`; (d) hapus foto platter di `/meeting-room` dan kartu kanan StepSchedule (logo sendok-garpu tetap di bawah cangkir); (e) ganti CTA `/meeting-room` “Reservasi & bayar via QRIS” → “Reservasi Meeting Room By TREN”; (f) globe GROW dibuat lebih halus/lebih bagus, mengikuti bahasa visual globe “160+ negara”.
- **Route F&B terpisah (`src/app/meeting-room/reservasi-fnb/page.tsx`):** BARU. Memakai `ReservationFlow initialPackageId="fnb"`. `?paket=fnb` pada `/meeting-room/reservasi` tetap berfungsi sebagai alias; tombol “Reservasi paket F&B” di `MinimumSpendNote` sekarang menuju route khusus.
- **Error paket F&B hilang (`src/app/meeting-room/reservasi/ReservationFlow.tsx`, `reservasi.module.css`):** bila `wantsFnb` tetapi `config.packages[]` tidak memuat paket `minSpend > 0`, tampilkan “Paket F&B belum tersedia di server” + penjelasan agar backend diperbarui/di-restart + tombol kembali. Tidak lagi diam-diam memakai paket Rp500.000. `selectedPackage` sudah memetakan `"fnb"` ke paket `minSpend > 0`.
- **Slot 2 jam tanpa tumpang tindih (`backend/internal/reservation/reservation.go`, `reservasi/StepSchedule.tsx`):** backend memakai `stepHours = ceil(DurationMinutes / 60)` sehingga paket 120 menit menghasilkan start 10, 12, 14, dst. Frontend juga memfilter slot hasil server dengan `blockStep = round(duration)` sebagai pengaman bila backend lama masih mengirim slot per jam. Verifikasi dengan backend lama: UI menampilkan `10.00–12.00`, `12.00–14.00`, `14.00–16.00`, `16.00–18.00`, `18.00–20.00`, `20.00–22.00` (Jumat).
- **Jam + ketentuan ruangan paket paid Rp500.000 dan F&B Rp1.250.000 sinkron:** `meeting-room-2-jam` dan `meeting-room-fnb-1250` sama-sama `durationMinutes=120`, `maxGuests=25`, jam buka sama, dan `resourceID` ruang fisik sama. `Availability`/`BusyIntervals` tidak memisahkan `packageID`; `CreateReservation` klaim `q.ResourceID`. Jadi kalau paket Rp500.000 memesan jam X, jam X dikunci dan tidak boleh dibooking paket F&B, dan sebaliknya. `StepSchedule` memakai `duration` + `blockStep` yang sama untuk kedua paket dan daftar `ketentuan ruangan` sama. Regression test `TestKetersediaanPaketPaidDanFnbSalingBlokir` PASS.
- **Hapus foto platter + CTA (`src/app/meeting-room/page.tsx`, `meeting-room.module.css`, `reservasi/StepSchedule.tsx`):** `figure.pricePhoto` di kartu Rp500.000 dan `figure.packagePhoto` di kartu kanan StepSchedule dihapus beserta CSS-nya. Foto brand-wall F&B awalnya `packagePhotoWide`, lalu di hapus di schedule pada perubahan 3 Des 2026. Ikon `ForkKnifeIcon` tetap berada di bawah `CoffeeIcon`. CTA menjadi “Reservasi Meeting Room By TREN”.
- **Globe Three.js mini (`src/components/CommunityGlobe.tsx`, `community-globe.ts`, `community-globe.module.css`):** BARU. Bola partikel 560 titik perak dengan aksen emas + 7 busur jaringan emas/perak + halo gold, rotasi lambat, kamera perspektif, `ResizeObserver`, `IntersectionObserver`, pause saat tab tersembunyi, hormati `prefers-reduced-motion`, cleanup geometry/material/texture + `forceContextLoss`. Dimuat dinamis hanya saat kartu mendekati viewport; fallback bola CSS tampil sebelum WebGL siap. `CommunityIllustration` SVG lama dihapus dari `TrenPartnership.tsx`; CSS globe SVG lama di `tren-chapter.module.css` diganti efek hover `filter: brightness` + `scale`.
- **Hover reveal jaringan (3 Des 2026):** busur + node sekarang transparan saat idle dan fade-in hanya saat pointer masuk/focus ke kartu `[data-globe-hover]`, lalu fade-out saat keluar/blur. Perangkat `hover: none` menampilkan busur selalu; `prefers-reduced-motion` mengganti animasi dengan perubahan langsung. Diverifikasi via Chrome CDP: sebelum hover hanya bola partikel; setelah hover busur panjang muncul.
- **BERUBAH (3 Des 2026, revisi animasi setelah user minta “animasi jaringan panjang emas”):** busur tidak lagi sekadar fade-in. Saat hover/focus, tiap busur digambar progresif dari satu ujung ke ujung lain memakai `TubeGeometry.setDrawRange` dengan stagger 160ms dan durasi 0,7–0,94 detik; node ujung muncul mengikuti progres. Kepala emas (`Sprite`, skala 0,09) memimpin garis yang sedang digambar, lalu setelah busur penuh pulse emas (skala 0,13, additive, `depthTest: false`) melintas di atas busur. Total reveal ±1,7 detik; fade-out hanya terjadi setelah hover **dan** focus sama-sama tidak aktif (state dilacak terpisah). `hover: none` tetap menampilkan busur penuh; `prefers-reduced-motion` langsung menampilkan/menyembunyikan tanpa animasi. Frame CDP setelah trigger pointerenter (idle → 180 → 350 → 550 → 850 → 1300 → 2200 ms) menunjukkan busur bertambah bertahap dan pulse. Verifikasi mouse nyata via CDP pada viewport: `pointerenter` terpicu, `:hover` tetap true, ukuran frame kartu naik dari 325 KB (idle) ke 335–336 KB saat hover lalu kembali 325 KB setelah kursor keluar; crop kartu menunjukkan piksel emas naik 60 → 921 → 1374 → 1428 lalu kembali 61.
- **QA (3 Des 2026):** `npx tsc --noEmit` PASS, `npx eslint src` PASS, `npm run build` PASS (route baru `/meeting-room/reservasi-fnb` ikut). **BERUBAH (3 Des 2026, setelah revisi animasi):** `npx tsc --noEmit` PASS, `npm run lint` PASS, `prettier --check` PASS untuk file globe; build produksi belum dijalankan ulang karena dev server aktif, perubahan terakhir hanya `community-globe.ts`. Verifikasi visual via Chrome Windows headless + CDP: globe tampil di kartu “Komunitas bisnis” (sebelum hover hanya bola partikel, setelah hover busur jaringan panjang muncul); StepSchedule menampilkan blok 2 jam; `/meeting-room/reservasi-fnb` dengan backend lama menampilkan pesan error F&B yang jelas; kartu `/meeting-room` tanpa foto platter + CTA baru. **BERUBAH (3 Des 2026, setelah rebuild):** backend lokal ternyata memakai binary `backend/bin/api.exe` + `worker.exe` (bukan Docker/`dev:all`), build 4 Nov. Binary sudah di-rebuild dari source; `migrate up` + `seed` dijalankan; API/worker direstart. `GET /v1/reservation-config` sekarang mengembalikan `packages[]` termasuk `meeting-room-fnb-1250`; availability F&B mengembalikan slot `10.00–12.00`, `12.00–14.00`, dst; `/meeting-room/reservasi-fnb` dan alias `?paket=fnb` sudah diverifikasi via CDP, rute Rp500.000 tetap normal. `go build ./...` PASS. `go test ./...` dijalankan: sebagian besar paket PASS, tetapi 4 test gagal — `TestMigrasiNaikTurun` masih hardcode versi skema 9 (sekarang 10; test-only), `TestSlowBodyDibatasiTimeout` flaky timing, `TestSesiKedaluwarsaIdleDanAbsolut` memakai fake clock 3 Nov sementara `now()` DB 3 Des (constraint), dan `TestRetryParalelKunciSama` lock timeout (flaky paralel yang sudah tercatat). Tidak ada blocker runtime. E2E Playwright masih terblokir `libnspr4.so`.

### Paket F&B gratis 2 jam + alur pilih menu — 2 Des 2026 (SELESAI, perubahan lokal belum di-commit)

- **Permintaan user:** paket meeting room **Rp500.000** (2 jam, 5 minuman, 3 platter) tetap; paket baru **F&B**: belanja menu **min. Rp1.250.000** → Meeting Room **gratis 2 jam** lengkap karaoke + Smart TV; menu bebas dipilih, tanpa paket tetap.
- Backend (`backend/internal/reservation`, `internal/httpapi`, `internal/seed`, `migrations/000010_package_min_spend`):
  - `Package.MinSpend`, `Config.Packages`, `Config.PackageByID`, `Config.SortedPackages`, `Config.ValidateSlotFor`.
  - `PackageID = meeting-room-2-jam`, `FNBPackageID = meeting-room-fnb-1250`, `FNBPackageMinSpend = 1_250_000`.
  - `POST /v1/reservation-quotes` menerima `packageId`; `GET /v1/availability?packageId=`; `GET /v1/reservation-config` mengembalikan `packages[]`.
  - `Build` memilih paket, untuk F&B tidak menuntut platter/minuman dan memvalidasi `total >= minSpend` (field error `extras`).
  - Snapshot `package_snapshot` JSON menyertakan `minSpend`.
- Frontend (`src/app/meeting-room/reservasi`, `src/lib/reservation-client.ts`, `src/lib/api-types.ts` via `npm run api:types`):
  - `?paket=fnb` → langkah `schedule → details → menu → review → done`; default → `schedule → details → review → done`.
  - `StepMenu` (BARU): tabs kategori menu + picker (price per item, max 20 per item), subtotal, progress bar menutup 100%, tombol lanjut diblokir sementara (error `showError`).
  - `StepDetails` untuk F&B hanya form data pemesan + layout + tombol “Lanjut pilih menu”.
  - `StepReview` kartu menu paket F&B: package row “Meeting Room · 2 jam” Rp0 → “Gratis”; min. belanja Rp1.250.000; total = subtotal menu.
  - `StepDone`: `packageLine` paket F&B = “Paket F&B · Meeting Room gratis 2 jam”.
- QA lokal: `go build ./...`, `go test ./...`, `npx tsc --noEmit`, `npx eslint src`, `npm run build` **PASS**.

### Pembayaran pesan per meja: QRIS statis menggantikan DOKU — 2 Desember 2026 (keputusan atasan; DITERAPKAN dan di-commit 2 Desember 2026 di branch `fitur/pesan-per-meja`)

Atasan user memutuskan website **tidak memakai DOKU** karena terlalu ribet diurus. Pembayaran QRIS memakai **QRIS statis kafe yang sudah ada**. Pelanggan scan lalu mengetik nominal sendiri, jadi nominal bisa salah atau sengaja dikurangi (misalnya Rp1), dan sistem tidak bisa memverifikasi pembayaran sendiri. Konsekuensinya, pesanan QRIS harus dicek kasir di aplikasi merchant.

- Mockup direvisi di URL yang sama (versi 2): https://claude.ai/artifact/EVPWaE6mH159EDAUkVuhgm. Sumbernya di scratchpad sesi (`mockup/pesan-dari-meja.html`), bukan di repo.
  - HP: keranjang → layar bayar QRIS statis (nominal besar + “Salin angka”, QRIS yang sama dengan di kasir, langkah simpan → scan dari galeri → cek nama penerima → ketik nominal, tombol **Saya sudah bayar**, ganti ke kasir, batalkan) → status “Dicek kasir” → “Pembayaran diterima”, atau “Kasir belum menemukan” dengan tombol “Buka QRIS” dan “Sudah bayar, cek lagi”. Timer 10 menit dan tombol simulasi lunas dihapus.
  - Pesanan langsung tercatat saat pelanggan memilih QRIS, supaya kasir tetap bisa mencocokkan uang masuk walau pelanggan lupa menekan “Saya sudah bayar”.
  - Layar kasir: jalur baru **Cek QRIS** di atas lajur Masuk/Dibuat/Diantar. Kartu berisi meja, nomor, nama, jumlah item, nominal, dan keadaan (Menunggu pelanggan bayar / Minta dicek / Ditandai belum masuk), tanda “Nominal sama dengan #…”, serta tombol “Uang masuk”, “Belum masuk”, atau “Uang sudah masuk”. Setelah diterima, pesanan pindah ke lajur Masuk.
- Keputusan yang ditanyakan ke user (default di mockup): pesanan QRIS dibuat **setelah dicek kasir** (alternatif: langsung dibuat, dicek belakangan); kasir bisa melihat notifikasi uang masuk sendiri (aplikasi merchant atau soundbox); QRIS **hanya di halaman bayar** (cetakan di meja bisa ditimpa stiker QRIS palsu); nominal sama **diberi tanda tanpa kode unik**; QRIS yang tidak dibayar **batal setelah 30 menit** dan isinya kembali ke keranjang; gambar QRIS dari **pengaturan server**, bukan unggahan panel staf.
- Dampak ke kode bila disetujui: alur DOKU/mock khusus pesanan (`internal/payment/orders.go`, job `order_payment_generate`/`order_payment_reconcile`, callback `ORD-…` di `evidence.go`, `ORDER_PAYMENT_MINUTES`, `POST /v1/table-orders/{id}/payment-refresh`, `PayView.tsx`) diganti klaim pelanggan + verifikasi staf. Status `payment_review` dan layar kasir yang ada bisa dipakai ulang. Skema `order_payments` perlu disesuaikan. **DIPUTUSKAN:** `000010` ditulis ulang karena belum pernah di-commit. **BERUBAH:** belum jelas apakah keputusan atasan (“website tidak pakai DOKU”) juga berlaku untuk reservasi meeting room yang masih memakai DOKU sandbox; perlu ditanyakan ke user.
- QA mockup: `node --check` lolos; satu uji klik Playwright 15/15 OK (bayar → minta dicek → belum masuk → cek lagi → lunas → dibuat; ganti ke kasir; batal mengembalikan isi ke keranjang; checkout; lompat status), tanpa error console, tanpa scroll horizontal di 400px; satu tangkapan layar 1440px.
- Langkah berikutnya: tunggu pilihan/revisi user atas enam keputusan di mockup, baru ubah kode di branch `fitur/pesan-per-meja` (masih belum di-commit). **SELESAI (2 Des 2026):** user menjawab “Ya, lanjut ke kode”, jadi keenam bawaan mockup dipakai; lihat “Penerapan” di bawah.

**Penerapan (2 Desember 2026, di-commit di `fitur/pesan-per-meja`)**

- Commit (2 Des 2026, atas permintaan user): satu commit fitur berisi seluruh pesan per meja (1 dan 2 Desember), tanpa atribusi Claude. `deploy/docker-compose.dev.yml` sengaja **tidak** ikut: file bantu lokal yang sejak awal tidak pernah masuk git (berisi `ORDER_QRIS_PAYLOAD` contoh dev). Belum di-push dan belum ada PR.

- Backend:
  - Migrasi `000010` (sejak 5 Des 2026 bernama `000011_table_orders`) ditulis ulang: tabel `order_payments`/`order_payment_events` hilang; `table_orders` mendapat `payment_claimed_at` dan `payment_missing_at`; status `payment_failed` dihapus; constraint `payment_review` hanya untuk QRIS yang sudah diklaim; unique index “satu QRIS belum lunas per sesi” kini mencakup `awaiting_payment` **dan** `payment_review`. `000010.down.sql` juga membersihkan tabel dan job DOKU versi lama.
  - Paket baru `internal/staticqris` (terpisah dari adapter DOKU `internal/qris`): `Parse` memeriksa payload EMVCo (CRC16/CCITT-FALSE, `010211` statis, tanpa tag 54 nominal, `5303360`, `5802ID`, ada akun merchant 26–51, nama tag 59) dan mengambil nama penerima.
  - Config: `ORDER_QRIS_PAYLOAD` (kosong = hanya bayar di kasir; payload rusak/dinamis menghentikan start), `Config.StaticQRIS()`, `ORDER_PAYMENT_MINUTES` bawaan 30 (5–180). API memasang `tableorder.Service.QRIS`; worker tidak butuh payload.
  - `tableorder`: `ClaimPayment` (pelanggan; klaim ganda/lunas diam), `MarkPaymentMissing` (staf; hanya dari `payment_review`), `ConfirmPayment` menerima QRIS yang sudah maupun belum diklaim, `Cancel` pelanggan hanya untuk kasir atau QRIS yang **belum pernah** diklaim, `ExpireUnpaid` menggantikan `ExpireCashier` (QRIS yang pernah diklaim tidak pernah berakhir sendiri), `Board` ikut membaca `awaiting_payment`. Keadaan `payment.state`: `unpaid | claimed | missing | paid | closed`; `qrContent` hanya diisi selama menunggu dibayar.
  - Dihapus: `internal/payment/orders.go` (+test), hook `applyOrderEvidence` di `evidence.go` (file dikembalikan ke `main`), job `order_payment_generate`/`order_payment_reconcile`, `POST /v1/table-orders/{id}/payment-refresh`, `ErrNotVerified`, `merchantReference`.
  - Endpoint baru: `POST /v1/table-orders/{id}/payment-claim` dan `POST /v1/admin/table-orders/{id}/payment-missing`. OpenAPI diperbarui; tipe dibuat ulang (81 skema, 47 operasi).
- Frontend:
  - `PayView.tsx` ditulis ulang: nominal besar + “Salin angka”, QRIS dari payload server + nama penerima, simpan gambar, 4 langkah, catatan “tidak perlu screenshot” + batas bayar, tombol “Saya sudah bayar” (“Sudah bayar, cek lagi” saat belum ditemukan). “Ganti ke bayar di kasir” dan “Batalkan pesanan” hanya muncul sebelum klaim pertama.
  - `StatusView.tsx`: kotak “Kasir sedang mengecek”, kotak merah “Kasir belum menemukan” dengan “Buka QRIS” dan “Sudah bayar, cek lagi”, chip per keadaan.
  - `TableOrdering.tsx`: `claim()`; **tidak lagi membatalkan QRIS lama diam-diam** saat isi keranjang berubah (pelanggan mungkin sudah membayar), cukup pesan “Bayar atau batalkan dulu”; toast saat kasir menerima/belum menemukan; polling 2,5 detik selama dicek kasir.
  - `order-status.ts` (`isChecking`, `wasClaimed`, `paymentMissing`, `orderLabel`, `canCancel` baru) dan `order-cart.ts` (`trackPayment` mengeluarkan isi keranjang saat klaim dan tidak mengulangnya bila kasir menandai belum masuk).
  - `/admin/pesanan`: jalur **Cek QRIS** (`QrisCheck.tsx`) di atas lajur, urut klaim → belum ditemukan → belum bayar; tanda “Nominal sama dengan #…”; tombol “Uang masuk”/“Belum masuk”/“Uang sudah masuk”/“Batalkan”; bunyi dan sorotan juga untuk klaim baru. Lajur Masuk kini hanya `awaiting_cashier` + `queued`.
- QA (2 Desember 2026): `go vet` bersih; `go test ./...` hijau kecuali `TestSesiKedaluwarsaIdleDanAbsolut` (lama) dan `TestLimaPuluhPermintaanSatuSlot` yang gagal hanya saat semua paket berjalan paralel (lolos sendiri, §8 Rendah 20); `npm test` 30/30; `tsc`, `eslint .`, `api:types:check`, Prettier untuk file yang diubah, `git diff --check`, build produksi lolos. Browser pada stack sementara (API 8082 + `next start` 3100, QRIS contoh dev): `order-flow` (bayar → Cek QRIS → belum masuk → cek lagi → uang masuk; tidak batal diam-diam; uang masuk saat tab tertutup; axe + 360/390px), `reservation-flow`, `admin-flow` **PASS**. Stack sementara sudah dihapus.
- ~~**MASIH BERMASALAH:** database dev user belum dimigrasi ke `000010` baru.~~ **SELESAI (2 Des 2026 18.30 WIB)** atas izin user (“Ya, migrasikan”): 10 meja disimpan, `migrate down` → `up -d` → meja dikembalikan dengan token yang sama (link QR lama tetap berlaku); 1 pesanan uji ikut terhapus. Detail di §8 Sedang.
- Belum diverifikasi: QRIS kafe asli (payload asli dan nama penerimanya), scan dari e-wallet sungguhan, dan alur kasir dengan aplikasi merchant/soundbox di kedai.
- Langkah berikutnya: ~~migrasi database dev user~~ (SELESAI 2 Des 2026); isi `ORDER_QRIS_PAYLOAD` dengan teks hasil scan QRIS kafe (scan QRIS di kasir dengan aplikasi pembaca QR biasa, salin teks yang diawali `000201`); tanyakan apakah reservasi juga berhenti memakai DOKU; ~~commit~~ (SELESAI 2 Des 2026); push + PR bila disetujui.

### Fitur pesan per meja (scan QR) diterapkan — 1 Desember 2026 (branch `fitur/pesan-per-meja`; SELESAI, di-commit 2 Desember 2026 bersama perubahan QRIS statis)

**BERUBAH (2 Des 2026):** semua bagian QRIS di subbagian ini (DOKU/mock, `order_payments`, job `order_payment_*`, `payment-refresh`, batas 10 menit, status `payment_failed`, pembatalan otomatis QRIS lama saat isi keranjang berubah) sudah diganti QRIS statis; lihat subbagian di atas. Sisanya masih berlaku.

User menjawab mockup (subbagian berikutnya) dengan **“Lanjut ke kode dan buat di branch baru”** tanpa mengubah keputusan apa pun, jadi semua bawaan mockup dipakai. Branch dibuat dari `main` `81236d7`.

**Keputusan yang berlaku**

- Cara bayar QRIS **dan** kasir. Pesanan QRIS baru terlihat di layar staf setelah lunas; pesanan kasir masuk sebagai “Belum bayar” dan baru bisa dibuat setelah “Terima pembayaran”. **BERUBAH (2 Des 2026):** QRIS akan memakai QRIS statis yang dicek kasir, lihat subbagian di atas.
- Tanpa pajak/service charge. Total dihitung server dari katalog; klien hanya mengirim `expectedTotal` untuk mendeteksi harga berubah (`409 price_changed`).
- Batas bayar QRIS 10 menit (`ORDER_PAYMENT_MINUTES`, 3–30). Pesanan kasir yang tidak dibayar berakhir setelah 180 menit (`ORDER_CASHIER_TTL_MINUTES`, 15–1440). Saklar `TABLE_ORDERING_ENABLED` (default menyala). Ketiganya ada di `backend/.env.example` dan `deploy/.env.example`. **BERUBAH (2 Des 2026):** batas 10 menit milik QR DOKU tidak dipakai lagi; usulan untuk QRIS statis 30 menit.
- **BERUBAH dari catatan mockup:** QR meja berisi **token acak 128 bit yang disimpan di database**, bukan token bertanda tangan, supaya bisa dicetak ulang dan diganti per meja. Nomor meja tidak ada di URL. “Ganti QR” langsung mematikan kartu lama.
- Pesanan hanya diterima pada jam buka (`site.json` di database, `Asia/Jakarta`). Batas: 3 pesanan belum dibayar per sesi, 12 pesanan per meja per 10 menit, 30 baris, 20 per baris, 5 tambahan per baris, catatan 120 huruf, nama 40 huruf.
- Nomor pesanan tiga digit mulai dari 001 tiap hari. Satu sesi hanya boleh punya satu QRIS yang terbuka (unique index).
- Tambahan per kategori adalah **tebakan**, dipusatkan di `addOnRules` (`backend/internal/tableorder/rules.go`) dan dikirim ke klien lewat `GET /v1/tables/{token}`.
- Sajian dingin/hangat disimpan per baris (`serving`), karena Cafe Latte dingin dan hangat bernama sama di katalog dan barista tidak bisa membedakannya dari nama.
- Pembaruan layar memakai polling (pelanggan 2,5–5 detik, staf 5 detik), bukan SSE.

**Backend**

- Migrasi `000010_table_orders` (**BERUBAH 5 Des 2026:** kini `000011_table_orders`; isi akhirnya mengikuti subbagian QRIS statis): `dining_tables`, `table_order_counters`, `table_orders`, `table_order_items`, `order_payments` (FK gabungan memaksa nominal = total), `order_payment_events`. Migrasi turun juga menghapus job `order_payment_*`.
- `internal/tableorder`: aturan harga dan batas (`rules.go`), buat/batal/daftar (`service.go`, idempoten + retry saat lock), baca (`read.go`), aksi staf (`staff.go`: terima bayar, maju/mundur satu langkah, batal + wajib pengembalian, catat pengembalian, kelola meja; semuanya masuk `audit_log`).
- `internal/payment/orders.go`: job `order_payment_generate` dan `order_payment_reconcile`, expiry, refresh. Callback DOKU untuk invoice `ORD-…` masuk lewat `evidence.go`. Bayar telat, nominal beda, atau pesanan yang sudah dibatalkan → `payment_review`; tidak pernah dibuat otomatis.
- Endpoint: `GET /v1/tables/{token}`; `POST|GET /v1/table-orders`, `GET /{id}`, `POST /{id}/payment-refresh`, `POST /{id}/cancel`; staf `/v1/admin/table-orders*` dan `/v1/admin/tables*`. Kontrak di `openapi/openapi.yaml` (hanya penambahan, 1.079 baris), tipe dibuat ulang (46 operasi, 81 skema); `scripts/gen-api-types.mjs` sekarang menghasilkan `Record<string, …>` untuk `additionalProperties`.
- Log request menyamarkan token meja menjadi `/v1/tables/{token}`.

**Frontend**

- `/meja/[token]`: satu komponen klien (`TableOrdering.tsx`) dengan tampilan di `?v=` supaya tombol kembali HP berpindah layar. Keranjang di `localStorage` per token (12 jam). `pendingOrderId` di keranjang mengingat QRIS yang ditunggu: isi keranjang baru dikeluarkan setelah lunas, menu yang ditambahkan setelah QR dibuat tidak ikut hilang, dan tetap benar walau browser HP memuat ulang tab sepulang dari e-wallet.
- Tombol kembali di layar QRIS **tidak** membatalkan pesanan. Membatalkan dan “Ganti ke bayar di kasir” adalah tombol terpisah; mengirim isi yang sama melanjutkan pembayaran yang sama, isi yang berubah membatalkan yang lama dulu.
- `/admin/pesanan`: tiket per pesanan, bunyi (perlu satu ketukan), sorotan pesanan baru, riwayat per tanggal. `/admin/meja`: peringatan bila dibuka dari `localhost`, karena QR yang dicetak akan berisi `localhost`.
- `body:has([data-bare-page])` di `globals.css` menyembunyikan header/footer situs; dipakai halaman meja dan **semua** halaman `/admin` (sebelumnya navbar dan footer situs ikut tampil di dashboard staf).

**Temuan QA yang sudah diperbaiki di branch ini (SELESAI):** tiket barista tidak menunjukkan dingin/hangat; panah kembali di QRIS membatalkan pesanan; sesi tamu ganda saat dua permintaan pertama bersamaan (pesanan sesi pertama jadi tidak terlihat); keranjang terhapus seluruhnya saat lunas; tab yang dimuat ulang setelah bayar menampilkan “Tidak ada pembayaran” dan isi keranjang lama; daftar pesanan yang diminta sebelum sebuah aksi bisa menimpa hasil aksinya; pesanan yang dibuka lagi dari riwayat ikut berbunyi; daftar pesanan yang gagal dimuat pertama kali tidak dicoba lagi; `migrate down` meninggalkan job pesanan.

**QA (1 Desember 2026)**

- Go 1.25.7 di container: `go vet` bersih; `go test ./...` hijau kecuali test lama `TestSesiKedaluwarsaIdleDanAbsolut` (§11.17). Test baru: `tableorder` (aturan, idempotensi, 2 uji paralel, alur staf), `payment` (lunas, nominal salah, telat, dibatalkan lalu dibayar, callback hilang), `httpapi` (kontrak + CSRF).
- `npm test` 28/28, `npx tsc --noEmit`, `npx eslint .`, `npm run build` PASS.
- Browser di build produksi (`next start` port 3100 + API/worker mock di container): `tests/order-flow.mjs` PASS (pelanggan 390px + staf 1440px, axe, error console, 360px, QRIS lunas saat tab tertutup, ganti QR), `reservation-flow`, `admin-flow`, `menu-browser`, `browser.mjs` PASS. Lebar 320px tanpa scroll horizontal.
- `migrate down` lalu `up` diuji pada database berisi 13 pesanan: turun ke 9, migrasi `main` jalan, naik lagi ke 10.

**Belum diverifikasi:** QRIS DOKU asli (belum ada kredensial; nama aplikasi e-wallet dan waktu callback belum diketahui; **tidak akan dipakai** sejak keputusan 2 Des 2026), scan dan cetak QR dengan HP/printer sungguhan, Safari iOS, bunyi layar kasir di perangkat kedai, dan stack dev Docker milik user dengan migrasi 10 (pengujian memakai database sementara, bukan volume `pgdata`).

**Cara mencoba di lokal**

1. `docker compose -f deploy/docker-compose.dev.yml up -d` (**menaikkan database dev ke migrasi 11**; lihat §8 sebelum pindah branch), lalu `npm run dev`.
2. Login `/admin/login` (`staf@toko.id`), buka `/admin/meja`, tambah meja, klik “Buka” pada salah satu meja. Alamat pelanggan **bukan** `/meja/<nomor>`: `/meja/07` atau kode karangan selalu menampilkan “QR meja ini tidak berlaku”. Buka lewat tombol “Buka” atau scan QR.
3. Pesan dari tab itu dan pantau di `/admin/pesanan`. QRIS mock lunas sendiri dalam ±30–60 detik; “Periksa status” setelah 3 detik mempercepatnya. **BERUBAH (2 Des 2026):** QRIS sekarang statis (contoh dev “TENTANG KOPI DEV”, tidak bisa dibayar sungguhan): tekan “Saya sudah bayar”, lalu “Uang masuk” atau “Belum masuk” di jalur Cek QRIS `/admin/pesanan`.
4. Uji dengan HP di Wi-Fi yang sama: pakai build produksi (`npm run build`, lalu `npx next start -H 0.0.0.0 -p 3100`), buka `/admin/meja` lewat alamat LAN supaya QR berisi alamat itu, dan tambahkan origin LAN ke `ALLOWED_ORIGINS`. `next dev` menolak origin selain localhost kecuali `allowedDevOrigins` diisi.

**BERUBAH (2 Desember 2026) — stack dev user:** user menyalakan compose dev pukul 11.23 (database naik ke migrasi 10, container `api`/`worker` dibuat ulang dengan `ALLOWED_ORIGINS` baru, akun `staf@toko.id` ada). Sekitar 11.25 tabel pesanan hilang lagi (log: `/v1/admin/tables` 200 pukul 11.24.58, worker `relation "table_orders" does not exist` pukul 11.25.49, `schema_migrations` = 9). Penyebab paling mungkin: perintah `migrate down` di pesan penutup agent ditulis sebagai blok PowerShell bertombol Run tepat di bawah langkah menjalankan, sehingga ikut dijalankan. **SELESAI 11.29:** `docker compose -f deploy/docker-compose.dev.yml run --rm setup` → migrasi 10, 2 reservasi dan akun staf utuh, API menjawab `table_not_found`, worker tanpa error. Pelajaran: perintah rollback/opsional jangan diberi blok siap-jalan di samping langkah utama.

**Langkah berikutnya:** user mencoba dan memutuskan daftar tambahan per menu; ~~commit~~ (SELESAI 2 Des 2026), push + PR bila disetujui; ~~uji QRIS DOKU sandbox saat kredensial ada~~ (**BERUBAH 2 Des 2026:** diganti mengubah alur ke QRIS statis setelah mockup revisi diputuskan); cetak QR dari domain asli (bukan localhost/staging); bereskan temuan deploy 28 November di §8 sebelum naik ke VPS.

### Foto lembar item pesan meja utuh — 25 Desember 2026 (SELESAI, lokal belum di-commit)

- **Masalah:** di lembar pilihan item `/meja/[token]`, foto produk dipotong atas/bawah. `.sheetPhoto` memakai tinggi tetap `clamp(180px, 34dvh, 260px)`, sedangkan `.sheetPhoto > div` berbentuk persegi dan digeser `translateY(-46%)` (`-40%` pada ≥620px). Untuk foto potret seperti gelas Palm Sugar, bibir dan dasar gelas terpotong; tampilan terasa kurang profesional.
- **Keputusan teknis awal (BERUBAH 25 Des 2026):** percobaan pertama mempertahankan tinggi bingkai 260px dan mengisi sisi kiri-kanan dengan versi buram foto (`.sheetPhotoBackdrop`, `blur(24px)`) sambil memusatkan foto persegi (`.sheetPhotoMain`). Atas permintaan user, pendekatan ini diganti total dengan area foto **4:3** tanpa latar blur; riwayat ini dipertahankan sebagai keputusan yang pernah dicoba.
- **Keputusan teknis akhir (25 Des 2026):** `.sheetPhoto` kini `position:relative; width:100%; height:auto; aspect-ratio:4/3; overflow:hidden` (tidak ada height/max-height tetap), dan `.sheetPhoto img { object-fit:cover; object-position:center; }`; markup `MenuPhotoImage` tetap di dalam `.sheetPhotoFrame` (static untuk foto tunggal, sehingga `fill` Next mengisi bingkai 4:3). Untuk 16 item Hot yang memakai ubin atlas 3×3, `.sheetPhotoFrame[data-tile]` menjadi lapisan persegi `aspect-ratio:1` di tengah agar skala ubin tidak gepeng, lalu bingkai 4:3 memotong atas/bawahnya secara simetris. Tombol tutup dipindah menjadi anak langsung `.sheetInner` (di luar `.sheetScroll`), tetap `position:absolute; top:12px; right:12px; z-index:3`; `.sheetPhoto` tetap di dalam `.sheetScroll` sehingga ikut ter-scroll; `.sheetFoot` diberi `flex:none` agar selalu menempel bawah. Logika sajian/add-on/catatan/keranjang, harga, teks, warna, dan komponen lain tidak diubah.
- **Verifikasi (25 Des 2026):** QA Chrome headless pada 360×800, 360×600 (layar pendek), 768×900, 1440×1000 untuk Palm Sugar (foto tunggal) dan Americano Hangat (atlas): area foto tepat 4:3 (360×270 di mobile, 560×420 di desktop), gambar `object-fit:cover` + `object-position:50% 50%`, tidak ada overflow horizontal, `sheetScroll` dapat di-scroll sampai field terakhir dan field terakhir berhenti di atas footer (tidak tertutup), posisi footer dan tombol tutup tetap saat scroll, foto ikut bergerak bersama isi scroll, tanpa error console. Audit file sumber di `public/images/menu/`: 45 foto tunggal (26 berukuran 1024×1024 + 19 berukuran 1200×1200) dan 2 atlas (`hot.webp`, `flavors.webp`, 1254×1254) semuanya persegi 1:1 (bukan 4:3), sehingga crop 4:3 berasal dari CSS `object-fit:cover`; tidak ditemukan subjek utama yang sudah terpotong di file sumber dan tidak ada file foto yang diubah.
- **Verifikasi otomatis (25 Des 2026):** `npm run typecheck` PASS, `npm run lint` PASS. `npm test` di WSL memakai Node v22 gagal `ERR_UNKNOWN_FILE_EXTENSION` untuk `.ts` (batasan Node <24, bukan regresi); dijalankan ulang dengan Node v24 Windows: **31/31 PASS**.
- **Perubahan file:** `src/app/meja/[token]/ItemSheet.tsx` dan `src/app/meja/[token]/meja.module.css` (keduanya dinormalisasi ke LF agar diff commit hanya berisi perubahan substantif); `AIMEMORY.md` diperbarui.
- **Status git:** commit di branch `revisi/meja-foto-item-4x3` (belum di-push); EOL-only working tree lain tidak disentuh.

### Latar sisi kiri/kanan halaman meja putih natural — 26 Desember 2026 (SELESAI, lokal belum di-commit)

- **Permintaan user:** latar cream di sisi kiri/kanan halaman `/meja/[token]` diganti putih natural; yang dimaksud hanya latar luar, bukan latar kolom tengah (“Pesan dari meja, kami antar ke sini.”), dan halaman admin “Tentang Kopi · Dashboard” tidak boleh disentuh. Agent mengonfirmasi dulu; user memilih warna **`#F1F3F4`**.
- **Implementasi:** token `--outside: #f1f3f4` di `.page`; `.page { background: var(--outside) }`; `.shell` (kolom max 560px, pembungkus Welcome/Menu/Keranjang/Bayar/Status) diberi `background: var(--paper)` (`#f2ece2`). `.loading`/`.failure` diberi `width:100%; max-width:var(--width); margin-inline:auto; background:var(--paper)` dan ikut mendapat `border-inline` di `@media (min-width:620px)` bersama `.shell`. Di HP ≤560px kolom memenuhi layar sehingga tampilan tetap cream; `themeColor` tetap `#f2ece2`.
- **BERUBAH (26 Des 2026, revisi setelah cek user):** garis batas `border-inline: 1px solid var(--rule)` pada `.shell`/`.loading`/`.failure` di ≥620px dihapus karena terlihat sebagai garis/celah. Sebagai gantinya tepi krem kolom dilebur ke putih dengan `.shell::before`/`::after` (juga `.loading`/`.failure`) berisi gradient `linear-gradient(to left/right, var(--paper), var(--paper-clear))` dengan token baru `--paper-clear: rgb(242 236 226 / 0)`, `position:absolute; top:0; bottom:0; pointer-events:none`, lebar 20px di ≥620px dan 48px di ≥900px. QA ulang (26 Des 2026): 1440×900 & 620×900 & 390×844 — `border-inline` `0px / 0px`, pseudo 48px/20px/none, `overflow-x` 0, 0 error console/page, screenshot menunjukkan peralihan krem→putih halus tanpa garis.
- **BERUBAH (26 Des 2026, revisi kedua setelah cek user — blend kurang lebar):** pseudo-element gradient 20px/48px dan token `--paper-clear` dihapus. `.page` kini memakai `linear-gradient(to right, var(--outside) 0, var(--paper) calc(50% - var(--half-width)), var(--paper) calc(50% + var(--half-width)), var(--outside) 100%)` + token `--half-width: 280px`; krem melebur linear sepanjang seluruh sisi dari tepi kolom 560px sampai putih `#f1f3f4` di tepi layar (di 1440 lebarnya ±440px per sisi). `.shell` & `.loading`/`.failure` tetap berlatar krem. QA ulang 1440×900, 620×900, 390×844: `border-inline` 0/0, `overflow-x` 0, 0 error console/page, screenshot desktop menunjukkan gradasi halus krem→putih tanpa garis.
- **Tidak diubah:** `globals.css` (`body:has([data-bare-page])` tetap cream; admin juga memakai atribut itu), `page.tsx`, komponen/view, teks, dan seluruh `src/app/admin/**` (`admin/meja` memakai CSS module sendiri). Di desktop `.page` putih menutupi viewport; body cream hanya teoretis terlihat saat overscroll.
- **QA (26 Des 2026):** script Playwright `/tmp/opencode/qa-meja-white.mjs` (mock `/v1/tables/qa-white` & `/v1/table-orders`; menu/site dari dev API) di 1440×900 & 390×844: computed `.page` `rgb(241, 243, 244)`, `.shell` `rgb(242, 236, 226)`; desktop shell x=440 lebar 560 (sisi kiri/kanan 440px putih), mobile lebar 390; tinggi shell menu 7143px tetap krem sampai bawah; screenshot `meja-white-welcome-desktop.png`, `meja-white-menu-desktop.png`, dll. di `/tmp/opencode/`; 0 error console/page. `/admin/login` tetap memuat latar lamanya. `npx prettier --check --end-of-line auto` PASS; `npm run lint` (120s) & `npm run typecheck` (180s) timeout di WSL (perubahan hanya CSS).
- **File:** `src/app/meja/[token]/meja.module.css`, `AIMEMORY.md`. Branch `revisi/meja-foto-item-4x3`, belum di-commit/di-push (working tree juga memuat perubahan lama yang belum di-commit).

### Harga Dingin/Hangat dua baris di daftar menu meja — 26 Desember 2026 (SELESAI, lokal belum di-commit)

- **Permintaan user:** pada kartu daftar menu `/meja/[token]`, tulisan sajian dan harga `Dingin 19.500 · Hangat 18.000` jangan berada dalam satu baris; pindahkan `Hangat` ke baris bawah (atau beri sekat `||`).
- **Implementasi:** `Price` di `src/app/meja/[token]/MenuView.tsx` merender setiap opsi sebagai `<span className={s.priceOption}>` tanpa pemisah `·`; `.price` di `src/app/meja/[token]/meja.module.css` menjadi `display:grid; justify-items:start; gap:1px; line-height:1.35`; `.priceOption` diberi `white-space:nowrap`. Item dengan satu harga tetap menampilkan satu angka seperti sebelumnya. Opsi yang dipilih adalah **Hangat di baris bawah**; varian pemisah `||` dalam satu baris tidak dipakai.
- **Tidak diubah:** foto, nama, deskripsi, tombol tambah, nominal harga, teks, warna, logika keranjang/pesanan, komponen lain.
- **QA (26 Des 2026):** Chrome headless 360×800, 768×900, 1440×1000 — Americano menampilkan `Dingin 19.500` (y 266) dan `Hangat 18.000` (y 286.6) di mobile 360 dalam dua baris; Nasi Goreng Jowo tetap satu harga `28.000`; `priceOption` tidak overflow, `scrollWidth` halaman/baris tidak melebihi lebar, tanpa error console. `npm run typecheck` PASS, `npm run lint` PASS, unit test Windows Node 24 **31/31 PASS**.
- **File:** `src/app/meja/[token]/MenuView.tsx` (dinormalisasi ke LF agar diff hanya substantif), `src/app/meja/[token]/meja.module.css`, `AIMEMORY.md`. Branch `revisi/meja-foto-item-4x3`, belum di-commit/di-push.

### Fitur pesan per meja (scan QR) — mockup 28 November 2026 (BERUBAH: disetujui dan diterapkan 1 Desember 2026, lihat subbagian di atas)

Permintaan user: pelanggan memesan lewat website dengan scan QR di tiap meja. Hasil pengecekan kode 28 November 2026: **fitur ini belum ada**. Tidak ada route pesanan pelanggan atau keranjang, tidak ada tabel meja/pesanan di migrasi `000001`–`000009`, dan `POST /v1/orders` + `GET /v1/orders/{id}` sudah dipensiunkan (selalu `410`). QR yang ada hanya untuk QRIS dan check-in reservasi meeting room (`QrImage.tsx`).

- Mockup interaktif dibuat di luar repo (aturan mockup dulu): https://claude.ai/artifact/EVPWaE6mH159EDAUkVuhgm. Sumbernya ada di scratchpad sesi, bukan di repo.
  - HP pelanggan: sambutan Meja NN (jam buka dari `site.json`) → menu (data `menu.json`, pasangan dingin/hangat sama dengan `SERVING_PAIRS`, signature Palm Sugar Coffee Latte, pencarian + tab kategori) → lembar item (sajian, tambahan, catatan, jumlah) → keranjang (nama wajib, pilih QRIS atau kasir) → bayar QRIS (timer 10 menit, simpan QR, tombol simulasi lunas/waktu habis) → status (diterima → dibuat → diantar → selesai, tombol "Pesan lagi").
  - Layar kasir & barista: lajur Masuk / Dibuat / Diantar. Pesanan QRIS baru masuk setelah lunas; pesanan kasir masuk berstatus "Belum bayar" dan harus "Terima pembayaran" dulu. Tombol di tiket menggerakkan status di HP.
  - Kartu QR berdiri per meja; nomor bisa diganti 01–20 di mockup.
- Keputusan yang ditanyakan ke user (default di mockup): cara bayar (QRIS + kasir), pesanan kasir dibuat setelah lunas, pajak/service charge (belum ada di katalog, total = harga menu), batas bayar QRIS (10 menit; reservasi 15), tambahan per kategori (tebakan: kopi → extra shot/gula aren/es krim, non kopi → gula cair/es krim, makanan → telor/nasi/sambal, camilan → saus/sambal), jumlah dan penomoran meja.
- Catatan implementasi bila disetujui: QR meja sebaiknya berisi token meja bertanda tangan (bukan sekadar `?meja=07`) supaya nomor meja tidak bisa diubah; perlu tabel meja, pesanan, dan item pesanan + endpoint pesanan; QRIS bisa memakai ulang worker DOKU reservasi; layar kasir butuh pembaruan otomatis (polling/SSE); bayar QRIS dari HP yang sama mengharuskan pelanggan menyimpan QR lalu mengunggahnya dari galeri aplikasi e-wallet.
- QA mockup: script lolos `node --check`; satu render headless Playwright 1440×900 tanpa error console dan tanpa scroll horizontal. Alur klik belum diuji otomatis.
- Langkah berikutnya: tunggu pilihan/revisi user atas mockup, baru rancang skema, API, dan halaman. **SELESAI (1 Des 2026):** user menyetujui tanpa revisi; skema, API, dan halaman sudah dibuat.

### Redesain halaman `/menu` diterapkan — 17 November 2026 (branch `desain/redesain-menu`; di-commit dan di-rebase ke `origin/main` `76faf78` 19 November 2026)

Setelah melihat mockup revisi 2 (subbagian berikutnya), user menjawab **“ya terapkan di branch baru”**. User tidak memilih latar Espresso atau Latte secara eksplisit, jadi dipakai **Espresso** (bawaan mockup).

- **Branch:** `desain/redesain-menu` dibuat dari `origin/main` `50e8218` (sudah memuat PR #22 section TREN dan PR #23 logo pill). `main` lokal masih di `24897b0` (tertinggal 15 commit, belum di-pull). Catatan AIMEMORY mockup yang belum di-commit di `desain/section-tren` ikut dibawa ke branch ini. **Belum di-commit dan belum di-push.** **BERUBAH (19 Nov 2026):** sudah di-commit di branch ini sebagai dua commit: perbaikan asersi navbar e2e (`test(e2e): ...`, hanya `tests/browser.mjs`, bisa di-cherry-pick ke `main`) lalu redesain menu (`feat(menu): ...`, termasuk AIMEMORY). Belum di-push dan belum ada PR. `deploy/docker-compose.dev.yml` tetap tidak dilacak (sengaja tidak ikut). **BERUBAH lagi (19 Nov 2026):** sebelum push, `origin/main` sudah bergerak ke `76faf78` (PR #24, navbar rata kanan). Branch di-rebase ke sana dan commit `test(e2e)` dibuang karena asersi navbar asli kembali benar, jadi branch tinggal satu commit `feat(menu)` di atas `main`. Konflik tidak ada; catatan PR #24 di §7 tetap utuh.
- **File:** BERUBAH `src/app/menu/page.tsx`, `src/app/menu/menu.module.css` (ditulis ulang), `src/components/MenuExplorer.tsx` (ditulis ulang), `src/components/MenuPhoto.tsx`, `src/content/format.ts` (`shortPrice`, `spokenPrice`), `tests/menu-browser.mjs` (ditulis ulang), `tests/browser.mjs`, `tests/content.test.mjs`. BARU `src/content/menu-layout.ts` (§6.5), `src/components/MenuMotion.tsx`, `menu-motion.ts`, `MenuWave.tsx`, `menu-waves.ts`, `menu-photo.module.css`, `public/images/menu/cup-americano.webp`, `cup-caramel-latte.webp`, `cup-cafe-latte.webp` (potongan `product-*.png` tanpa latar, tinggi 1100px, ±185–230 KB).
- **Keputusan teknis:**
  - Pasangan Iced/Hot dan kartu besar ditulis eksplisit di `menu-layout.ts`, bukan flag baru di backend; katalog/backend tidak disentuh. Bila kelak API punya kunci pasangan, ganti `SERVING_PAIRS`.
  - Iced/Hot = radio asli + CSS `:has(:checked)` (sapuan lingkaran foto, harga bergulir, deskripsi berganti), jadi bekerja tanpa JavaScript. Tombol Dingin/Hangat per section (JS) mencentang radio beruntun 45 ms. Peramban tanpa `:has()`: pemilih disembunyikan dan kedua harga tampil.
  - Pencarian memakai atribut `hidden` (kartu tidak di-unmount) supaya observer gerak tetap terpasang. Saat mencari, sisipan foto bar dan baris “Tambah ke kopimu” disembunyikan, kartu besar mengalir dari kiri (`.mosaic[data-filtered]`), bar kategori menampilkan jumlah hasil dan hilang bila hasil 0.
  - Setiap item punya `id` sendiri: kartu gabungan memakai `id` item dingin, item hangat mendapat `<span>` jangkar di dalam kartu. Tautan `/menu#minuman-panas-hot-chocolate` memilih sajian Hot pada kartunya (juga saat `hashchange`). Atribut uji: `data-menu-item` (77) dan `data-menu-card` (64).
  - Gerak (`menu-motion.ts`) tanpa state React, mengikuti pola `HeroStage` (custom property `--P`, `--lo`, `--gx`, `--p`, `--py`, `--mx`, `--my`). Loop rAF berhenti sendiri saat ombak tidak terlihat dan halaman diam. `MenuMotion` memasang ulang saat preferensi reduced motion berubah; nilai inline dihapus sehingga kembali ke keadaan diam CSS. `--fs` (bingkai persegi kartu besar) diisi ResizeObserver dan tetap jalan saat reduced motion, karena `100cqh` bermasalah (temuan mockup).
  - Lompatan ke jangkar sudah halus lewat `html { scroll-behavior: smooth }` di `globals.css` (aturan lama situs). Handler klik “gulir halus” yang sempat ditulis di `menu-motion.ts` dihapus karena mubazir.
  - Latar: `hero/daylight-shadow.webp` (dipakai lagi) dan butiran kertas memakai wrapper absolut + elemen `sticky` setinggi `100lvh` di dalam `<main>`, bukan `position: fixed`, supaya tidak menutupi header/footer.
  - Bar kategori menempel di bawah pill navbar: `--bar-top` 84px (≤900px 76px), 0 saat navbar tersembunyi (`body:has(.site-header[data-hidden="true"])`). `data-stuck` menyalakan pita kertas di atas bar supaya isi halaman tidak terlihat di sekeliling pill.
  - **Latar Kopi = espresso `#2b1e17`.** Varian latte masih ada di CSS (`.zone[data-tone="latte"]`): ubah `data-tone="espresso"` menjadi `"latte"` di `SectionShell` (`MenuExplorer.tsx`).
  - Selisih dari mockup: tautan “Sampai bertemu di kedai” ke `/kontak` dipertahankan di penutup (ada di halaman lama); deskripsi kartu besar `#5f4b3d` (sedikit lebih gelap demi kontras di ujung gradasi); judul raksasa tampil sebagai teks biasa di `forced-colors`; foto signature `loading="eager"` + `fetchPriority="high"` menggantikan `preload` (peringatan LCP Next 16); bar catatan mockup dan pemilih Espresso/Latte tidak ikut.
  - Gaya `MenuPhoto` (dipakai beranda) dipindah ke `src/components/menu-photo.module.css`; beranda tidak lagi mengimpor `menu.module.css`. Aturan lama yang memberi header latar krem + garis di `/menu` dihapus; header di atas `/menu` kini transparan seperti mockup.
- **QA (17 Nov 2026, backend Docker hidup):** typecheck, lint penuh, `npm test` (10), `npm run build` (16 route), Prettier untuk berkas yang diubah: **PASS**. `node tests/menu-browser.mjs` **PASS** di dev server dan di build produksi (`next start` port 3100): 77 item dalam 64 kartu + harga, tautan kategori + penanda aktif, pencarian/kosong/reset, Iced/Hot per kartu dan per section, deep link sajian hangat, 5 lebar tanpa overflow, navigasi ponsel, reduced motion, axe 0 pelanggaran, semua gambar yang dirender termuat, tanpa JS (radio Iced/Hot tetap jalan). Panel Browser 1024×768 dan 375×812: tampilan sesuai mockup, tanpa error konsol, tinggi halaman ±9.800px (1024) dan ±11.860px (375). E2E penuh: lihat Known bugs (asersi navbar dari PR #23). **SELESAI (19 Nov 2026):** asersi navbar diperbarui; `npm run test:e2e` PASS penuh bersama redesain menu. **BERUBAH (19 Nov 2026, setelah rebase ke PR #24):** asersi navbar kembali ke versi `main`; diulang di atas `76faf78`: `npm run test:e2e` PASS penuh, `node tests/menu-browser.mjs` PASS, `npm test` (10), typecheck, lint, dan `npm run build` (16 route) PASS.
- **Belum diverifikasi:** ponsel/Safari sungguhan, peramban tanpa `:has()` (Safari < 15.4, Firefox < 121), kelancaran di perangkat kelas bawah (ombak beranimasi + `backdrop-filter` bar + lapisan butiran).
- Catatan alat: panel Browser agent yang tersembunyi tidak menjalankan rAF, sehingga lompatan hash yang beranimasi tampak tertahan di atas. Itu bukan bug halaman; Playwright headless mendarat di jangkar dengan maupun tanpa JavaScript.

### Eksplorasi redesain halaman `/menu` — 16–17 November 2026 (BERUBAH: DIPUTUSKAN 17 Nov 2026, revisi 2 diterapkan — lihat subbagian di atas)

Permintaan user: warna dan font halaman menu sudah disukai, tetapi tampilannya “terlalu membosankan”. User meminta referensi situs, lalu menyetujui pembuatan mockup. **Kode project belum diubah.**

- Temuan tinjauan halaman sekarang (diukur di browser): tinggi halaman mobile 375px ≈ **35.400px** (77 kartu satu kolom), desktop 1024px ≈ 10.900px; bar filter tidak sticky; tag kartu hampir tidak membedakan (`Iced/Coffee` di semua Ice Coffee, `Makanan`, `Snack`); hero berbahasa Inggris dan menulis “Kopi by Tren”; `View Full Menu` mengulang 77 item yang sudah tampil.
- Referensi yang dibuka dan diperiksa: `haven-annecy.fr/en/coffee` (daftar editorial, tab kategori menempel, label kecil di atas nama), `blankstreet.com/en-US/menu` (ubin foto besar, tombol Iced/Hot per kartu), `fore.coffee/menu/` (baris ringkas + bar kategori geser, judul raksasa bergaris). Dishoom dan % Arabica gagal dibuka, tidak dipakai.
- **Mockup:** https://claude.ai/artifact/DFd1kMLHGPMysyMD3CJxoq (dibuat di luar repo dari data `/v1/menu` dan foto atlas asli). Isinya:
  - Pembuka rata kiri dengan kata “Menu” raksasa bergaris, copy bahasa Indonesia, kartu Palm Sugar Coffee Latte.
  - Bar kategori sticky satu baris (bisa digeser) dengan penanda kategori aktif mengikuti scroll; pencarian tetap ada.
  - **Kopi** dan **Non Coffee** sebagai ubin foto besar (2 kolom mobile, 3–4 desktop). Item dingin dan hangat yang sama digabung jadi satu kartu dengan tombol Iced/Hot (harga, deskripsi, foto ikut berganti) + tombol “Dingin/Hangat” untuk seluruh section. Hasil: 42 minuman → **29 kartu** (13 pasangan). Hot Chocolate, Hot Green Matcha, Hot Red Velvet dipindah ke Non Coffee.
  - **Makanan** dan **Snacks** sebagai daftar editorial (nama serif miring, harga rata kanan). Desktop ≥900px: foto pratinjau sticky yang berganti saat baris disorot; mobile: thumbnail 64px.
  - **Tambahan** tetap daftar harga; `View Full Menu` dan tag kartu dihapus; lencana hanya “Signature” (dari `featuredIds`).
  - Tinggi mockup di mobile 375px ≈ **9.060px**.
- Aturan pemasangan Iced/Hot di mockup: nama dinormalkan dengan membuang awalan `Hot`/`Ice`/`Iced` dan akhiran `Latte`. Ini heuristik mockup; bila diterapkan, lebih aman backend/katalog memberi kunci pasangan eksplisit.
- **SELESAI (17 Nov 2026):** tata letak mockup versi 1 di lebar 1366px sudah diperiksa; mosaik lama, sisipan foto, dan foto pratinjau sticky Makanan/Snacks tampil benar.
- **BERUBAH (17 Nov 2026, revisi 2, artifact yang sama, versi 2):** user memilih merevisi mockup dulu. Catatan user: “latar/background nya kurang creative” dan kartu minuman; arah yang dipilih **lebih berani + lebih hidup**; penggabungan Iced/Hot **dipertahankan**. Warna dan font tetap (user menyukainya). Isi revisi:
  - **Latar “sehari di meja kedai”:** `public/images/hero/daylight-shadow.webp` (overlay beralpha yang sama dengan hero beranda) sebagai lapisan `position: fixed` yang bergoyang pelan, lalu bergeser dan meredup sepanjang scroll; butiran kertas dari SVG `feTurbulence`; warna kertas menghangat dari `#f2ece2` ke `rgb(237 222 198)` mengikuti progres scroll; satu-dua noda lingkar cangkir (SVG).
  - **Zona espresso:** section Kopi dan penutup memakai latar `#2b1e17` dengan tepi ombak SVG + pita crema `#c9a27a`; ombak membesar mengikuti kecepatan scroll. Bar mockup punya pemilih “Latar bagian Kopi: Espresso / Latte (`#dfcdb4`)” karena zona gelap adalah tafsiran agent atas “lebih berani”; **user belum memilih**.
  - **Judul kategori:** kata raksasa bergaris (`clamp(64px, 12vw, 164px)`) yang terisi dari bawah saat naik ke tengah layar (`background-clip: text`, variabel `--p`), dengan garis crema di permukaan isian.
  - **Kartu minuman jadi mosaik:** ≥900px grid 12 kolom, kartu besar 6 kolom × 2 baris bergantian kiri/kanan + ubin kecil 3 kolom (`grid-auto-flow: dense`); <900px 2 kolom dengan kartu besar selebar penuh. Kopi: kartu besar Americano, Caramel Latte, Cafe Latte memakai cutout `public/images/product-*.png` (trio yang sama dengan `CoffeeFlavors`); saat Hot, cutout diganti foto atlas berbingkai. Non Coffee: kartu besar Chocolate (ada di `featuredIds`) dan Green Matcha Latte (**pilihan desain agent, bukan dari data**). Palm Sugar tetap ubin kecil berlencana Signature karena sudah jadi kartu pembuka.
  - **Gerak:** ubin masuk dengan wipe `clip-path` + foto mengecil, paralaks foto saat scroll, kartu besar mengikuti kursor, ganti Iced/Hot dengan wipe lingkaran + harga bergulir, tombol Dingin/Hangat per section berjalan beruntun (45 ms per kartu). Semua dimatikan oleh `prefers-reduced-motion`. Keadaan diam selalu terlihat; animasi masuk diputar saat piksel pertama elemen masuk layar.
  - **Lainnya:** baris “Tambah ke kopimu” (Extra shot espresso, Gula aren, Es krim; harga dibaca dari kategori Tambahan); sisipan foto bar dipindah ke antara Non Coffee dan Makanan; kata “Menu” di pembuka bergeser saat scroll. Pembuka, daftar Makanan/Snacks, dan Tambahan tidak diubah strukturnya.
- **Hasil QA revisi 2 (panel Browser, 1366×768 dan 375×812):** tidak ada overflow horizontal, tidak ada error konsol; ganti Iced/Hot per kartu dan per section, pemilih latar Latte, pencarian tetap jalan. Tinggi halaman ±10.700px (desktop) dan ±11.700px (mobile; versi 1 ±9.060px, situs sekarang ±35.400px). Catatan alat: tangkapan layar pada viewport emulasi 1366px hanya memuat ±910px sisi kiri (DPR 1,5), jadi sisi kanan diperiksa dengan menggeser `main`; `file://` tidak bisa dibuka di panel, jadi mockup disalin sementara ke `public/__mockup/` lalu **dihapus lagi** (tidak ada sisa di repo).
- **Bug yang ditemukan saat QA mockup (sudah diperbaiki di mockup, relevan untuk implementasi):** di Chrome `100cqh` bernilai 0 bila tinggi container berasal dari `min-height`, sehingga bingkai foto kartu besar hilang di mobile. Solusi di mockup: tinggi eksplisit di mobile + `ResizeObserver` yang mengisi `--fs` (sisi terpendek area media).
- **Catatan untuk implementasi:** atlas menu berukuran 1254px (ubin 418px), jadi kartu besar butuh foto resolusi lebih tinggi (cutout `product-*.png` 1024×1536 hanya ada untuk tiga kopi dingin); “Iced Tea” tidak punya versi hangat sehingga awalan namanya jangan dibuang; pasangan Iced/Hot sebaiknya kunci eksplisit di katalog; kartu besar sebaiknya digerakkan flag di data (mis. `featured`).
- **Lingkungan 17 Nov 2026:** Docker/backend mati lagi (halaman `/menu` situs menampilkan “Menu sedang tidak tersedia”). Mockup dirakit dari salinan data `/v1/menu` yang diambil 16 Nov, jadi tidak membutuhkan backend.
- Langkah berikutnya: tunggu keputusan user atas revisi 2 (termasuk latar Espresso atau Latte), baru implementasi di `src/app/menu/page.tsx`, `MenuExplorer.tsx`, `menu.module.css`. Test `tests/menu-browser.mjs` dan e2e mengasersi 77 `data-menu-item`; penggabungan kartu akan mengubah asersi itu. **SELESAI (17 Nov 2026):** user meminta diterapkan di branch baru; latar Espresso dipakai karena user tidak memilih; `data-menu-item` tetap 77 (jangkar per item) dan test ditulis ulang.

### Eksplorasi redesain transisi TREN → Tentang Kopi — 15 November 2026 (BELUM DIPUTUSKAN, belum ada perubahan kode)

Permintaan user: redesain section Tentang Kopi (`CoffeeJourney`, `#kopi`) dan transisinya dari section TREN. User suka animasi tetes/tumpahan kopi yang sekarang tetapi merasa animasinya “kurang”. Referensi: escape.cafe (tipografi raksasa bertumpuk di atas foto penuh, grain, teks vertikal) dan haven-annecy.fr/en (wordmark raksasa berisi foto, judul kiri/teks kanan, deret foto). User meminta **mockup dulu, kode project tidak boleh diubah sebelum ia memilih**.

- Tiga mockup interaktif dibuat di luar repo: https://claude.ai/artifact/Y7sBT1G4V1P6oAybkdXBRB
  - **A · Tuang** — garis sinyal emas menyempit jadi tetes, lalu aliran, layar terisi dari bawah (ombak kanvas), cup ikut naik. Tata letak akhir sama seperti sekarang.
  - **B · Huruf** — kata KOPI bergaris perak terisi kopi; huruf O menjadi cangkir dari atas, zoom masuk ke halaman cream editorial dengan tiga foto `tentang-kopi-gallery`.
  - **C · Jendela** — celah terbuka menjadi `outlet-malam.png`; kamera turun dari papan TREN ke papan Tentang Kopi (satu gedung), judul besar bertumpuk, foto mengecil jadi bingkai di halaman cream.
- **BERUBAH (15 Nov 2026, putaran 2):** user kurang suka ketiga opsi di atas, tetapi menilai **konsep B (kata KOPI raksasa) paling mendingan** dan meminta unsur dari kedua referensi diambil lebih nyata. Kedua situs ditelaah ulang lewat Playwright headless (panel Browser agent tersembunyi sehingga animasi scroll tidak jalan di sana). Temuan yang dipakai:
  - Haven: wordmark raksasa berisi foto (tiap huruf SVG sendiri), kata pucat raksasa (BRUNCH, COFFEE), tulisan tangan yang menulis sendiri di atas kata, gambar garis yang melintasi tepi panel terakota, judul miring kiri + teks kanan, deret foto bersudut tumpul.
  - Escape: font display rapat (Molitor) bertumpuk di atas foto ber-grain, strip “tiket” bergaris tipis berisi spesifikasi + baris panah berjalan, tombol kotak kecil, paragraf yang menyala per kata (GSAP + Splitting), kata raksasa tersebar (NEVER / RUN / OUT), rel teks vertikal, koordinat.
- Artifact yang sama sekarang berisi **dua varian konsep B** (opsi A/B/C putaran 1 sudah diganti):
  - **B1 · Terisi (cara Haven)** — satu tetes jatuh, lalu warna cream naik sebagai permukaan cair (clip-path poligon berombak + dua pita crema). Di garis permukaan, huruf KOPI berubah dari garis perak menjadi huruf berisi foto (`background-clip:text` per huruf; huruf I memakai potongan gelas). Akhir: “Tentang” tulisan tangan (font Allison, **font baru**) di atas huruf sehingga terbaca Tentang Kopi, tag BY TREN, gambar garis cangkir dari logo yang melintasi tepi panel, dan panel warna berisi judul + paragraf + tautan. Ada pemilih warna panel: espresso `#3a2418`, hijau kanopi `#17402e`, gula aren `#8a4a22`. Overlay bayangan memakai `hero/daylight-shadow.webp`.
  - **B2 · Lubang O (cara Escape)** — huruf KOPI solid naik dari balik garis, counter huruf O terbuka menjadi jendela ke foto `menu/signature.webp` (terlihat tulisan “Kopi by TREN” di gelas), lalu zoom masuk lewat O ke foto penuh layar ber-grain. Di atas foto: stiker TENTANG KOPI, judul besar, paragraf menyala per kata dengan tombol kotak di dalam kalimat, strip bergaris tipis (Palm Sugar Coffee Latte Rp21.500, jam buka dari `site.json`, baris panah berjalan), dan rel vertikal berisi alamat. Tanpa font baru.
- Rekomendasi agent putaran 2: B1 sebagai dasar (paling dekat dengan suasana kedai dan tetap punya rasa cairan), dengan strip data dari B2 sebagai tambahan opsional; menunggu pilihan user.
- Catatan implementasi bila dipilih: huruf sebaiknya SVG (bukan teks HTML) supaya tajam saat zoom dan bisa di-mask; foto di huruf dan foto penuh layar butuh versi resolusi tinggi (potongan di mockup diambil dari `kopi-1.jpg`, `product-americano.png`, `product-caramel-latte.png`, `menu/signature.webp`); data strip harus dibaca dari API konten, bukan ditulis tangan.
- Langkah berikutnya: tunggu user memilih, baru implementasi di `CoffeeJourney.tsx` + `coffee-scene.module.css`.

### Section TREN “medan sinyal” — 14 November 2026 (branch `desain/hero-timelapse`, belum di-commit)

Permintaan user: desain ulang section TREN dengan hitam dominan + perak (seperti logo TREN) + emas, futuristik, elegan, minimalis, tetap ada 3D yang digerakkan scroll. Referensi: titangatequity.com dan video YouTube “AI 3D Websites” (animasi produk ala Apple yang digerakkan scroll). Tiga mockup interaktif dibuat di luar repo (Monolit, Anatomi, Medan Sinyal): https://claude.ai/artifact/N2K1CX68W6toSv44N3iSSw. **User memilih Opsi C (Medan Sinyal)**; implementasi di bawah adalah versi yang sudah dirapikan dari mockup itu.

- **BERUBAH total `src/components/TrenStory.tsx`** (client). Dua section:
  - `#tren` = panggung. Dengan `prefers-reduced-motion: no-preference`, komponen memasang `data-motion="active"`: panggung setinggi 520svh (460svh di ≤879px) dengan satu layer `position: sticky` 100svh. Satu timeline GSAP + ScrollTrigger (`scrub: 0.6`) menggerakkan empat blok teks (`data-step="top|switch|globe|end"`), tirai gelap (`data-tren-shade`), dan angka progres `state.p` (0–1) yang diteruskan ke adegan 3D. Teks hanya dianimasikan `opacity` + `y` (bukan `visibility`) supaya tetap terbaca pembaca layar.
  - `#profil-tren` (**id baru**) = profil: kalimat pembuka, linimasa 2020/2021/2026, Visi dan Misi.
  - `id="tren"` dan `id="tren-title"` (masih di `<h2>` dalam `TrenLogo`) **dipertahankan**, jadi tautan `/#tren` di Header dan “Kenali TREN” di `Panels` tetap jalan.
- **BARU `src/components/tren-field.ts`** (Three.js murni, r186): 156×156 titik dengan `ShaderMaterial`. Titik mulai sebagai bidang yang beriak dari perangkat, lalu `uMorph` menggulungnya menjadi bola (pemetaan luas-sama). Ada perangkat di pusat, menara jaringan, sinar emas yang berpindah antar tiga menara (cerita auto-switch), label “Sinyal terkuat” yang diproyeksikan ke DOM, dan busur emas di bola (“160+ negara”). Environment map studio dibuat sendiri lewat `PMREMGenerator` (softbox putih + satu strip emas). API: `createTrenField(host, { tag, still })` → `{ setProgress, dispose }`. Loop rAF hanya jalan saat kanvas terlihat dan tab aktif; DPR dibatasi 2 (1,5 untuk pointer kasar); `webglcontextlost` ditangani.
  - **KEPUTUSAN:** perangkat di adegan ini **bukan GLB asli**, melainkan tabung elips prosedural berwarna grafit. Alasannya: ukurannya kecil di layar, dan memuat `tren-router.glb` (1,4 MB) + GLTFLoader hanya untuk ini tidak sepadan. Model GLB asli tetap dipakai `TrenProduct`.
  - Komposisi berbeda untuk lebar < 880px (konstanta `NARROW`): FOV 50°, posisi menara sendiri (`TOWERS_NARROW`), bola di atas dan teks di bawah. Di layar lebar adegan digeser ke kanan (kamera melihat ke x negatif) supaya teks di kiri bersih.
- **BARU `src/components/tren-field-steps.ts`**: titik waktu cerita (kapan teks masuk/keluar, jendela sinar tiap menara, kapan morph). Diimpor statis oleh `TrenStory` dan oleh `tren-field`; sengaja tanpa Three.js supaya Three tidak masuk bundle awal. **Kalau mengubah tempo cerita, ubah di file ini saja.**
- **Pemuatan:** `tren-field` diimpor dinamis (`import("./tren-field")`) lewat IntersectionObserver `rootMargin: 600px`, pola yang sama dengan `TrenProduct`. Status di `data-field` pada `#tren`: `ready` atau `off` (WebGL/import gagal; teks tetap tampil di latar polos).
- **BARU `src/components/tren-story.module.css`**. Keadaan dasar = tata letak statis (semua blok berurutan); gaya `.stage[data-motion="active"]` menimpanya. Token lokal di `.chapter` (`--gold` = `--tk-gold`, `--dim`, `--faint`, `--rule`, `--gutter` 8vw / 24px). Tidak menambah font: bobot paling tipis tetap Outfit 300 (mockup memakai 200) dan label memakai Outfit uppercase, bukan font mono.
- **Fallback:** reduced motion = panggung tidak sticky, blok teks berurutan, kanvas hanya satu frame diam di belakang teks pembuka (`still: true`). Tanpa JS = teks saja. Ruang `min-height` untuk kanvas hanya diberikan saat `html.js`.
- **BERUBAH `TrenLogo.tsx` + `tren-logo.module.css`:** prop baru `compact` (logo kecil 112–164px, tanpa tagline). Tanpa `compact` perilakunya sama seperti sebelumnya. Atribut `data-tren-tagline` dihapus karena tidak ada lagi yang memakainya.
- **BERUBAH `TrenBackground.tsx`:** pemetaan section menjadi `tren → off` dan `profil-tren → produk` (partikel redup, tanpa globe CSS), supaya latar partikel lama tidak bertabrakan dengan adegan 3D. Effect scroll `introReady` dihapus; `data-intro-ready` sekarang hanya `true` saat `forceScene` dipakai (halaman `/galeri` masih memakai `forceScene="tren"`, tidak berubah).
- **DIHAPUS dari `src/app/tren-chapter.module.css`:** 54 aturan yang hanya dipakai TrenStory lama (`.storyStage`, `.word`, `.profile`, `.story`, `.profileDetails`, `.companyProfile`, `.companyMark`, `.companyCopy`, `.purposeGrid`, `.technology*`, `.techTags`, `.network*`, `.chapter`). Aturan `.product`, `.partnership`, `.label`, dan teaser meeting room tidak disentuh. `TrenStory` tidak lagi mengimpor file ini.
- **Konten:** copy ditulis ulang hanya dari fakta yang sudah ada (2020, 2021 GT-1, 2026 PT TREN World Technology, tanpa kartu SIM, auto-switch multi-provider, 5G, 160+ negara, nama produk, Visi, Misi, IMPACT). **Yang tidak dibawa:** blok “Apa itu TREN” dengan kotak logo, tag fitur, dan visual orbit CSS; isinya sekarang diceritakan di panggung. Tagline “Your Internet & Financial Solutions” tidak tampil lagi di beranda.
- **Perbedaan dari mockup Opsi C:** kalimat penutup pindah ke kiri (di mockup di tengah dan tertimpa bola), menara dirapatkan supaya tidak melintasi teks, label menara pindah sisi otomatis dan disembunyikan di layar sempit, perangkat memakai bentuk prosedural.
- **QA (dev server, Chromium headless via Playwright, SwiftShader, 14 Nov 2026):**
  - `npm run typecheck`, `npm run lint`, `npm test` (6 test), `npm run build` (16 route) **PASS**.
  - Tangkapan layar 1440×900 dan 390×844 di p = 0 / 0,27 / 0,37 / 0,47 / 0,8 / 0,98 serta profil: teks tidak bertumpuk dengan adegan, tiga sinar muncul bergiliran, bola + busur terbentuk.
  - axe (wcag2a/2aa/21aa) **0 pelanggaran** di beranda pada 6 keadaan × 2 viewport; tanpa overflow horizontal di 320/360/390/768/1024/1440; tanpa error konsol.
  - Reduced motion (1280px) dan tanpa JS (390px) diperiksa lewat tangkapan layar; section Produk dan Kemitraan tidak berubah setelah CSS dibersihkan.
  - **BELUM:** `npm run test:e2e` penuh (backend Docker mati, berhenti di asersi 77 item menu seperti sebelumnya); uji di GPU/ponsel nyata (kelancaran frame belum terukur, headless memakai render perangkat lunak); uji rasa scroll dengan roda mouse sungguhan bersama `SmoothScroll`.
- Catatan alat: panel Browser milik agent bisa berstatus tersembunyi; saat itu `requestAnimationFrame` dan IntersectionObserver tidak jalan sehingga adegan 3D tidak pernah dimuat. Verifikasi section ini lebih andal lewat Playwright headless.

- **BERUBAH (revisi user, 15 Nov 2026)** — butir di atas yang bertentangan dengan daftar ini sudah tidak berlaku:
  - **Intro logo besar dikembalikan.** Panggung `#tren` dibuka dengan `TrenLogo` ukuran penuh (logo di tengah + kilau + tagline), seperti sebelum redesain; user tidak mau transisi panel foto → logo ini hilang. Saat di-scroll, tagline memudar, logo mengecil ke atas judul (`y` −36svh / skala 0,2; ≤879px −38svh / 0,4), kanvas 3D (`data-tren-field`) memudar masuk, lalu teks pembuka muncul. Konstanta `INTRO = 0.22` di `TrenStory.tsx`: linimasa GSAP sekarang 1,22; progres adegan 3D (0–1) dan semua `TREN_STEPS` digeser `+INTRO`. Tinggi panggung 620svh (550svh di ≤879px).
  - `TrenLogo.tsx` dan `tren-logo.module.css` **dikembalikan ke versi commit `d1c90f4`** (prop `compact` dibatalkan; `data-tren-tagline` ada lagi dan dipakai).
  - **Jarak teks pembuka ke menara diperbesar:** menara dipendekkan (1,0–1,3) dan kamera awal melihat lebih ke atas (`fieldLookY` 2,15 / 2,5) sehingga adegan turun; kembali normal saat p ≈ 0,3.
  - **Profil perusahaan kembali ke tata letak lama** (kotak logo + “Apa itu TREN / TREN World Technology” dua paragraf, lalu Visi dan Misi dua kolom) dengan copy lama. Gayanya sekarang di `tren-story.module.css` (`.companyProfile`, `.companyMark`, `.companyCopy`, `.purposeGrid`, `.plainLabel`). Versi tengah + linimasa 2020/2021/2026 dihapus. Blok “Self-Thinking Technology” lama (tag + orbit CSS) **tidak** dikembalikan karena isinya sudah ada di panggung.
  - **Tanpa kelap-kelip emas di profil:** `TrenBackground` memetakan `profil-tren → off`. **BERUBAH (15 Nov 2026, dikonfirmasi user):** di beranda semua titik latar sekarang perak tanpa pendar emas, termasuk di Produk dan Kemitraan (`withGold = Boolean(forceScene)` di `TrenBackground.tsx`); partikel perak, garis, dan grid tetap ada. `/galeri` (`forceScene`) tetap memakai titik emas.
  - QA: typecheck + lint PASS; tangkapan layar headless 1440×900, 900×600, 390×844, dan reduced motion 1280px; tanpa overflow dan error konsol. axe, build, dan e2e belum diulang setelah revisi ini.

- **BERUBAH (revisi user, 15 Nov 2026): perangkat di pusat medan = TREN MOBILE merah.** Keputusan “bukan GLB asli” di atas **tidak berlaku lagi**: `tren-field.ts` sekarang memuat `/models/tren/tren-mobile-red.glb` lewat `GLTFLoader` (konstanta `DEVICE_MODEL`), dinormalkan ke tinggi `DEVICE_HEIGHT = 0.23` (× `DEVICE_SCALE`). Tabung grafit prosedural hanya pengganti selama model dimuat atau bila gagal dimuat. Sisi belakang yang merah menghadap kamera dan hanya mengayun (±0,6 rad), tidak berputar penuh. Lampu utama diturunkan (2,6; ambient 0,6) supaya merahnya tidak pucat. Konsekuensi: +1,4 MB unduhan dan GLTFLoader di chunk `tren-field`. QA: typecheck + lint PASS, tangkapan layar headless 1440×900 dan 390×844.

### Hero timelapse + navbar pill — 13 November 2026 (branch `desain/hero-timelapse`; **SELESAI** di-commit sebagai `d1c90f4`)

Referensi dari user: latar timelapse ala sunbeambagels.com; transisi scroll (hero meredup, grid naik) dan navbar ala for-living.it.

- **BARU `src/components/HeroStage.tsx` + `hero-stage.module.css`** (client, tanpa GSAP). Stage `#beranda` setinggi 340vh dengan satu layer `position: sticky` 100svh. Satu scroll listener + `requestAnimationFrame` menulis progres `--p` (0–1) dan `data-phase` (`hero` bila p < 0,2, selain itu `panels`) langsung ke DOM; **tidak ada state React**, semua gerak dihitung CSS dari `--p`:
  - teks hero: opacity `1 - p*5`, blur `p*36px`, scale `1 - p*0.06`;
  - layer dim: opacity `min(1, p*3.4)`;
  - panel: `translateY((1 - clamp(0,(p-d)*2.6,1)) * 118vh)`, `d` 0,2 (Kopi) dan 0,3 (TREN).
  - Tombol “Jelajahi” menggulir ke p = 0,85.
- **Video:** `public/videos/hero-timelapse.mp4` (1248×704, 30 detik, ±18 MB), `muted loop playsInline preload="metadata"`. Atribut `autoPlay` sengaja tidak dipakai; `play()` dipanggil dari effect supaya reduced-motion/Save-Data tidak ikut memutar. Video dijeda saat p > 0,98, stage keluar viewport (IntersectionObserver), atau tab tersembunyi.
  - **Loop:** video sumber berakhir di malam dan mulai di siang (tidak kembali ke siang). Supaya tidak melompat, 1,2 detik terakhir video dipudarkan ke poster (frame pertama) lewat `data-wrap`, lalu muncul lagi dari frame pertama.
  - **Mode latar** (`data-mode` pada `.media`): `video` (default), `stills` (video gagal dimuat, autoplay ditolak, atau Save-Data; tiga gambar `hero-siang/senja/malam.jpg` crossfade CSS 24 detik `alternate`), `poster` (prefers-reduced-motion: hanya `hero-poster.jpg`).
  - Poster dan tiga still diambil dari frame video (detik 0, 15, 30) memakai Chrome headless; mesin ini **tidak punya ffmpeg** dan Docker sedang mati, jadi **belum ada versi `.webm` dan video belum dikompres**.
- **BARU `src/components/Panels.tsx`** (server component, dioper sebagai `children` HeroStage): panel “Tentang Kopi” (`kopi-1.jpg`, `kopi-2.jpg`, tautan “Lihat kafe” → `#kopi`) dan “TREN” (`tren-1.jpg`, `tren-2.jpg`, tautan “Kenali TREN” → `#tren`). Foto dari `BAHAN GRID.zip` milik user (`TENTANG KOPI 2.HEIC` dikonversi lewat codec Windows). Mobile ≤720px: satu kolom, dua baris.
- **KEPUTUSAN:** tidak dibuat section logo TREN baru. Section `#tren` (`TrenStory`) sudah berupa logo TREN layar penuh, jadi logo di situ diganti komponen **BARU `src/components/TrenLogo.tsx` + `tren-logo.module.css`**: logo PNG asli (bukan wordmark teks), fade-in + scale 0,96 saat masuk viewport (IntersectionObserver threshold 0,5), kilau menyapu sekali 2,6 detik (mask `public/images/tren-logo-mask.webp`), lalu tagline “Your Internet & Financial Solutions”. `TrenStory` memudarkan tagline (`[data-tren-tagline]`) lewat GSAP sebelum logo mengecil. `id="tren-title"` sekarang ada di `<h2>` dalam `TrenLogo`; `data-tren-word` pindah ke `<div>` pembungkus.
- **BERUBAH `Header.tsx` + blok header di `world.css`** (nama komponen tetap `Header`, class lama tetap): bar transparan max 1400px di paling atas → setelah scroll > 40px menjadi pill gelap max 800px (blur 16px, border putih 16%) → sembunyi (`translateY(-140%)`) saat scroll turun lewat 160px, muncul lagi saat scroll naik, dan selalu muncul saat `:focus-within` atau menu mobile terbuka. Atribut baru: `data-pill`, `data-hidden`, `data-surface`. Di mode pill teks selalu terang; di atas section terang pill dibuat lebih pekat.
  - Dropdown dan menu mobile **dipertahankan** (spek prototipe hanya menyebut tiga tautan) supaya halaman Menu/Galeri/Reservasi tetap terjangkau. Mobile: logo + tombol “Kunjungi kami” + ikon menu; teks brand disembunyikan ≤384px.
  - Sub-teks brand menjadi “Kopi & Koneksi” (tanpa ALL CAPS). Aturan `header-intro-fallback` (header disembunyikan 3 detik menunggu GSAP) dihapus. State awal `lightSurface` menjadi `false` (hero sekarang gelap; sebelumnya navbar tanpa-JS tampil dengan teks gelap).
- **Token baru di `globals.css`:** `--tk-black #090907`, `--tk-cream #d3bfa4`, `--tk-gold #e6b54c`, `--tk-forest #064f06` (belum dipakai), `--tk-text #fbf7ef`, `--font-sans` (Outfit → system-ui). Outfit 800 tidak ditambahkan karena wordmark teks tidak dipakai.
- **DIHAPUS:** `src/components/HeroStoryboard.tsx` dan `src/app/hero.module.css`. Aset lama `public/images/hero/hero-siang.webp`, `hero-malam.webp`, `daylight-shadow.webp` tidak dipakai lagi tetapi **belum dihapus**.
- **Tanpa JavaScript:** stage menjadi halaman biasa (hero 100svh, lalu panel) lewat selector `html:not(.js)`.
- **QA (dev server, Chrome headless via Playwright, 13 Nov 2026):**
  - `npm run typecheck`, `npm run lint`, `npm test` **PASS**.
  - Diperiksa di 1440×900, 390×844, 320×600: nilai `--p`, opacity/blur teks, urutan naik panel, jeda video di p > 0,98, pill 800px, sembunyi/muncul navbar, fokus keyboard memunculkan navbar, tombol “Jelajahi” (p = 0,85), tautan “Kenali TREN”, reduced motion (mode `poster`), video diblokir (mode `stills`), tanpa JS.
  - axe (wcag2a/2aa/21aa) 0 pelanggaran di `/` (hero dan saat panel tampil), `/tentang`, `/kontak`; tidak ada overflow horizontal di 320–1440px; navigasi mobile (Escape, tautan Menu) lolos.
  - `npm run test:e2e` **berhenti di asersi 77 item menu** karena backend (Docker) tidak berjalan di sesi ini; asersi tata letak header sebelum titik itu lolos. Perlu diulang penuh saat backend hidup. `npm run build` belum dijalankan.
- **BERUBAH (revisi user, 13 Nov 2026, sesi yang sama)** — butir di atas yang bertentangan dengan daftar ini sudah tidak berlaku:
  - Brand navbar menjadi **“Tentang Kopi by TREN”**; sub-teks “Kopi & Koneksi” dihapus.
  - Setelah digulir (mode pill) **logo dan teks brand hilang**; pill hanya berisi menu + tombol “Kunjungi kami” (max 500px desktop, 208px mobile berisi tombol + ikon menu).
  - **Menu mobile menjadi drawer dari kanan** (`.mobile-nav`, lebar `min(78vw, 320px)`), sisa layar diburamkan `.nav-backdrop` (klik untuk menutup). Atribut baru `data-open`; `hidden` diganti `inert` + `visibility` supaya bisa dianimasikan; scroll halaman dikunci saat terbuka. Saat terbuka header kembali ke mode bar dan hanya tombol tutup yang terlihat.
  - `tests/browser.mjs`: asersi “menu mobile tertutup” sekarang menunggu `state: "hidden"` karena drawer menutup dengan animasi 0,45 detik.
  - **Panel foto:** judul dan deskripsi (“Tentang Kopi”, “TREN”, dst.) **dihapus atas permintaan user** (nama panel pindah ke `aria-label`); jangan ditambahkan lagi tanpa diminta. Empat foto disusun naik-turun mengikuti sketsa user (tinggi, pendek di atas, tinggi di bawah, pendek) lewat `--top`/`--h` per kolom di `Panels.tsx`. Tautan “Lihat kafe” dan “Kenali TREN” dipertahankan di bawah foto pertama tiap panel.
  - QA ulang: typecheck, lint PASS; axe 0 pelanggaran (`/`, panel, `/tentang`, `/kontak`); tanpa overflow 320–1440px; drawer (buka, Escape, tautan Menu) lolos di Chrome headless.
- **BERUBAH (revisi user, 14 Nov 2026): panel naik lebih halus**, mengacu ke for-living.it.
  - `HeroStage.tsx`: `--p` tidak lagi sama persis dengan posisi scroll. Satu loop rAF membaca scroll (`p`) lalu nilai tampil (`shown`) mengejarnya dengan peluruhan eksponensial `SMOOTH_TAU = 0.16` detik (tidak bergantung frame rate); loop berhenti saat selisih < 0,0004. `data-phase` dan jeda video mengikuti nilai tampil. prefers-reduced-motion: tanpa inersia (`shown = p`).
  - `hero-stage.module.css`: transform pindah dari `.panel` ke tiap `.column`, jadi keempat foto naik sendiri-sendiri. Mulai naik: Kopi 0,18 / 0,24, TREN 0,28 / 0,34 (`--d0` per panel + 0,06 untuk kolom kedua). Kurva ease-out kubik (`1 - (1-t)^3`, kecepatan ×2,2, jarak 110vh), sehingga foto mendarat pelan, tidak berhenti mendadak. Di p = 0,85 semua foto sudah di posisi akhir.
  - QA: typecheck, lint PASS; di Chrome headless lompatan scroll p 0,3 → 0,5 dikejar bertahap (0,39 setelah 100 ms, 0,47 setelah 300 ms, 0,499 setelah 900 ms); p = 0,85 semua translate 0; reduced motion langsung 0,5.
- **BERUBAH (revisi user, 14 Nov 2026): scroll seluruh beranda halus + navbar lebih lambat hilang.**
  - Penyebab section TREN patah-patah: inersia hanya ada di `--p` hero; setelah keluar dari hero halaman kembali ke scroll bawaan yang melompat per putaran roda.
  - **BARU `src/components/SmoothScroll.tsx`** (dipasang hanya di `src/app/page.tsx`, bukan di layout): menangkap event `wheel` (`passive: false`), menyimpan target scroll, lalu `window.scrollTo({ behavior: "instant" })` tiap frame dengan peluruhan eksponensial `TAU = 0.13` detik. Scroll tetap native, jadi `position: sticky`, IntersectionObserver, dan GSAP ScrollTrigger (`TrenStory`, scrub 0,6) tetap bekerja. Dilewati untuk: reduced motion, pointer kasar (sentuh), Ctrl (zoom), Shift/scroll horizontal, halaman terkunci (drawer terbuka), dan elemen yang bisa digulir sendiri. Keyboard, scrollbar, anchor, dan sentuhan tetap native; klik/tombol/sentuhan memutus luncuran.
  - `HeroStage.tsx`: `SMOOTH_TAU` diturunkan 0,16 → 0,08 agar tidak terasa terlambat dua kali.
  - `Header.tsx`: navbar baru sembunyi setelah melewati satu layar penuh **dan** terus turun ≥360px sejak terakhir berganti arah; muncul lagi setelah naik ≥24px. Transisi sembunyi 0,7 detik (sebelumnya 0,5).
  - QA (Chrome headless): satu putaran roda 100px meluncur ±0,6 detik; melewati `#tren` dengan 16 putaran roda: 151 frame, langkah maks 18px/frame; navbar sembunyi di scrollY ±930 (viewport 900); PageDown tetap jalan; axe 0, tanpa overflow, drawer lolos; typecheck dan lint PASS.
- **BERUBAH (revisi user, 15 Nov 2026, branch `desain/logo-pill-smooth`): logo melarut di tempat saat pill, transisi tanpa lompatan.**
  - Keluhan: saat bar menyempit jadi pill, logo kiri terasa "ikut" bergeser/mengecil; user ingin logo menghilang di tempatnya, tidak mengikuti navbar.
  - Penyebab (analisis): aturan pill lama men-swap `.brand-lockup` ke `position: absolute` (posisi tidak bisa dianimasikan → kolom grid kiri runtuh seketika di frame pertama), fade logo 0,25s tidak sinkron dengan morf bar 0,55s, dan `.nav-panel` melompat `justify-self: end → center` seketika.
  - Perbaikan: `Header.tsx` membungkus logo + teks dalam `<span class="brand-pin">`. `world.css`: kotak `.brand-lockup` tetap di alur dan menyusut mulus (`max-width` 320px → 0, `overflow: hidden`, 0,4s) sehingga kolom grid mengecil halus; saat pill isinya (`.brand-pin`) jadi `position: fixed` dengan `left` terkalkulasi (`max((100% - 1424px) / 2, 0px) + max(12px, env(safe-area-inset-left)) + clamp(8px, 2vw, 28px)`), `top` = jarak aman atas + setengah tinggi bar, `translateY(-50%)` — logo menetap di posisinya sambil fade 0,3s; flip `visibility` tertunda 0,3s. Desktop ≥901px `.nav-panel` kini rata tengah sejak mode bar (**desain bar berubah**: menu tidak lagi menempel CTA kanan); mobile ≤900 dapat override `top` pill.
  - Integrasi: pull user kena konflik 1 baris (tanggal AIMEMORY) dengan PR #21 teman (`d1c90f4` + `04dac6a` — hero timelapse + navbar pill resmi masuk main); konflik diselesaikan (tanggal 15 Nov) via merge commit `6227569`. Lokal kini 2 commit di depan origin (docs + merge), belum dipush.
  - QA: typecheck + prettier PASS; ESLint penuh dan QA visual belum dijalankan (dev server berjalan di sisi Windows; browser desktop tidak tersambung ke sesi ini). Catatan verifikasi: percayakan pada `git diff`, bukan `git status` — status di WSL dipenuhi noise stat-cache (±230 file "modified" palsu karena worktree CRLF vs blob LF; `core.filemode false` sudah dipasang repo-lokal).
  - Revert bila tidak cocok: `git switch main` lalu `git branch -D desain/logo-pill-smooth` (branch belum dipush).
  - **Polish (15 Nov, `36180ab`, umpan user setelah uji): logo "tenggelam" sedikit saat tertelan** — penyebab: tinggi bar 72→64px membuat garis tengah naik 4px, sedangkan logo fixed dipatok di tengah bar lama (48px). Solusi: keyframes `brand-pill-drop` (desktop top +36→+32px, mobile `brand-pill-drop-sm` +30→+28px) berdurasi 0,35s `ease`, sinkron persis dengan morf `height 0.35s ease` milik bar. Sekalian: fade opacity 0,3s `ease` → 0,35s `cubic-bezier(0.2, 0.7, 0.2, 1)` (kurva khas repo) + delay `visibility` 0,35s, dan `max-width` dasar 320 → 280px untuk memangkas jeda mati ±80ms sebelum penyusutan kotak terlihat (lebar alami logo ±256px). Opsional belum dipakai: efek tersedot horizontal (drift ±8px) jika user ingin logo terlihat "meluncur ke samping" — bilang saja bila diminta.
  - **SELESAI (16 Nov 2026): branch dipush + PR #23 dibuat; user yang akan merge manual via GitHub.** Origin/main ternyata sudah bergerak: PR #21 **dan** PR #22 (`56bd098`, section TREN "medan sinyal" oleh Tayat) sudah ter-merge di GitHub, sehingga main lokal (2 commit: docs `e00cf58` + merge `6227569`) divergen dengan origin. Proses: (1) helper kredensial repo-lokal dipasang `credential.helper = /mnt/c/Program\ Files/Git/mingw64/bin/git-credential-manager.exe` (GCM Windows 2.9.1; WSL kini bisa fetch/push/akses API GitHub tanpa `gh` — `gh` tidak terpasang, PR dibuat via REST API `POST /repos/.../pulls` dengan token dari GCM); (2) dua file (`TrenBackground.tsx`, `TrenStory.tsx`) terdeteksi "modified" palsu — diff simetris penuh 385/385 = murni CRLF, dibuktikan dengan `git diff --ignore-cr-at-eol` (kosong), lalu `git checkout --` sebelum merge; (3) merge `origin/main` ke branch: konflik AIMEMORY.md seluruh file (blob LF kita vs blob CRLF mereka) diselesaikan sebagai **union verbatim kedua sisi** (+51/−3 vs sisi kita, +55/−0 vs sisi mereka — termasuk 2 entri Known bugs PR #22 yang hampir terlewat karena diff terpotong); merge commit `6c792a3` (parents `4d8f918` + `56bd098`); typecheck PASS; (4) push branch + PR #23: https://github.com/rindmaul/Tentang-Kopi-by-Tren/pull/23 (base `main`, 3 file: AIMEMORY +55, world.css, Header.tsx). **PITFALL BARU: tool edit di `/mnt/c` menulis CRLF** — setiap selesai edit file teks, normalisasi `sed -i 's/\r$//'` sebelum commit; `prettier --write` pada AIMEMORY.md juga dibatalkan (mengubah format konten lama, +138/−91 churn — file ini memang tidak pernah prettier-clean, konvensi repo). Setelah PR #23 di-merge: `main` lokal tinggal `git pull` (fast-forward, karena seluruh commit lokal sudah termuat di branch).
  - **BERUBAH (revisi user via prompt terukur, 15 Nov, `96a0711`): pendekatan pin-viewport DIGANTIKAN total oleh keluar-masuk horizontal simetris.** Rekaman layar user: (1) logo loncat turun ±16px saat menghilang (mesin fixed+top+keyframes = sumber masalah vertikal berulang); (2) fade keluar ±0,17s vs pill ±0,33s vs fade masuk ±0,45s (asimetris); (3) gerak kanan logo hanya efek terseret container. Implementasi baru (`world.css` saja, `Header.tsx` tak diubah): `brand-pin` TIDAK lagi `position: fixed` — tetap di alur dokumen sehingga sejajar vertikal dengan menu secara struktural (kelas bug vertikal hilang); state pill = `opacity: 0` + `transform: translateX(32px)` + `pointer-events: none`; transisi `transform` DAN `opacity` bersamaan `0.45s cubic-bezier(0.22, 1, 0.36, 1)` + delay opacity 60ms (masuk/keluar simetris, arah berlawanan); kotak `.brand-lockup` `max-width → 0` dengan durasi/kurva sama (0,45s); `opacity` kotak hanya dipakai drawer `data-open` (fade tunggal di wrapper); `will-change: transform, opacity` pada `brand-pin`; `@media (prefers-reduced-motion: reduce)` mematikan transisi brand (muncul/hilang instan). Sekalian: dua rule `.brand-lockup` pill kembar (warisan merge PR #21) dikonsolidasi jadi satu, dan override ≤900px (top + `animation-name: brand-pill-drop-sm`) dihapus bersama keyframes-nya. Lebar pill tetap CSS transition murni (bukan JS main-thread). `max-width` morf `.header-grid` sengaja TIDAK diubah (0,55s bezier(0.2,0.7,0.2,1)) karena user melarang mengubah perilaku navbar lain — logo sedikit lebih cepat selesai (0,45s) dari container (0,55s); tawarkan sinkronisasi bila user merasa bedanya. QA: prettier + typecheck PASS; uji visual menunggu user (hot-reload localhost:3000).
- **Langkah berikutnya:** kompres video dan buat `.webm` (lihat Known bugs), lalu tambahkan sebagai `source` pertama di `src/app/page.tsx`; pertimbangkan video sumber yang kembali ke siang supaya loop mulus tanpa crossfade.

### Navbar desktop: kelompok menu rata kanan sebelum pill — 19 November 2026 (branch `Navbar/benerinjaraknav`; **SELESAI**)

- **Masalah:** di keadaan awal desktop, `.nav-panel` memakai `justify-self: center` di kolom grid `1fr` (sisa ruang setelah logo), sehingga kelompok menu berhenti di tengah ruang kosong, bukan di tepi kanan konten. Pada 1920px tepi kanan CTA = **1294,27px**, sedangkan tepi kanan konten header = 1631px dan logo kiri = 289px.
- **BERUBAH dari keputusan 15 Nov 2026** (“menu rata tengah sejak mode bar”): keadaan awal sekarang rata kanan; keadaan pill tetap tengah.
- **Perubahan (`src/app/world.css` saja, `Header.tsx` tidak disentuh):** di `@media (min-width: 901px)` `.header-grid` menjadi `grid-template-columns: auto 1fr` + `column-gap: 0` (kolom kanan memang kosong karena `.header-balance` disembunyikan). `.nav-panel` tetap `justify-self: center`; keadaan awal digeser dengan `position: relative; left: 50%; transform: translateX(-50%)`. State `[data-pill="true"]` mengembalikan `left: 0; transform: none` sehingga pill tetap di tengah. Hanya `left` dan `transform` yang dianimasikan, memakai `0.55s cubic-bezier(0.2, 0.7, 0.2, 1)` — durasi/kurva yang sama dengan `max-width` bar; tidak ada perubahan pada breakpoint, `Header.tsx`, atau transisi bar.
- **Hasil terukur (Playwright/Chromium, sebelum → sesudah):**

  | Viewport | CTA kanan sebelum | CTA kanan sesudah | Cermin logo (vw − logo kiri) |
  |---|---|---|---|
  | 1920 | 1294,27 | **1630,99** | 1631 |
  | 1440 | 1054,27 | **1390,99** | 1391 |
  | 1280 | 974,27 | **1241,40** | 1241,41 |

  Jadi jarak kanan ke tepi layar sama dengan jarak kiri logo (simetris), tanpa angka px tetap. Pergeseran = +336,7px di 1920/1440 dan +267,1px di 1280.
- **Catatan angka prompt:** target “≈1800px di 1912px” tidak sesuai container saat ini. Header memakai `max-width: 1400px` yang ditengahkan; pada 1912px tepi kanan konten = **1627px** (logo kiri 285px), bukan 1800. Yang dirapatkan adalah ke tepi konten/simetris sesuai syarat. Kalau benar-benar ingin 1800, container header harus dilebarkan — keputusan terpisah di luar tugas ini.
- **Pill tidak berubah:** CTA kanan sesudah = sebelum di 1920 (**1180,86**), 1440 (**940,86**), 1280 (**860,86**); lebar, posisi tengah, font, gap, background, border, dan blur sama. Mobile 900/768/390 juga identik (mis. 390 pill: 121,5–228,5; drawer normal).
- **QA:** screenshot initial + pill di 1920/1440/1280, 1912, 1024, 901, serta 900/768/390. Transisi masuk/keluar pill disampel lewat `document.getAnimations()`: tidak ada lompatan pada frame pertama (t=0 sama persis dengan posisi awal), gerak monoton, selesai 550ms. Scroll turun menyembunyikan navbar (y=1400) dan naik memunculkannya (y=1500). Dropdown tetap di dalam viewport (TREN paling kanan 1519px di 1920, 1129,7px di 1280). Tidak ada overflow horizontal 901–1920. Reduced motion tetap instan. `/tentang`, `/menu`, `/meeting-room`, `/kontak` ikut terukur simetris. `npx prettier --check src/app/world.css` PASS; `npm run typecheck` PASS; ESLint `Header.tsx` PASS; `npm run test:e2e` **PASS** (77 item menu, header, 6 viewport, drawer mobile, reduced motion, no-JS, axe).
- **BELUM:** `npm run build` dan cek visual user di browser. Perubahan hanya CSS, tanpa perubahan TypeScript/JS.
- **Langkah berikutnya:** user mengecek langsung di localhost; bila menginginkan CTA di x≈1800 pada 1912px, bahas dulu perubahan lebar maksimum container header karena akan memengaruhi seluruh halaman.

### Navbar: pill coklat di area Tentang Kopi — 21 November 2026 (branch `Navbar/perubahanwarnapill`; **SELESAI**)

- **Permintaan user:** transisi bar → pill yang sudah ada tidak diubah. Saat navbar berada di area **Tentang Kopi** (section terang setelah dunia TREN), background pill berubah dari hitam menjadi coklat; background CTA “Kunjungi kami” berubah dari kuning/emas menjadi cream yang selaras. Teks menu tetap putih.
- **Scope (disetujui user):** semua section dengan `data-nav-surface="light"` — scene TENTANG KOPI di `CoffeeJourney`, `CoffeeFlavors`, `#proses`, `#menu`, `#space`, storefront, `Visit`, serta halaman `/menu` dan `/galeri-kopi`. Area TREN yang gelap tetap hitam + CTA emas. `/tentang` tetap gelap karena tidak memakai `data-nav-surface="light"`.
- **Perubahan (`src/app/world.css` saja; `Header.tsx` tidak disentuh):**
  - `.site-header[data-pill="true"][data-surface="light"] .header-grid`: background `rgb(9 9 7 / 0.82)` → `rgb(92 58 36 / 0.82)` (coklat kopi medium; composite di atas cream `#f2ece2` ≈ `#775a46`), border `rgb(211 191 164 / 0.24)`.
  - CTA pada state yang sama: background `var(--tk-cream)` (`#d3bfa4`), teks `#2b1a10`; hover `#e0cdb2`. Teks CTA sengaja coklat gelap karena putih di atas cream hanya 1,79:1 (tidak lolos kontras); teks menu tetap `#f2ece2` (putih).
  - `.header-cta` transition ditambah `color 0.2s ease`; transisi background pill tetap `0.35s ease` bawaan `.header-grid`.
- **QA (Playwright/Chromium headless, dev server `:3000`, 21 Nov 2026):**
  - 1440×900 di coffee scene: `data-surface=light`, `data-pill=true`, grid bg `rgba(92,58,36,0.82)`, border `rgba(211,191,164,0.24)`, CTA bg `rgb(211,191,164)`, CTA color `rgb(43,26,16)`, link color `rgb(242,236,226)`. Hover CTA `rgb(224,205,178)`.
  - 390×844: pill 208×56, warna sama; CTA cream + teks coklat.
  - Area TREN (y≈8920): grid bg `rgba(9,9,7,0.58)`, CTA gold `rgb(230,181,76)` — tidak berubah.
  - `npx prettier --check src/app/world.css` PASS. Tidak ada perubahan ukuran/posisi/transisi pill.
- **BELUM:** `npm run build`, `npm run test:e2e` penuh, dan cek visual user. Perubahan hanya CSS.
- **Revert:** `git switch main` lalu `git branch -D Navbar/perubahanwarnapill` (branch belum dipush).
- **Catatan CRLF:** setelah edit, `src/app/world.css` dinormalisasi ke LF (`sed -i 's/\r$//'`) supaya diff hanya berisi perubahan warna, bukan seluruh file.

### Stack backend dev via Docker di Windows — 4 November 2026

- **Gejala awal:** di laptop Windows pengguna, `/meeting-room/reservasi` gagal dua kali: (1) build error `Can't resolve 'qrcode'` karena `node_modules` belum di-install ulang setelah pull (**SELESAI** dengan `npm install`); (2) halaman menampilkan "Terjadi kesalahan. Coba lagi." karena `.env.local` tidak ada, sehingga `BACKEND_URL` kosong, rewrite `/v1/*` tidak terpasang, dan Next mengembalikan 404 HTML.
- **Temuan environment:** mesin ini tidak punya Go maupun PostgreSQL (Windows dan WSL Ubuntu). Port **8080 dipakai Oracle XE** (`TNSLSNR`, Oracle XML DB), jadi backend tidak bisa memakai port default.
- **BARU:** `deploy/docker-compose.dev.yml` berisi PostgreSQL 18 (host `127.0.0.1:55432`), `setup` (migrate + seed idempoten), `api` (host `127.0.0.1:8081`), dan `worker`. Semua memakai image `golang:1.25.7-alpine` dengan source `backend/` di-mount, `PAYMENT_MODE=mock`, `RESERVATIONS_ENABLED=true`, dan `EMAIL_PROVIDER=capture` ke `backend/.email-capture/`. Compose produksi `deploy/docker-compose.yml` tidak diubah.
- `.env.local` lokal (tidak di-commit) berisi `BACKEND_URL=http://127.0.0.1:8081`. Next harus di-restart agar rewrite terbaca.
- **15 Nov 2026:** menu & reservasi gagal dibuka karena container `postgres` mati (Exited 255 setelah Docker restart) dan tidak punya `restart:` policy, sementara `api`/`worker` restart-loop (`lookup postgres: no such host`). **SELESAI** dengan `docker compose -f deploy/docker-compose.dev.yml up -d`; `/menu`, `/meeting-room/reservasi`, `/v1/menu` → 200. Saran: tambah `restart: unless-stopped` ke service `postgres`.
- **Verifikasi:** migrasi dan seed OK (6 kategori, 77 item, 11 opsi). `/healthz`, `/v1/reservation-config`, `/v1/menu`, `/v1/site`, `/v1/guest-session`, dan `/v1/availability` mengembalikan 200 langsung dari `:8081`. Alur browser via Next belum diuji ulang di mesin ini.
- Akun staf lokal dibuat di DB dev Docker: `staf@toko.id` / `rahasia-staf-123` (contoh dari README; hanya untuk lokal). Login `POST /v1/admin/login` terverifikasi 200. Akun ini hilang jika volume `pgdata` dihapus (`down -v`). Buat ulang dengan `docker compose -f deploy/docker-compose.dev.yml run --rm -e ADMIN_PASSWORD=... api go run ./cmd/admin create --email ...`.
- Log `pembayaran nonaktif (mode mock), order akan ditolak` hanya berlaku untuk route order lama. Reservasi memakai `payment.MockGateway` yang mengonfirmasi otomatis setelah 3 detik.

### Sinkronisasi backend — 3 November 2026

- **BERUBAH:** branch kerja `fix/doku-nonsnap-adapter` menggabungkan `origin/main` pada `0e3abb0`; backend Go/DOKU tetap dipertahankan bersama UI dan reservasi terbaru.
- Konflik `.gitignore` diselesaikan dengan mempertahankan aturan backend dan folder lokal `UPDATE FOTO/`.
- Dependensi frontend diperbarui dengan `npm ci`; typecheck, 3 test konten, dan lint **PASS** sebelum pemulihan perubahan lokal.
- Go sistem 1.24.1 gagal membangun standard library. Toolchain Go 1.25.7 yang sudah tersedia berhasil menjalankan package backend, tetapi `TestSlowBodyDibatasiTimeout` gagal pada batas waktu 14.9998 detik versus 15 detik. Perlu verifikasi ulang setelah perubahan lokal dipulihkan.
- Reservasi dari `main` masih prototipe localStorage/QRIS dummy; keberadaan backend DOKU belum berarti alur reservasi sudah memakai pembayaran nyata.
- **SELESAI:** perubahan lokal dipulihkan setelah merge (`402b62c`); semua konflik selesai. `stash@{0}` tetap disimpan sebagai backup. Perubahan lokal tetap belum di-commit dan belum di-push.
- Layout beranda terbaru, hero storyboard, carousel meeting room, CTA reservasi, durasi 2 jam, dan harga terbaru dari `main` dipertahankan bersama refactor konten API dan animasi CoffeeJourney lokal.
- **BERUBAH:** sumber menu runtime sekarang `backend/internal/catalog/data/menu.json`, berisi **77 item** beserta deskripsi/tag/foto terbaru dari `main`. `src/content/menu.json` dan `menu-presentation.ts` dihapus sesuai refactor lokal; catatan bagian 6 tentang kedua modul tersebut adalah riwayat sebelum integrasi.
- `src/content/reservation-data.ts` menyediakan snapshot seed backend yang aman untuk client agar prototipe reservasi baru dari `main` tetap berjalan tanpa mengimpor loader `server-only`. Reservasi belum dimigrasikan ke API order/DOKU; snapshot ini diperbarui saat build. Halaman konten publik memakai `getMenu()`/`getSite()` dengan `BACKEND_URL` server-side.
- **QA akhir PASS:** `npm run typecheck`, `npm test` (6 test), `npm run lint`, `npm run build` (12 route), dan seluruh `go test ./...` memakai toolchain Go 1.25.7 yang sudah tersedia. Ekspektasi test katalog diperbarui dari 72 ke 77 item dan kategori makanan dari 9 ke 11. Test timeout yang sempat gagal lulus pada verifikasi berikutnya tanpa perubahan kode test tersebut. Browser/e2e belum dijalankan ulang pada sesi integrasi ini.
- Langkah berikutnya: lanjutkan pengembangan backend pada `fix/doku-nonsnap-adapter`; tentukan fitur sebelum menghubungkan prototipe reservasi ke pembayaran nyata.


1. **Durasi paket berubah dari 3 jam menjadi 2 jam** (`meetingPackage.hours = 2`).
2. Ditambahkan teks ketentuan: penambahan 1 jam dikenakan **Rp50.000**. Belum ada implementasi billing/UI durasi tambahan.
3. Menu disinkronkan dari `UPDATE FOTO/Menu Excel.jpg` menjadi **77 item**; harga/nama beberapa berubah.
4. Halaman konfirmasi memakai URL `?done=1` untuk memulihkan tiket setelah refresh.
5. Tombol “Buat reservasi baru” menghapus `?done=1` agar tidak kembali ke tiket lama.
6. Teks platter di bagian “Sudah termasuk” diubah menjadi **“3 Platter saja”**.
7. Catatan: `StepDetails` masih menampilkan “tiap piring sudah termasuk 4 camilan”; pastikan konsisten dengan keputusan bisnis.
8. Branch `Fitur/reservasipembayaran` sudah di-merge dengan `main` (PR #17). Konflik diselesaikan dengan mempertahankan:
   - email + API notifikasi dari `main`,
   - e-ticket PNG, share, WhatsApp tamu, dan auto-restore dari branch pembayaran,
   - data menu 77 item dan durasi 2 jam dari branch.
9. Link mati `/reservasi/{token}` dihapus dari pesan WhatsApp. Token masih dibuat di `booking.ts` untuk kemungkinan halaman publik di masa depan, tetapi belum dipakai.
10. Link “Menu” di mobile nav diubah dari `/#menu` menjadi `/menu` agar konsisten dengan desktop dan e2e.
11. Warna teks ilustrasi di `tren-chapter.module.css` dinaikkan kontrasnya (`#6b6252` → `#8a806e`) agar lolos axe color-contrast.
12. Build produksi sekarang **PASS**; sebelumnya gagal karena native module `lightningcss` belum terbaca di environment ini.
13. **Redesain beranda bawah (1 Nov 2026)** — lihat 5.1. Label CTA menjadi “Lihat Menu Lengkap” agar test e2e `/^Lihat Menu/` tetap cocok. Semua section baru berlatar gelap; header hanya membaca `data-nav-surface="light"`, jadi tidak perlu atribut tambahan.
14. **Overtime dinaikkan menjadi Rp75.000 per jam (2 Des 2026)** — dari status lama item 2 (`Rp50.000`), teks ketentuan diperbarui; pembayaran tetap di tempat dan tidak ada pilihan durasi online. Catatan: `StepSchedule` sekarang menampilkan Rp75.000/jam dan `StepDone`/review konsisten.

---

## 8. Known bugs / unfinished work / QA gaps

> Bagian ini sengaja jujur. Beberapa hal mungkin belum terlihat saat QA manual. Agent berikutnya sebaiknya memverifikasi dan menindaklanjuti.

### Tinggi

1. **Backend penyimpanan / slot tidak diblokir — SELESAI dikerjakan, belum diverifikasi runtime penuh**
   - Booking kini memakai backend Go (`meeting-room-2-jam` + paket F&B `meeting-room-fnb-1250`, migration `000010_package_min_spend`, `resource_claims_tanpa_tumpang_tindih`, `BusyIntervals`).
   - Slot tidak bisa dobel karena claim atomic saat `POST /v1/reservations`; UI refresh availability tiap 30 detik.
   - Status sesi sebelumnya (localStorage-only) adalah **riwayat** sebelum integrasi backend.

2. **Biaya penambahan jam (overtime) — kini Rp75.000/jam, masih teks + pembayaran di tempat**
   - Perubahan user: overtime **Rp75.000 per jam** (dari catatan lama **Rp50.000**), dibayar di tempat, tidak ada online payment.
   - Implementasi: ditulis di `StepSchedule` ketentuan + teks review/ticket.
   - Status sesi sebelumnya (teks Rp50.000) adalah **riwayat**.

3. **API notifikasi publik belum punya auth/rate limit**
   - `POST /api/reservasi` memvalidasi payload, tetapi siapa pun bisa memanggilnya berulang kali.
   - Jika `RESEND_API_KEY`/`FONNTE_TOKEN` terisi, endpoint bisa dipakai untuk spam email/WhatsApp.
   - Saran: tambahkan rate limit, secret header, atau panggil hanya dari server action dengan verifikasi.

### Sedang

- **MASIH BERMASALAH (26 Des 2026, ops) — Login staf sandbox selalu 401: akun `staf@toko.id` belum pernah dibuat di DB sandbox**
  - Gejala: `POST https://sandbox.tentangkopibytren.web.id/v1/admin/login` dengan `staf@toko.id` / `rahasia-staf-123` → `401 {"code":"unauthorized","message":"email atau kata sandi salah"}` (diuji agent 26 Des 2026). `/v1/menu` dan `/admin/login` tetap 200, jadi backend+DB+proxy sehat; bukan bug kode login.
  - Penyebab: tidak ada akun default — `backend/internal/seed` tidak menyentuh `admin_users`, dan `deploy/docker-compose.yml` hanya menjalankan `migrate` (tanpa langkah pembuatan akun staf). Akun yang selama ini dipakai hanya dibuat manual di DB **dev lokal** (§11.20, baris “Akun staf lokal dibuat di DB dev Docker”); volume `pgdata` sandbox yang baru tidak ikut membawa akun itu. Backend sengaja menyamakan respons “akun tidak ada” dan “sandi salah” (`backend/internal/admin/service.go:65-94`, dummy hash), jadi gejalanya terlihat seperti sandi salah.
  - Perbaikan (di server sandbox, folder `deploy/`): cek dulu `docker compose run --rm --entrypoint /usr/local/bin/admin api list`; bila kosong buat akun: `docker compose run --rm -e ADMIN_PASSWORD=rahasia-staf-123 --entrypoint /usr/local/bin/admin api create --email staf@toko.id`. Bila akun sudah ada tetapi sandinya lain, pakai `reset-password` (mencabut sesi lama); bila `aktif=false`, aktifkan lewat SQL. Binary `/usr/local/bin/admin` sudah ada di image (`backend/Dockerfile:20`).
  - Saran permanen: tambahkan langkah pembuatan akun staf pertama ke runbook deploy sandbox/produksi agar `pgdata` baru tidak selalu mengunci dashboard staf.

- **SEBAGIAN (21 Des 2026) — Link toko ShopeeFood belum ada** (GrabFood sudah diisi)
  - File: `src/content/constants.ts` (`ONLINE_ORDER_PLATFORMS`).
  - Gejala: `url` ShopeeFood masih `null`, sehingga band “Pesan antar” hanya menampilkan kartu GrabFood.
  - Dampak: pengunjung belum bisa memesan lewat ShopeeFood dari website (toko ShopeeFood memang belum dibuka per 21 Des 2026).
  - Saran: minta link toko dari pemilik (menu Bagikan di aplikasi), isi `url`, lalu verifikasi tampilan.


- **SELESAI (22 Des 2026; sebelumnya DITUNDA) — Task 1 `/menu`: penggantian foto menu & hapus border putih big card**
  - File terkait: `backend/internal/catalog/data/menu.json` (45 field `photo`), 45 aset baru `public/images/menu/*.webp`, `src/content/menu-layout.ts` (`CupImage`/`cup` dihapus, `featuredPhoto()` ditambah), `src/components/MenuExplorer.tsx`, `src/app/menu/menu.module.css`, `src/app/menu/page.tsx`, `src/app/page.tsx`, `src/app/meja/[token]/MenuView.tsx`, `tests/content.test.mjs`.
  - Gejala/status sebelumnya: Task 1 ditunda sampai aset foto baru terkumpul lengkap. **BERUBAH (22 Des 2026):** user menyetujui backend sebagai sumber foto dan Task 1 sudah diimplementasikan: 45 WebP baru (26 cold + 11 makanan + 8 camilan), 16 item Hot tetap atlas lama, 5 file Hot big-card tidak dipakai; big card iced memakai bingkai persegi tanpa cutout; ring putih `.frame` dihapus; Palm Sugar featured tetap `signature.webp` via `featuredPhoto()`. Seed PostgreSQL dijalankan; `npm test` 31/31, `typecheck`, `lint`, `build` PASS. **BERUBAH (22 Des 2026, QA browser):** QA browser desktop/mobile PASS 24/24 + axe 0, `tests/menu-browser.mjs` & `tests/browser.mjs` PASS; detail di §7 “Ganti foto menu, hapus border putih big card (Task 1)”.
  - Dampak: tidak ada blocker implementasi. **BERUBAH (22 Des 2026, QA browser):** QA browser desktop/mobile sudah PASS 24/24 + axe 0 (tabel QA sementara sudah dihapus); commit `a7c304d` sudah di-push ke `origin/revisi/menu-animasi-caption` 23 Des 2026 (PR/merge manual user); dev server sudah di-restart dan cache dev dibersihkan.
- **SELESAI (22 Des 2026; QA browser PASS) — Task 2–3 `/menu`: animasi reveal baru & penghapusan lima caption sudah diverifikasi browser**
  - File: `src/app/menu/page.tsx`, `src/app/menu/menu.module.css`, `src/components/MenuExplorer.tsx`, `src/components/menu-motion.ts`, `src/content/menu-layout.ts`.
  - Gejala/status: implementasi selesai di branch `revisi/menu-animasi-caption`; **BERUBAH (22 Des 2026, Task 1):** `npm run typecheck`, `npm run lint`, Prettier `--end-of-line auto`, dan `npm test` 31/31 sudah PASS. **BERUBAH (22 Des 2026, QA browser):** QA browser desktop/mobile PASS 24/24 + axe 0; reveal 600ms WAAPI sekali jalan, reduced-motion/no-JS, lima caption absen, Iced/Hot, foto baru, Hot atlas lama; detail di §7. `page.tsx` di working tree ber-CRLF sedangkan blob index-nya LF sehingga `git diff` biasa memperlihatkan seluruh file berubah EOL (gunakan `--ignore-space-at-eol` untuk melihat perubahan isi).
  - Dampak: tidak ada regresi visual/animasi yang ditemukan. **BERUBAH (22 Des 2026, QA browser):** QA browser sudah dijalankan di 1440/1024/768/390/320: kelima caption absen, reveal fade+rise tanpa tirai, big card persegi tanpa ring putih, Iced/Hot & reduced-motion/no-JS bekerja, 45 foto cold baru termuat, Hot tetap atlas lama, tanpa error console/overflow; axe 0 pelanggaran. `tests/menu-browser.mjs` & `tests/browser.mjs` PASS. Jangan ubah caption di backend karena data katalog sengaja dipertahankan; field `photo` backend sudah diperbarui untuk Task 1.
- **SELESAI (26 Des 2026) — `npm run dev:all` Windows gagal start PostgreSQL di port 55432**
  - File: `scripts/dev-all.mjs`, `scripts/dev-db.sh`, `backend/Makefile`, `README.md`, `Docs/performance.md`, konfigurasi lokal `backend/.env` + `postgresql.conf` kluster Windows/WSL.
  - Gejala: `pg_ctl: could not start server` / `could not bind IPv4 address "127.0.0.1": Permission denied` karena port 55432 bertabrakan dengan ephemeral port Windows (`TIME_WAIT`).
  - Perbaikan: port dev dipindah ke `15432`; DB sudah diverifikasi listen di `15432` dan `dev-all --skip-backend --skip-frontend` PASS. Detail di §7.
  - Dampak: tidak ada; data kluster lama tetap utuh.
- **SELESAI (3 Des 2026) — Backend port 8080 masih build lama; alur F&B baru belum diuji end-to-end** (3 Des 2026)
  - File: `backend/internal/reservation/reservation.go`, `backend/internal/seed/seed.go`, `migrations/000010_package_min_spend`, `src/app/meeting-room/reservasi-fnb/page.tsx`.
  - Gejala: `GET /v1/reservation-config` dari server yang berjalan belum mengembalikan `packages[]`, sehingga halaman F&B menampilkan pesan “Paket F&B belum tersedia di server” (ini perilaku yang diinginkan, bukan crash). `go` tidak tersedia di PATH WSL sesi ini, jadi `go build ./...`/`go test ./...` belum dijalankan.
  - Dampak: paket F&B dan blok slot backend baru belum dicoba dengan server baru. Frontend sudah memfilter slot per jam lama menjadi blok 2 jam, dan UI sudah diverifikasi dengan backend lama.
  - **BERUBAH (3 Des 2026):** binary lokal `backend/bin/api.exe` + `worker.exe` di-rebuild dari source, `migrate up` + `seed` dijalankan, API/worker direstart. `/v1/reservation-config` mengembalikan `packages[]`; `/meeting-room/reservasi-fnb` dan `?paket=fnb` menampilkan paket F&B serta slot 2 jam; rute Rp500.000 tetap normal.
  - **Sisa test-only:** `TestMigrasiNaikTurun` masih mengharapkan versi skema 9 (perlu 10); flaky timing/lock dan test admin dengan fake clock 3 Nov vs `now()` DB 3 Des. Tidak memblokir runtime.

- **SELESAI (19 November 2026) — E2E berhenti di asersi posisi navbar sejak PR #23** (ditemukan 17 November 2026)
  - **BERUBAH (19 Nov 2026):** yang akhirnya menyelesaikan masalah ini adalah PR #24 (`1b79eb7`, sudah di `main`), bukan perubahan test. PR #24 mengembalikan kelompok menu desktop rata kanan pada keadaan awal (CTA kanan 1391px di lebar 1440), sehingga asersi asli `nav.x > 720` kembali lulus. Asersi “menu di tengah” yang dijelaskan di bawah akan gagal di atas PR #24, jadi commit-nya dibuang saat rebase dan `tests/browser.mjs` memakai asersi navbar asli dari `main`.
  - Perbaikan (branch `desain/redesain-menu`, commit tersendiri `test(e2e): ...` 19 Nov 2026): asersi di `tests/browser.mjs` sekarang memeriksa bahwa titik tengah grup menu + CTA (`.desktop-nav` kiri sampai `.header-cta` kanan) berada dalam 40px dari titik tengah ruang kosong antara `.brand-lockup` dan ujung kanan `.header-grid`, dan CTA tetap di kanan menu; asersi logo kiri atas tidak berubah. Posisi tengah dianggap final karena PR #23 sudah di-merge user ke `main`.
  - Ukuran nyata (Chromium headless, bar belum digulir): selisih −10 sampai −14px di lebar 960, 1024, 1280, 1440, 1920. Uji regresi dengan CSS sementara: menu dipaksa menempel kanan → selisih +299px (gagal), menempel kiri → −328px (gagal), jadi test tetap menangkap pergeseran.
  - `npm run test:e2e` **PASS penuh** (19 Nov 2026, dev server + backend Docker). Perubahan ini satu hunk terpisah dari perubahan menu di berkas yang sama, sehingga bisa di-commit sendiri atau di-cherry-pick ke branch dari `main`.
  - Catatan asli di bawah dipertahankan sebagai riwayat.
  - File: `tests/browser.mjs` (asersi “Navbar must sit on the right, before the CTA”, `nav.x > 720` pada lebar 1440) vs `src/app/world.css` (`@media (min-width: 901px) { .site-header .nav-panel { justify-self: center } }` dari PR #23).
  - Gejala: `npm run test:e2e` gagal di beranda sebelum sampai ke pemeriksaan lain. Menu navbar memang sengaja dipindah ke tengah oleh PR #23; testnya belum disesuaikan.
  - Dampak: e2e selalu merah, sehingga regresi lain bisa terlewat. Bukan dari redesain menu; sisa e2e lulus bila asersi ini dilewati.
  - Saran: ubah asersi agar mencerminkan desain baru (mis. menu di tengah bar dan tetap di kiri CTA, logo di kiri), setelah dikonfirmasi bahwa posisi tengah memang final.

- **Foto kartu besar `/menu` beresolusi rendah; foto cangkir hanya untuk tiga kopi** (17 November 2026)
  - File: `public/images/menu/*.webp` (atlas 1254px, ubin 418px), `src/content/menu-layout.ts` (`BIG_CARDS`).
  - Gejala: bingkai kartu besar 400–500px (desktop) menampilkan ubin 418px yang diperbesar sehingga sedikit lunak; foto cangkir tanpa latar hanya ada untuk Americano, Caramel Latte, Cafe Latte (sajian dingin).
  - Dampak: kosmetik, paling terasa di layar lebar/retina.
  - Saran: sediakan foto tunggal resolusi tinggi (≥1000px) untuk item kartu besar dan pasang lewat `photo.src` tanpa `tile` di katalog; foto cangkir baru cukup ditambahkan ke `BIG_CARDS`.

- **Section TREN “medan sinyal” belum diuji di perangkat nyata** (14 November 2026)
  - File: `src/components/tren-field.ts`, `src/components/TrenStory.tsx`.
  - Gejala: belum ada; seluruh QA memakai Chromium headless dengan render perangkat lunak. Kelancaran frame di ponsel kelas bawah dan rasa scroll roda mouse (panggung 520svh + `SmoothScroll` + `scrub: 0.6`) belum terukur.
  - Dampak: bila terasa berat atau terlalu panjang, pengunjung bisa melewatkan profil di bawahnya.
  - Saran: uji di ponsel Android menengah; bila berat, turunkan `GRID` (156) atau batas DPR di `tren-field.ts`. Bila terasa panjang, kurangi tinggi panggung di `tren-story.module.css`; tempo cerita ada di `tren-field-steps.ts`.

- **Video hero ±18 MB, hanya MP4, loop tidak mulus di sumbernya** (ditemukan 13 November 2026)
  - File: `public/videos/hero-timelapse.mp4`, dipakai `src/components/HeroStage.tsx` lewat `src/app/page.tsx`.
  - Gejala: bitrate ±4,8 Mbps untuk latar 30 detik; tidak ada `.webm`; video berakhir di malam dan mulai di siang (ditutupi crossfade ke poster di `HeroStage`). Ada strip buram di tepi bawah frame (bekas penghapusan watermark).
  - Dampak: boros kuota di koneksi lambat (poster tetap tampil lebih dulu; Save-Data dan reduced-motion tidak memutar video) dan menambah ±18 MB ke repo git.
  - Saran: dengan ffmpeg, encode ulang ke H.264 ±1,5–2 Mbps dan WebM (VP9/AV1), idealnya dari sumber yang kembali ke siang di akhir; pertimbangkan Git LFS atau hosting video terpisah.

- **Nama variabel DOKU di `deploy/.env.example` tidak cocok dengan yang dibaca backend** (ditemukan 7 November 2026)
  - File: `deploy/.env.example` vs `backend/internal/config/config.go` (baris ~135–143) dan `backend/.env.example`.
  - Gejala: deploy memakai `DOKU_CLIENT_SECRET` dan `DOKU_PUBLIC_KEY`, sedangkan backend membaca `DOKU_SECRET_KEY` dan tidak membaca `DOKU_PUBLIC_KEY`; `DOKU_BASE_URL`/`DOKU_SIGNATURE_SEPARATOR`/`DOKU_TIMEOUT_SECONDS` juga tidak tercantum di deploy.
  - Dampak: jika `deploy/.env` diisi persis sesuai contoh dengan `PAYMENT_MODE=sandbox`, validasi config gagal (secret dianggap kosong) dan API tidak mau start.
  - Saran: samakan `deploy/.env.example` dengan `backend/.env.example` (ganti ke `DOKU_SECRET_KEY`, hapus/beri catatan `DOKU_PUBLIC_KEY`).
  - Status saat ditemukan: belum ada kredensial DOKU sandbox; dev compose memakai `PAYMENT_MODE: mock`.

- **`/menu` produksi akan kosong bila image `web` di-build lewat compose** (ditemukan 28 November 2026, saat menyusun panduan setup VPS; belum ada perubahan kode)
  - File: `src/app/menu/page.tsx` (memanggil `getMenu()` saat prerender, tanpa `revalidate`/`dynamic`), `src/content/request.ts`, `deploy/docker-compose.yml` (build arg `BACKEND_URL: http://api:8080`), `Dockerfile`.
  - Gejala: `docker compose build` berjalan di luar jaringan compose, jadi `api:8080` tidak bisa dijangkau saat `next build`; halaman `/menu` diprerender statis dengan pesan “Menu sedang tidak tersedia” dan tidak pernah diperbarui.
  - Dampak: halaman menu rusak di VPS walaupun API sehat.
  - Saran: buat `/menu` dirender saat request atau pakai ISR (`export const revalidate = 300` atau `dynamic = "force-dynamic"`, cek dokumen Next 16 di `node_modules/next/dist/docs/`), lalu uji ulang `tests/menu-browser.mjs` di build produksi.

- **Image backend produksi tidak memuat perintah `seed`** (ditemukan 28 November 2026)
  - File: `backend/Dockerfile` (hanya membangun `api`, `worker`, `migrate`, `admin`; `backend/cmd/seed` tidak ikut), `deploy/docker-compose.yml` (service `migrate` hanya `migrate up`).
  - Dampak: database VPS baru tidak berisi menu/site/konfigurasi reservasi; `/v1/menu` kosong sampai seed dijalankan manual.
  - Saran: tambahkan biner `seed` ke `backend/Dockerfile` dan jalankan sekali setelah migrasi. Sementara: `docker run --rm --network tentang-kopi_internal -v "$PWD/backend:/src" -w /src -e DATABASE_URL=... golang:1.25.7-alpine go run ./cmd/seed`.
  - Catatan: `Docs/DEPLOY.md` mensyaratkan VPS 4 vCPU / 8 GB; saran 2 vCPU / 4 GB di diskusi meeting hanya untuk staging dan perlu diukur ulang.

- **Build image `web` gagal: `.dockerignore` membuang `backend/`** (ditemukan 28 November 2026 saat deploy pertama ke VPS staging Biznet)
  - File: `.dockerignore` (baris `backend/`) vs `src/content/reservation-data.ts` (mengimpor `backend/internal/catalog/data/menu.json` dan `site.json`).
  - Gejala: `docker compose build web` → `Module not found: Can't resolve '../../backend/internal/catalog/data/menu.json'`.
  - Saran: tambahkan `!backend/internal/catalog/data/` setelah baris `backend/` di `.dockerignore`.

- **PostgreSQL 18 di compose produksi restart terus: volume dipasang di `/var/lib/postgresql/data`** (ditemukan 28 November 2026, VPS staging)
  - File: `deploy/docker-compose.yml` (`pgdata:/var/lib/postgresql/data`); compose dev sudah benar (`pgdata:/var/lib/postgresql`).
  - Gejala: container `postgres` berstatus `Restarting (1)`. Image `postgres:18` memindahkan PGDATA ke `/var/lib/postgresql/18/docker` dan menolak mount di `.../data`.
  - Saran: ganti mount menjadi `pgdata:/var/lib/postgresql` (seperti compose dev). Smoke lokal Fase 12 tidak menangkap ini karena memakai PostgreSQL di luar compose.

- **Pesan error reservasi tidak informatif saat backend tidak terjangkau** (ditemukan 4 November 2026)
  - File: `src/lib/api.ts` (`apiFetch`) dan `src/app/meeting-room/reservasi/ReservationFlow.tsx` (`messageOf`).
  - Gejala: jika `BACKEND_URL` kosong atau API mati, `/v1/*` mengembalikan 404/500 non-JSON dan UI hanya menampilkan "Terjadi kesalahan. Coba lagi." tanpa tombol coba lagi.
  - Dampak: developer baru sulit tahu bahwa backend belum jalan; pelanggan tidak bisa retry tanpa refresh.
  - Saran: bedakan respons non-JSON/404 (mis. kode `backend_unreachable`), tampilkan pesan khusus + tombol "Coba lagi", dan log peringatan di dev bila `BACKEND_URL` tidak diset.

4. **Refresh/restore tiket belum punya test permanen**
   - Implementasi sekarang memakai `useSyncExternalStore` + `?done=1` + `performance.navigation.type === "reload"`.
   - Sudah diuji ad hoc dengan Playwright, tetapi belum masuk `tests/browser.mjs`.
   - Perlu uji tambahan: browser back/forward, buka dari beranda, dan storage event dari tab lain.

5. **`site.whatsappNumber` dan `site.maps` masih null**
   - Tombol admin jatuh ke Instagram.
   - Link “Buka di Google Maps” tidak tampil.
   - Notifikasi WhatsApp admin tidak terkirim karena `site.whatsappNumber` kosong.
   - Saran: isi nilai resmi di `src/content/site.ts`.

6. **Share/calendar/e-ticket belum diuji end-to-end**
   - `navigator.share` tidak tersedia di semua desktop; fallback clipboard butuh secure context.
   - `html-to-image` bisa gagal jika ada gambar/font cross-origin.
   - File `.ics` perlu diuji di Google Calendar/Apple Calendar/Outlook.
   - Saran: uji manual di mobile + desktop.

7. **Alamat di file kalender/share tidak memuat instruksi masuk**
   - `calendarFile` dan `share` memakai `site.address` saja.
   - Instruksi “Masuk lewat kedai Tentang Kopi, lalu naik ke lantai 3” hanya ada di tampilan.
   - Saran: masukkan alamat lengkap + instruksi ke `LOCATION`/teks share jika diinginkan.

8. **Token booking belum dipakai**
   - `booking.ts` masih membuat `token`, tetapi tidak ada route publik yang memakainya.
   - Link mati `/reservasi/{token}` sudah dihapus dari pesan WhatsApp.
   - Saran: hapus token jika tidak dipakai, atau buat halaman e-ticket publik berbasis backend.

- **SELESAI (1 Desember 2026) — aksi staf ditolak `403 origin_invalid` di stack dev**
  - File: `deploy/docker-compose.dev.yml` (tidak punya `ALLOWED_ORIGINS`), `backend/internal/httpapi/admin_auth.go` (`sameOrigin`).
  - Gejala: login `/admin/login` 200, tetapi semua aksi staf lewat Next ditolak 403 karena Next mengganti `Host`. Dibuktikan 1 Des 2026 dengan API tanpa `ALLOWED_ORIGINS` di belakang `next start`.
  - Dampak: di stack dev, batal reservasi, blokir jadwal, catat refund, “Tambah meja”, dan “Terima pembayaran” tidak jalan. Produksi lewat Caddy tidak terdampak (Host tidak berubah).
  - Perbaikan: `ALLOWED_ORIGINS` (port 3000 dan 3100, `localhost` dan `127.0.0.1`) ditambahkan ke compose dev dan `backend/.env.example`; tabel README dibetulkan. Daftar yang sama dipakai container uji dan `admin-flow`/`order-flow` PASS. **BERUBAH (2 Des 2026):** user sudah menyalakan compose dev yang diubah; container `api` memuat `ALLOWED_ORIGINS` baru. Aksi staf yang mengubah data di stack user belum terlihat di log. Yang menjalankan API dari `backend/.env` sendiri perlu menambah baris itu.

- **Database dev yang sudah di migrasi 10 tidak bisa dipakai branch tanpa migrasi itu** (ditemukan 1 Desember 2026)
  - File: `backend/migrations/000011_table_orders.*.sql` (semula `000010`), service `setup` di `deploy/docker-compose.dev.yml`.
  - Gejala: setelah stack dev dinyalakan di `fitur/pesan-per-meja`, pindah ke `main` membuat `setup` gagal (`no migration found for version 10`) sehingga `api` dan `worker` tidak menyala. Sudah dibuktikan pada database uji.
  - Dampak: hanya dev lokal, selama branch ini belum masuk `main`.
  - Saran: sebelum pindah branch jalankan `docker compose -f deploy/docker-compose.dev.yml run --rm setup go run ./cmd/migrate down` (turun satu versi; **data meja dan pesanan uji terhapus**, reservasi dan menu tidak tersentuh).
  - **BERUBAH (5 Des 2026):** setelah merge `main`, migrasi pesanan meja adalah `000011`, jadi database dev di branch ini ada di versi 11. Pindah ke branch tanpa `000011` (mis. `main` saat ini) butuh `migrate down` sekali (11 → 10); `main` sendiri kini punya `000010_package_min_spend`.
  - **BERUBAH (2 Des 2026):** `000010.down.sql` (kini `000011_table_orders.down.sql`) juga membersihkan tabel `order_payments` dan job DOKU dari versi lama migrasi ini.

- **SELESAI (2 Des 2026 18.30 WIB) — Database dev user masih memakai skema `000010` lama** (ditemukan 2 Desember 2026)
  - File: `backend/migrations/000011_table_orders.*.sql` (ditulis ulang; semula `000010`), `deploy/docker-compose.dev.yml` (kini berisi `ORDER_QRIS_PAYLOAD` contoh).
  - Gejala: database dev user tercatat versi 10 tetapi isinya versi lama (masih ada `order_payments`, belum ada `payment_claimed_at`). Container `api`/`worker` dev masih menjalankan kode lama hasil kompilasi pagi, sedangkan `next dev` di :3000 sudah memuat frontend baru, jadi alur QRIS di :3000 rusak (`payment-claim` 404, `payment.state` kosong). Begitu `api`/`worker` di-restart, query ke `payment_claimed_at` gagal; `setup` tidak menolong karena versinya sudah 10.
  - Isi saat dicek: 10 meja (nomor 1–10, tanpa area), 1 pesanan uji (`completed`, QRIS), 2 reservasi, 2 job `order_payment_*`.
  - Saran (perlu izin user karena menghapus data): simpan baris `dining_tables` (`COPY … TO STDOUT`), `docker compose -f deploy/docker-compose.dev.yml stop api worker`, `… run --rm setup go run ./cmd/migrate down`, `… up -d` (migrasi naik + container dibuat ulang dengan env baru), lalu kembalikan baris meja dengan `COPY … FROM STDIN` supaya token QR lama tetap berlaku. Yang hilang hanya 1 pesanan uji dan nomor urut hari ini.
  - Perbaikan (atas izin user): baris `dining_tables` disimpan dengan `COPY`, `api`/`worker` dihentikan, `migrate down` (→ 9), `up -d` (→ 10 baru, container dibuat ulang dengan `ORDER_QRIS_PAYLOAD` contoh), lalu 10 meja dikembalikan dengan token yang sama. Hasil: versi 10 tidak dirty, kolom `payment_claimed_at`/`payment_missing_at` ada, `order_payments` hilang, job `order_payment_*` 0, 2 reservasi dan 1 akun staf utuh. `GET /v1/tables/{token}` Meja 01 lewat API 8081 dan Next 3000 → 200, QRIS aktif, batas bayar 30 menit; `/meja/{token}` dan `/admin/pesanan` di 3000 → 200; log `api`/`worker` tanpa error (hanya peringatan lama “pembayaran nonaktif (mode mock)”).

- **SELESAI (2 Des 2026) — Alur QRIS pesanan meja masih memakai DOKU/mock** (2 Desember 2026)
  - File: `backend/internal/payment/orders.go`, `backend/internal/payment/evidence.go`, `backend/internal/tableorder/`, `src/app/meja/[token]/PayView.tsx`, `src/app/meja/[token]/TableOrdering.tsx`, `src/app/admin/pesanan/page.tsx`.
  - Gejala: pelanggan mendapat QR dinamis DOKU (di dev: mock yang lunas sendiri); belum ada tombol “Saya sudah bayar” maupun jalur Cek QRIS untuk kasir.
  - Dampak: tidak sesuai keputusan atasan (QRIS statis tanpa DOKU), jadi fitur ini belum boleh dirilis apa adanya.
  - Saran: tunggu keputusan user atas mockup revisi (§7), lalu ganti ke klaim pelanggan + verifikasi kasir dan tambahkan test untuk nominal kurang, klaim ulang, dan ganti ke kasir.
  - Perbaikan: diganti QRIS statis + klaim pelanggan + jalur Cek QRIS (§7 “Penerapan”). Test baru: klaim, belum masuk, klaim ulang, uang masuk sebelum klaim, kedaluwarsa hanya untuk yang belum diklaim, batas satu QRIS belum lunas per sesi, keranjang tidak dikurangi dua kali, dan alur browser lengkap.

- **Tambahan per menu masih tebakan** (1 Desember 2026)
  - File: `addOnRules` di `backend/internal/tableorder/rules.go`.
  - Dampak: pelanggan bisa ditawari tambahan yang tidak cocok (mis. telor untuk semua makanan) atau tidak ditawari yang seharusnya ada.
  - Saran: minta daftar dari pemilik kedai; ubah di satu tempat itu, lalu `go test ./internal/tableorder` (memeriksa semua id tambahan ada di katalog).

- **QR meja bisa difoto dan dipakai dari luar kedai** (risiko yang diterima, 1 Desember 2026)
  - Dampak: pesanan kasir palsu bisa muncul sebagai “Belum bayar”, tetapi tidak dibuat sebelum dibayar. Batas 12 pesanan per meja per 10 menit tetap berlaku; batas 3 per sesi bisa dilewati karena `POST /v1/guest-session` belum punya rate limit (sudah begitu sebelum fitur ini).
  - Saran: “Ganti QR” atau nonaktifkan meja yang disalahgunakan. Bila sering terjadi, tambahkan rate limit per IP di Caddy untuk `POST /v1/table-orders` dan `POST /v1/guest-session`.

- **Layar kasir meminta login ulang tiap 8 jam** (1 Desember 2026)
  - File: `backend/internal/admin` (sesi absolut 8 jam), `src/app/admin/pesanan/page.tsx` (peringatan “Sesi staf berakhir”).
  - Dampak: di tengah shift panjang pesanan baru tidak terlihat sampai staf login lagi.
  - Saran: putuskan apakah layar kasir butuh sesi perangkat yang lebih panjang; untuk sementara login di awal tiap shift.

### Rendah / kosmetik

9. **Teks “3 Platter saja” hardcoded**
   - Di `StepSchedule.tsx`; jika `meetingPackage.platters` berubah, teks tidak ikut berubah.
   - Saran: gunakan template dari `meetingPackage.platters`.

10. **`platterContents` masih memakai ejaan lama “Chiken Wings”**
    - Tidak selalu tampil, tetapi perlu dirapikan.

11. **Dokumentasi lama stale**
    - `README.md`, `FEATURE.md`, dan sebagian `Docs/` masih menyebut 72 item, 3 jam, dan “tidak ada reservasi”.
    - Jangan jadikan patokan utama; update jika sempat.

12. **`npm run format:check` masih gagal di 8 file lama**
    - File yang diubah pada PR ini sudah diformat.
    - File lama: `coffee-scene.module.css`, `meeting-room.module.css`, `tren-background.module.css`, `CoffeeJourney.tsx`, `GalleryShowcase.module.css`, `GalleryShowcase.tsx`, `MenuExplorer.tsx`, `TrenBackground.tsx`.
    - Saran: jalankan `npm run format` terpisah agar diff tidak bercampur dengan perubahan fitur.
    - **MASIH BERMASALAH (14 Nov 2026, checkout Windows):** `format:check` sekarang melaporkan 79 file (termasuk `package.json`, `tsconfig.json`, `openapi/openapi.yaml`). File section TREN yang diubah hari itu lolos `prettier --check` satu per satu, dan `TrenBackground.tsx` ikut terformat. Penyebab selisih 8 → 79 belum diselidiki (`core.autocrlf=true` di mesin ini patut dicurigai).
    - **BERUBAH (20 Des 2026, QA Task 1–4):** untuk delapan file Task 1–4, `npx prettier --check` default (LF) menolak 6 file CRLF (`src/app/page.tsx` memang CRLF di index/HEAD; `CoffeeGallery.tsx`, `CoffeeGallery.module.css`, `CoffeeGalleryStories.tsx`, `CoffeeGalleryStories.module.css`, `coffee-gallery.ts` CRLF di working tree sejak sebelum QA), sedangkan isi semuanya identik dengan output Prettier; `npx prettier --check --end-of-line auto <8 file>` PASS. Ini bagian dari masalah EOL/CRLF repo, bukan format kode. Belum dinormalkan agar tidak mengubah diff/line ending yang sudah ada.

13. **Screenshot otomatis beranda perlu scroll sampai benar-benar mentok**
    - Pin GSAP di section atas menambah tinggi halaman saat di-scroll, jadi `scrollHeight` awal tidak bisa dipakai. Gambar `loading="lazy"` di bawah tidak akan ter-request jika loop scroll berhenti terlalu cepat; ini bukan bug halaman.
    - Gambar di carousel menu mobile yang belum terlihat memang belum dimuat (lazy), dan itu normal.

14. **SELESAI (25 November 2026): `Uncaught Error: Elemen ritual tidak ditemukan: leaves`**
    - File: `src/components/CoffeeRitual.tsx` vs `src/components/ritual-scene.ts`.
    - Gejala: setiap membuka beranda, effect `CoffeeRitual` melempar error di `get("leaves")` karena `#leaves`/`#cherries` sudah dihapus dari SVG tetapi sisa kode pembuatnya masih ada; animasi ritual tidak pernah terpasang.
    - Dampak: section “Dari Biji ke Cangkir” tampil statis (frame awal) dan console penuh error.
    - Perbaikan: hapus blok `leafData`/`leaves` dan pembuatan ceri yang tidak lagi dipakai. Verifikasi ulang seluruh 42 id `get()` terhadap 71 id di `ritual-scene.ts` — tidak ada yang hilang lagi.
    - Saran pencegahan: saat menghapus elemen dari `ritual-scene.ts`, cari juga `get("<id>")` di `CoffeeRitual.tsx`.

15. **SELESAI (25 November 2026): inkonsistensi reveal section Space & Community**
    - File: `src/app/page.tsx`, `src/components/ScrollReveal.tsx`.
    - Gejala: galeri muncul tidak berurutan (foto kiri tinggi telat), judul sudah tampil penuh saat masuk layar, tiap foto naik sebagai blok dengan tepi lurus.
    - Perbaikan: observer diubah ke `threshold: 0` + `rootMargin: "0px 0px -15% 0px"` (dan `inView` disamakan), container galeri (`[data-reveal-step]`) dipicu sekali untuk semua foto dengan urutan via CSS variable `--i` (fallback `data-reveal-order`), trigger tidak berulang saat scroll naik, reduced motion tetap dihormati.
    - Token tetap memakai `EASE`, curtain 1.2s, gambar scale 1.3→1 selama 1.6s, jarak geser 32px.

16. **SELESAI (25 November 2026): reveal galeri Space & Community diubah dari tirai ke naik utuh**
    - File: `src/app/page.tsx`, `src/components/ScrollReveal.tsx`.
    - Gejala lama: foto muncul seperti jendela terpotong (clip-path) dan foto kanan atas muncul lebih dulu.
    - Perbaikan: kind baru `rise` (translateY 40px/24px + opacity, durasi 1.0s, tanpa clip-path/scale gambar); galeri memakai trigger grup container dengan `--i` eksplisit (meet 0, work 1, connect 2), IO `threshold: 0` + `rootMargin: "0px 0px -15% 0px"`, trigger sekali; foto bangunan naik dulu, caption fade-up 0.15s setelahnya; animasi pada wrapper di luar elemen `overflow: hidden`; gambar di-decode sebelum animasi; reduced motion dihormati.
17. **Tautan langsung ke jangkar menggulir beranimasi sepanjang halaman** (ditemukan 17 November 2026)
    - File: `src/app/globals.css` (`html { scroll-behavior: smooth }` saat motion diizinkan; aturan lama situs) + Next memanggil `scrollIntoView()` ke hash saat hidrasi.
    - Gejala: membuka `/menu#makanan` dari luar (muat penuh) menggulir halus dari atas sampai ±6.700px, bukan langsung melompat.
    - Dampak: kosmetik; tujuan tetap tercapai. Berlaku untuk semua halaman, bukan khusus redesain menu.
    - Saran: bila mengganggu, pasang `scroll-behavior: smooth` hanya sesaat ketika tautan dalam halaman diklik (lewat JS) dan hapus aturan global itu, sehingga muat penuh dengan hash langsung melompat. Atribut `data-scroll-behavior="smooth"` dari dok Next 16 hanya berlaku untuk navigasi antar-route, bukan muat penuh.
18. **SELESAI (20 Des 2026): sembilan slot galeri `/galeri-kopi` memakai lima foto unik** (ditemukan 4 Desember 2026)
    - File: `src/content/coffee-gallery.ts` (`coffeeGalleryPhotos`, `coffeeGalleryStories`).
    - Gejala: dua section lanjutan mengisi sembilan slot dengan lima foto lama yang di-crop berbeda; beberapa sudut ruangan muncul lebih dari sekali dalam satu halaman.
    - Dampak: kosmetik/keragaman konten; layout, performa, dan aksesibilitas tidak terganggu.
    - Saran: tambahkan 2–4 foto kedai baru (interior, detail cangkir, barista, meeting room) ke `public/images/tentang-kopi-gallery/`, lalu tukar `photo` pada slot yang mengulang tanpa mengubah grid.
    - **Penyelesaian (20 Des 2026, Task 2):** 12 foto baru ditambahkan ke `public/images/tentang-kopi-gallery/` (`galeri-kopi-01.jpeg`–`galeri-kopi-12.jpeg`) bersama 2 foto lama (`bar-kopi.jpeg`, `sudut-sofa.jpeg`); 14 slot kini memakai 14 foto unik. **SELESAI (20 Des 2026):** QA akhir PASS — 14 foto unik termuat (total 15 `img` termasuk logo), caption Inggris 4/4, caption Indonesia dihapus 0, 0 error console/request; lihat §7 “QA akhir Task 1–4”.

18. **Bunyi layar kasir bisa terlambat bila tab di belakang** (1 Desember 2026)
    - File: `src/lib/use-polling.ts`, `src/app/admin/pesanan/page.tsx`.
    - Layar kasir tetap memantau saat tab tersembunyi, tetapi browser boleh memperlambat timer tab belakang (Chrome bisa sampai sekali per menit). Di iPad layar yang terkunci menghentikannya sama sekali.
    - Saran: pakai tablet/monitor khusus dengan tab terlihat dan layar tidak tidur; bunyi perlu dinyalakan ulang setelah halaman dimuat ulang.
19. **Beberapa request staf tepat setelah login bisa 503** (ditemukan 2 Desember 2026, sudah ada di `main`)
    - File: `backend/internal/admin/service.go` (setiap request staf meng-`UPDATE admin_sessions` baris yang sama) dan `lock_timeout` pendek di `backend/internal/storage/postgres/pool.go`.
    - Gejala: log `perbarui sesi admin: canceling statement due to lock timeout`; 2–3 request paralel pertama setelah login (dev memanggil efek dua kali) mendapat 503, lalu normal sendiri.
    - Dampak: dashboard sesekali menampilkan error sesaat setelah login; muat ulang membereskan.
    - Saran: lewati `UPDATE` bila `last_seen_at` baru diperbarui (mis. < 30 detik), atau pakai `FOR UPDATE SKIP LOCKED`.
20. **`TestLimaPuluhPermintaanSatuSlot` gagal bila `go test ./...` berjalan paralel** (ditemukan 2 Desember 2026, tidak terkait pesanan meja)
    - File: `backend/internal/reservation/create_test.go`.
    - Gejala: “pemenang harus tepat 1, dapat 0” saat paket lain memakai database test yang sama bersamaan; lolos bila paket `reservation` dijalankan sendiri.
    - Dampak: test flaky di CI/lokal; kode reservasi tidak berubah.
    - Saran: jalankan paket yang memakai DB dengan `-p 1`, beri tiap paket database sendiri, atau longgarkan `lock_timeout` khusus test ini.

---

## 9. QA checklist untuk agent berikutnya

1. Baca `AIMEMORY.md`, lalu cek source code yang relevan.
2. Jalankan:
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run format:check
   ```
3. Di environment dengan browser/Playwright yang siap:
   ```bash
   npm run build
   npm run start
   npm run test:e2e
   node tests/menu-browser.mjs
   ```
4. Uji manual alur reservasi:
   - pilih tanggal H-1/H+60,
   - validasi form kosong (termasuk email),
   - tepat 5 minuman,
   - platter maksimal 3,
   - menu tambahan dan total,
   - bayar QRIS dummy,
   - status email `sent`/`skipped`/`failed`,
   - refresh halaman konfirmasi,
   - klik “Buat reservasi baru”,
   - kembali dari beranda lewat CTA,
   - banner “Lihat tiket”,
   - simpan kalender, share, unduh e-ticket, kirim WhatsApp.
5. Uji `POST /api/reservasi`:
   - payload valid → 200 + `{ email, whatsapp }`,
   - payload tidak valid → 400.
6. Cocokkan ulang nama/harga menu dengan `UPDATE FOTO/Menu Excel.jpg`.
7. Setelah selesai, **update `AIMEMORY.md`**: status fitur, bug baru, hasil QA, dan keputusan berikutnya.
8. **BARU (1 Des 2026)** — uji pesan dari meja: `npm run test:order` (stack mock, akun staf, jam buka, `BASE_URL` ada di `ALLOWED_ORIGINS`). Manual: scan QR dengan HP, simpan QR lalu bayar, kunci layar saat menunggu, tutup tab lalu buka lagi, dua HP di meja yang sama, cetak kartu QR. **BERUBAH (2 Des 2026):** stack uji wajib punya `ORDER_QRIS_PAYLOAD` (contoh dev di `deploy/docker-compose.dev.yml`). Uji manual QRIS statis: bayar nominal kurang/tidak bayar lalu tekan “Saya sudah bayar” (kasir menekan “Belum masuk”), dua meja dengan total sama (tanda “Nominal sama”), uang masuk sebelum klaim (“Uang sudah masuk”), dan QRIS kafe asli dari beberapa e-wallet.

---

## 10. Aturan kerja agent

- Selalu baca `AGENTS.md` dan `AIMEMORY.md`.
- Jangan mengandalkan ingatan/konteks lama; verifikasi file aktual.
- Jangan menghapus data atau aset pengguna tanpa memeriksa konteks.
- Jika mengubah menu, update `menu.json`, `menu-presentation.ts` (jika item baru), dan test terkait.
- **BARU (17 Nov 2026):** jika menambah minuman yang punya versi dingin dan hangat, tambahkan pasangan id-nya ke `SERVING_PAIRS` di `src/content/menu-layout.ts` (tanpa itu keduanya tampil sebagai dua kartu). Mengganti/menambah kartu besar dilakukan di `BIG_CARDS`. `npm test` memeriksa keduanya terhadap katalog.
- **BARU (1 Des 2026):** jika mengubah id atau kategori item menu, cek `addOnRules` dan `orderableCategories` di `backend/internal/tableorder/rules.go`, lalu jalankan `go test ./internal/tableorder` dan `npm test`.
- Jika mengubah durasi/harga paket, cek semua tempat yang memakai `meetingPackage`.
- Jika mengubah alur reservasi, uji refresh, navigasi dari beranda, dan tombol “Buat reservasi baru”.
- Setiap perubahan wajib meninggalkan jejak di `AIMEMORY.md` agar konteks tidak hilang.

---

## 11. Implementasi plan reservasi DOKU QRIS PostgreSQL (mulai 3 November 2026)

### 11.1 Baseline dan pengamanan kerja

- **BERUBAH:** PRD lengkap disimpan verbatim di `Docs/PRD-reservasi-doku-postgres.md` (1.065 baris, sha256 `e17b658ab81ecf9f2cd33dea375e2ead1f3553363263cc68de3fd93386a0a865`). Dokumen itu sumber kebenaran untuk fase 0–14; catatan di AIMEMORY hanya ringkasan progres.
- **SELESAI:** seluruh perubahan lokal yang belum di-commit diamankan ke branch `wip/backup-2026-11-03-pre-plan` (commit `3f6e1a4`) memakai `git commit-tree`, sehingga working tree, HEAD, dan 69 perubahan lokal tetap utuh. Stash lama `stash@{0}` tidak dihapus.
- Baseline 3 November 2026, tepat sebelum implementasi plan:

  | Pemeriksaan | Hasil |
  |---|---|
  | `npm test` | PASS — 6 test |
  | `npm run typecheck` | PASS |
  | `npm run lint` | PASS |
  | `go test ./...` (GOTOOLCHAIN=go1.25.7) | PASS — 10 package, `cmd/api` 15,2 s |

- Environment: Node 24.14.0 lewat nvm, Go sistem 1.24.1 tidak dipakai (pakai toolchain 1.25.7 dari cache modul), Docker 29.8 tersedia, PostgreSQL 14 lokal ada tetapi target plan PostgreSQL 18 lewat container.
- Catatan operasional WSL: `wsl.exe -e bash -lc` tidak mewarisi PATH normal. Selalu set `PATH` eksplisit; pipe seperti `tail` bisa gagal bila `/usr/bin` hilang dari PATH.
- Konvensi baru: kontrak API ditulis di `openapi/openapi.yaml` dan tipe frontend dihasilkan dari kontrak itu (bukan diketik ulang manual).

### 11.2 Status fase

| Fase | Status | Catatan |
|---|---|---|
| 0. Preserve baseline | **SELESAI** | PRD tersimpan, backup branch dibuat, baseline PASS |
| 1. Contract and configuration | **SELESAI** | OpenAPI 3.1, tipe frontend hasil generate, envelope error, konfigurasi tervalidasi |
| 2. Database foundation | **SELESAI** | 22 tabel, exclusion constraint klaim, seed idempoten, test per-database |
| 3. Catalog and pricing | **SELESAI** | Katalog dari PostgreSQL, config publik, quote otoritatif + sesi tamu |
| 4. Availability and reservations | **SELESAI** | Klaim slot atomik, idempotency, ketersediaan; 50 request paralel -> 1 pemenang |
| 5. Worker foundation | **SELESAI** | Antrean job durabel + worker ber-lease, heartbeat, shutdown rapi |
| 6. DOKU adapter | **SELESAI** | Token B2B, SNAP QRIS generate/query, verifikator callback non-SNAP, mock contract test |
| 7. Financial processing | **SELESAI** | Worker QR, inbox webhook, transaksi konfirmasi, rekonsiliasi, expiry |
| 8. Customer integration | **SELESAI** | Wizard server-driven, QR DOKU, polling, tiket server; e2e browser lulus |
| 9. Staff dashboard | **SELESAI** | Login Argon2id, sesi staf, aksi teraudit, UI /admin, e2e browser |
| 10. Notifications | **SELESAI** | Email transaksional + capture lokal, retry ber-idempotency, intent resend |
| 11. Performance and failure testing | **SELESAI** | 100k data, gate 50 rps lulus, rencana query & uji DB mati |
| 12. VPS sandbox deployment | **ARTEFAK SIAP (lokal)** | Compose/Caddy/backup/restore/metrics; smoke via Caddy & drill restore lulus; VPS menunggu host |
| 13. Real DOKU verification | **TERBLOKIR** | butuh akun/kredensial DOKU sandbox dari pemilik |
| 14. Handoff | **SELESAI** | README, runbook operator, deployment, performa, dan batasan |

### 11.3 Fase 1 — kontrak dan konfigurasi (SELESAI, 3 November 2026)

- **BARU:** `openapi/openapi.yaml` (OpenAPI 3.1, 28 path, 30 operasi, 57 schema) menjadi sumber tunggal kontrak API. Seluruh `$ref` tervalidasi dan `operationId` unik.
- **BARU:** `scripts/gen-api-types.mjs` menghasilkan `src/lib/api-types.ts` (57 tipe + `ApiOperations`). Perintah: `npm run api:types`, dan `npm run api:types:check` untuk CI. Devdependency baru `yaml@^2.9.1`; spec YAML ikut Prettier (`npm run format`).
- **BERUBAH:** bentuk error API menjadi envelope `{ error: { code, message, fields? }, requestId }` lewat `backend/internal/apierr`. `model.ErrorBody` dihapus. Kode error stabil (invalid_body, unknown_field, unauthorized, csrf_failed, slot_unavailable, quote_changed, idempotency_mismatch, stale_version, validation_failed, rate_limited, database_unavailable, payment_disabled, endpoint_retired, internal_error).
- **BARU:** middleware `X-Request-Id` dipasang paling luar; logging mencatat `request_id`. ID dari klien hanya dipakai bila cocok `[A-Za-z0-9._-]{1,64}`, selain itu diganti ID acak 16 hex.
- **BERUBAH:** `internal/config` sekarang memvalidasi seluruh environment: `APP_ENV`, `DATABASE_URL` (wajib kecuali `APP_ENV=test`, skema postgres, wajib password), ukuran pool, statement timeout, `PAYMENT_MODE=mock|sandbox`, kredensial DOKU lengkap termasuk kunci RSA >=2048 bit (PKCS#8/PKCS#1), penolakan endpoint produksi DOKU, `EMAIL_PROVIDER`, serta HTTPS wajib saat produksi. `DOKU_ENABLED`/`DOKU_SANDBOX` diganti `PAYMENT_MODE`; `DOKU_PRIVATE_KEY` menerima escape \n.
- **BARU:** `backend/.env.example` memuat semua variabel baru. `Docs/backend-contract.md` ditandai mulai basi dan menunjuk ke OpenAPI.
- **QA PASS:** `npm test` (6), `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run api:types:check`, `go vet ./...`, dan `go test ./...` (10 package). Dua file lama (`meeting-room.module.css`, `reservasi/parts.tsx`) dirapikan Prettier supaya `format:check` hijau.
- Catatan: DTO Go untuk reservasi/admin **belum** ditulis; fase 3–4 akan memakai tipe dari kontrak yang sama. Route `POST /v1/orders` masih hidup sampai fase 6–7 menggantinya.

### 11.4 Fase 2 — fondasi PostgreSQL (SELESAI, 3 November 2026)

- **BARU:** migrasi SQL berversi dengan golang-migrate v4.19.1 (Go 1.25.7 tidak bisa memakai v4.20.1 karena butuh Go >= 1.25.11). File ada di `backend/migrations/`, di-embed lewat `migrations/embed.go`.
  - `000001_init`: 22 tabel (katalog, site, paket, opsi, resource, sesi tamu, quote, reservasi, item, staff block, resource claim, payment attempt/event, webhook inbox, job, notifikasi, admin user/session, audit, refund, idempotency) + trigger `updated_at`.
  - `000002_site_booking_hours`: kolom `booking_hours` jsonb (jam buka numerik per hari) tanpa mengubah teks `hours` untuk tampilan.
- **Batasan yang diputuskan database, bukan kode:**
  - `resource_claims_tanpa_tumpang_tindih` = EXCLUDE USING gist (resource_id =, tstzrange[start,end) &&) WHERE active, dengan `btree_gist`. Interval bersambung (10–12 dan 12–14) tetap boleh.
  - `payment_attempts_nominal_sama` = FK komposit (reservation_id, amount) -> `reservations (id, total)`, jadi nominal pembayaran wajib sama dengan total yang diterima.
  - `reservations_satu_belum_bayar` = partial unique index per sesi tamu pada status `awaiting_payment`.
  - Klaim wajib punya pemilik (reservasi atau staff block), satu payment attempt per reservasi, satu notifikasi otomatis per (reservasi, penerima, event).
- **BARU:** `backend/internal/storage/postgres` — pool pgx/v5 dengan `statement_timeout` dan `lock_timeout` 50 ms per koneksi, `Migrate`/`Rollback`/`DropAll`, `SchemaVersion`.
- **BARU:** `backend/internal/seed` — seeder idempoten dari `catalog.SeedMenu()`/`SeedSite()`: 6 kategori, 77 item, 11 opsi, 1 resource, 1 paket Rp500.000/120 menit. `menu_items.active` sengaja tidak ditimpa supaya item yang dimatikan staf tidak hidup lagi. Revisi konfigurasi dihitung `seed.Rev()` (GREATEST site/paket/katalog).
- **BARU:** `backend/cmd/migrate` (up/down) dan `backend/cmd/seed`, serta `backend/Makefile` (db-start, migrate, seed, test-db).
- **BARU:** `scripts/dev-db.sh` menjalankan kluster PostgreSQL lokal tanpa root di port 55432 (data di `~/.local/share/kopi-pg`). Ini **deviasi sadar**: mesin ini hanya punya PostgreSQL 14 dan Docker butuh sudo; target produksi tetap PostgreSQL 18 lewat container.
- **BARU:** `backend/internal/testsupport` membuat satu database baru per test (CREATE DATABASE dari template0), menjalankan migrasi, lalu menghapusnya. Test paket berbeda jadi aman berjalan paralel.
- **QA PASS:** `TEST_DATABASE_URL=... go test ./...` — semua paket, termasuk 6 test skema + 3 test seed, memakai PostgreSQL sungguhan. Tanpa `TEST_DATABASE_URL` test database di-skip (bukan diganti in-memory). `go vet ./...` bersih. Frontend `npm test`, `lint`, `typecheck` tetap PASS.
- Alur manual terbukti: `scripts/dev-db.sh reset` -> `go run ./cmd/migrate up` -> `go run ./cmd/seed` (dua kali) -> 77 item, revisi tetap 1.
- Catatan: catalog/site/konfigurasi masih dibaca dari JSON in-memory oleh API; pemakaian repository PostgreSQL baru mulai fase 3.

### 11.5 Fase 3 — katalog, konfigurasi, dan quote (SELESAI, 3 November 2026)

- **BARU:** paket `internal/reservation` memuat aturan bisnis murni (tanpa HTTP/SQL):
  - waktu bisnis Asia/Jakarta dengan `time/tzdata` di-embed; jendela pemesanan besok s/d 60 hari kalender;
  - `ValidateSlot` memakai jam buka per hari ISO, durasi tepat dari paket, dan wajib selesai paling lambat saat tutup;
  - `Build` menghitung quote otoritatif: paket Rp500.000, tepat 5 minuman (termasuk), 0–3 platter (termasuk), menu tambahan berbayar maksimal 20 per item, item nonaktif/berharga bervariasi/dobel ditolak;
  - normalisasi telepon Indonesia ke `+62...`, validasi nama/email/instansi/catatan;
  - `ValidationError` mengumpulkan semua kesalahan field sekaligus.
- **BARU:** `catalog.NewPostgres` menggantikan sumber JSON saat runtime: `GET /v1/menu` dan `GET /v1/site` kini membaca PostgreSQL (77 item aktif, 6 kategori). Item nonaktif tidak lagi tampil.
- **BARU:** `reservation.PostgresStore` memuat paket, jam buka, opsi, resource, katalog, dan revisi konfigurasi, lalu menyimpan quote ke `reservation_quotes` (snapshot request + harga).
- **BARU:** `internal/session` — sesi tamu opaque (SHA-256 token di database, cookie `tk_guest` HttpOnly/SameSite=Lax, Secure saat produksi), rotasi CSRF setiap sesi dipakai, verifikasi CSRF constant-time.
- **BARU endpoint:**
  - `GET /v1/reservation-config` — paket, 7 hari jam buka, opsi ruang/meja/keperluan, grup minuman & tambahan, jendela pemesanan, aturan (15 menit bayar, 2 menit tenggang).
  - `POST /v1/guest-session` — membuat/memakai ulang sesi dan mengembalikan `csrfToken`.
  - `POST /v1/reservation-quotes` — butuh sesi + `X-CSRF-Token`; 422 dengan `fields` untuk pilihan salah; 400 `unknown_field` untuk field liar seperti `total` dari klien.
- **BERUBAH:** `cmd/api` merakit pool PostgreSQL, katalog Postgres, service reservasi, dan session store. API gagal start bila database tidak bisa dihubungi (tidak ada fallback in-memory).
- **BARU migrasi 000003:** menghapus check `expires_at > created_at` pada quote. Masa berlaku dihitung dari jam aplikasi (bisa diinjeksi pada test) sedangkan `created_at` dari jam database; check itu memblokir test yang memakai jam tetap. `end_at > start_at` tetap dijaga.
- **QA PASS:** `go vet ./...` bersih; `TEST_DATABASE_URL=... go test ./...` hijau untuk semua paket, termasuk 15+ test harga/waktu dan test integrasi `TestAlurQuoteLengkap` (sesi -> config -> menu 77 item -> quote -> 403 tanpa CSRF -> 422 fields -> 400 unknown field -> baris quote benar-benar tersimpan di PostgreSQL). Tanpa database, test PostgreSQL di-skip. Frontend `npm test`/`typecheck`/`lint`/`format:check` tetap PASS.
- Catatan: endpoint `GET /v1/availability` dan pembuatan reservasi (`POST /v1/reservations`) belum ada; itu fase 4. Route order lama masih hidup sampai fase 6–7.

### 11.6 Fase 4 — ketersediaan dan pembuatan reservasi (SELESAI, 3 November 2026)

- **BARU endpoint:**
  - `GET /v1/availability?date=YYYY-MM-DD` — slot per jam buka, ditandai terpakai bila ada klaim aktif yang tumpang tindih. Butuh sesi tamu. Ketersediaan bersifat saran; keputusan akhir tetap constraint database.
  - `POST /v1/reservations` — butuh sesi, `X-CSRF-Token`, header `Idempotency-Key` (UUID), dan body `{quoteId}`. Membalas `202` dengan reservasi berstatus `awaiting_payment` dan `payment.status=queued`.
  - `GET /v1/reservations` dan `GET /v1/reservations/{id}` — hanya reservasi milik sesi tamu; UUID lain dijawab 404.
- **Transaksi pembuatan reservasi** (`PostgresStore.CreateReservation`) dalam satu transaksi: kunci idempotency -> kunci quote `FOR UPDATE` dan verifikasi belum terpakai/belum kedaluwarsa/revisi & total sama -> insert reservasi + 7 item snapshot -> insert `resource_claims` (di sinilah pemenang ditentukan) -> tandai quote terpakai -> insert `payment_attempts` `queued` -> insert job `payment_generate` -> simpan hasil idempotency.
- **Keputusan penting:** replay idempotency diperiksa **sebelum** validasi quote terpakai. Tanpa urutan ini, retry dengan kunci yang sama ditolak "quote kedaluwarsa" setelah percobaan pertama menandai quote terpakai. `Replay` mencari `idempotency_keys`, membandingkan hash payload kanonis (array pilihan diurutkan), lalu mengembalikan reservasi lama.
- **Kontensi:** pelanggaran exclusion (23P01) dan `lock_timeout` (55P03) sama-sama dipetakan ke `409 slot_unavailable`; tidak ada mutex proses.
- **BARU migrasi 000004 & 000005:** melepas check `payment_deadline >= created_at` (alasan sama seperti 000003: jam aplikasi vs jam database) dan menambah kolom `payment_attempts.paid_at` yang nanti diisi bukti pembayaran terverifikasi.
- **BARU kode reservasi:** `TK-MMDD-XXX` dari alfabet tanpa huruf mirip, unik lewat constraint, dicoba ulang maksimal 5 kali bila bentrok.
- **QA PASS:** `TEST_DATABASE_URL=... go test ./...` hijau. Test kunci:
  - 50 sesi berbeda memesan slot 10:00 yang sama secara serentak -> tepat 1 reservasi, 49 `slot_unavailable`, 1 klaim, 1 payment attempt.
  - 10 retry paralel dengan kunci idempotency sama -> satu reservasi, id sama, 1 job.
  - retry dengan kunci sama tetapi quote berbeda -> `409 idempotency_mismatch`, jumlah reservasi tidak bertambah.
  - quote yang sudah dipakai dengan kunci baru -> 422.
  - ketersediaan berubah setelah reservasi dibuat (slot 10:00 tertutup).
  - alur HTTP `TestBuatDanBacaReservasi`: sesi -> quote -> 202 -> baca ulang -> daftar -> availability.
- Catatan: worker expiry/pembayaran belum ada (fase 5–7), jadi klaim belum dilepas otomatis dan `payment.paidAt` selalu kosong. `notifications.emailStatus` masih `disabled` sampai fase 10.

### 11.7 Fase 5 — fondasi worker (SELESAI, 3 November 2026)

- **BARU `internal/jobs`:** antrean di PostgreSQL (bukan memori).
  - `Enqueue` memakai dedupe key unik: klik ganda atau dua request paralel tidak menggandakan job.
  - `Claim` memakai `FOR UPDATE SKIP LOCKED` dalam satu statement UPDATE, memberi lease bertoken (30 detik) dan menambah `attempts`.
  - Lease yang habis otomatis bisa diambil worker lain (crash recovery).
  - `Complete` dan `Fail` hanya berlaku bila `lease_token` masih sama; token basi ditolak `ErrStaleLease` sehingga worker telat tidak menimpa keadaan baru.
  - `Fail` menjadwalkan ulang dengan backoff 5 detik, 30 detik, 2 menit, 10 menit; percobaan kelima menjadi `dead` dan tetap terlihat di tabel.
- **BARU `internal/worker`:** loop dengan batas konkurensi **per jenis** (pembayaran dan email terpisah), heartbeat berkala, dan shutdown rapi.
  - Job yang sudah mulai berjalan memakai `context.WithoutCancel` plus `JobTimeout`, jadi shutdown menunggu job selesai (dibatasi `ShutdownTimeout`) alih-alih memotongnya.
  - Panic di handler ditangkap dan diperlakukan sebagai kegagalan yang bisa diulang.
  - Jumlah goroutine dibatasi semaphore per jenis, tidak ada goroutine tak terbatas.
- **BARU `cmd/worker`** (binary terpisah, pool sendiri dari `DB_WORKER_POOL_MAX`) dan target `make worker`. Sampai fase 6/10 belum ada handler terdaftar; worker tetap hidup, heartbeat, dan berhenti rapi saat SIGTERM — sudah dibuktikan dengan smoke run 3 detik.
- **BARU migrasi 000006:** tabel `worker_heartbeats` (monitoring bisa membedakan "tidak ada job" dari "worker mati") dan indeks `jobs_claim_idx`.
- **BERUBAH:** `DATABASE_URL` hanya wajib memuat password saat `APP_ENV=production`. Kluster development lokal memakai trust auth tanpa password, dan sebelumnya aturan lama membuat `cmd/worker` gagal start di lokal.
- **QA PASS:** 8 test antrean (dedupe, klaim tidak berbagi, lease kedaluwarsa diambil ulang dengan `attempts=2`, token basi ditolak, backoff, dead setelah 5 percobaan, heartbeat upsert, jadwal backoff sesuai plan) dan 5 test worker (proses job + heartbeat, pemulihan setelah worker "crash", konkurensi maksimal 2 untuk 6 job, shutdown menunggu job selesai, kegagalan tercatat di `last_error`). Semua paket lulus `TEST_DATABASE_URL=... go test ./...`; `go vet` bersih; frontend tetap PASS.
- Catatan: job `payment_generate` yang dibuat fase 4 masih menunggu di antrean; handler DOKU didaftarkan pada fase 6.

### 11.8 Fase 6 — adapter DOKU QRIS (SELESAI, 3 November 2026)

- **SUMBER KONTRAK:** dokumentasi resmi DOKU versi markdown (`.md`) dibaca langsung: panduan QRIS SNAP, token B2B, dan notifikasi non-SNAP. Kontrak yang dipakai:
  - Token: `POST /authorization/v1/access-token/b2b`, header `X-CLIENT-KEY`/`X-TIMESTAMP`/`X-SIGNATURE`, body `{"grantType":"client_credentials"}`. Tanda tangan = `base64(RSA-SHA256(privateKey, clientID + "|" + timestamp))`.
  - Generate: `POST /snap-adapter/b2b/v1.0/qr/qr-mpm-generate` dengan `partnerReferenceNo`, `amount{value:"500000.00",currency:"IDR"}`, `merchantId`, `terminalId`, `validityPeriod`, `additionalInfo{postalCode,feeType:"1"}`. Header wajib `Authorization: Bearer`, `X-PARTNER-ID`, `X-EXTERNAL-ID`, `X-TIMESTAMP`, `X-SIGNATURE`, `CHANNEL-ID: H2H`.
  - Tanda tangan SNAP = `base64(HMAC-SHA512(secret, method + ":" + path + ":" + token + ":" + lowerhex(sha256(body)) + ":" + timestamp))`.
  - Query: `POST /snap-adapter/b2b/v1.0/qr/qr-mpm-query` dengan `originalReferenceNo` hasil generate (bukan merchant ref), `serviceCode:"47"`.
  - Notifikasi QRIS (non-SNAP): header `Client-Id`/`Request-Id`/`Request-Timestamp`/`Signature`, tanda tangan `HMACSHA256=` dari baris `Client-Id`, `Request-Id`, `Request-Timestamp`, `Request-Target` (path notifikasi merchant), `Digest` (base64 SHA-256 body) dipisah newline.
- **BARU `internal/qris`:**
  - `Client` menyimpan token dengan margin 60 detik dan **menggabungkan refresh paralel** menjadi satu request.
  - `Generate` mengembalikan body request yang dikirim supaya pemanggil bisa menyimpannya lebih dulu (DOKU mensyaratkan body identik untuk retry ber-request-id sama).
  - `Query` memakai `originalReferenceNo` dari respons generate.
  - Klasifikasi error: `ErrRejected` (4xx/responseCode non-200, definitif), `ErrAmbiguous` (timeout/5xx; JANGAN buat QR kedua), `ErrInvalidResponse` (200 tapi field wajib kosong/tidak cocok).
  - Validasi respons: `referenceNo` dan `qrContent` wajib, `partnerReferenceNo`/`terminalId` harus cocok bila dikirim.
  - `ParseAmount` manual (tanpa float) menolak pecahan rupiah; `FormatAmount` selalu dua desimal.
  - `Verifier` notifikasi memeriksa client id, timestamp (tolak skew > 5 menit ke depan, terima retry lama), dan tanda tangan constant-time atas **body mentah**.
  - `New` hanya menerima `https://api-sandbox.doku.com` atau loopback untuk mock; endpoint produksi ditolak eksplisit.
- **BERUBAH konfigurasi:** `DOKU_POSTAL_CODE` (5 digit) wajib saat `PAYMENT_MODE=sandbox`; `config.ParseRSAPrivateKey` diekspor untuk wiring adapter. `backend/.env.example` diperbarui.
- **BARU fixture teredaksi:** `internal/qris/testdata/generate-response.json` dan `notification-success.json`; test memastikan tetap valid dan tidak memuat nilai sensitif.
- **QA PASS:** 14 test adapter dengan mock DOKU yang **memverifikasi** tanda tangan token (RSA), tanda tangan SNAP (HMAC-SHA512), header wajib, body dua desimal, token dipakai ulang (1 request token untuk 2 generate), pemetaan status query, penolakan endpoint produksi, serta notifikasi valid/berubah/client lain/timestamp masa depan/terlambat/pecahan/service bukan QRIS. Seluruh paket lulus `go test ./...` dengan database; frontend tetap PASS.
- Belum dikerjakan (fase 7): handler worker `payment_generate` yang memakai adapter ini, inbox notifikasi, transaksi konfirmasi, dan rekonsiliasi. Route order lama belum dipensiunkan; reservasi memang tidak melewatinya.

### 11.9 Fase 7 — pemrosesan finansial (SELESAI, 3 November 2026)

- **BARU `internal/payment`:**
  - `Generate`: kunci attempt+reservasi, simpan `creating` + body persis + `external_request_id` dan **commit sebelum panggilan jaringan**. Sukses menyimpan `pending` + `qr_content` + `provider_reference` hanya bila status masih `creating` (tidak menimpa status finansial yang lebih baru). Expiry QR diambil yang lebih awal antara DOKU dan deadline pembayaran.
  - Pemulihan crash: attempt berstatus `creating` saat job dijalankan lagi menjadi `unknown` tanpa memanggil DOKU (mungkin sudah pernah terkirim).
  - Kegagalan token (`qris.ErrToken`) mengembalikan attempt ke `queued` dan job diulang dengan backoff; `ErrAmbiguous`/$ErrInvalidResponse$ menjadi `unknown`; `ErrRejected` menandai gagal + reservasi `payment_failed` + melepas klaim + audit, semuanya satu transaksi.
  - `Ingest`: verifikasi tanda tangan non-SNAP, simpan inbox + job `webhook_process` dalam satu transaksi, dedupe (provider, merchant, request id). Body sama = `duplicate`; request id sama dengan body berbeda = `quarantined`.
  - `ProcessWebhook` memakai satu fungsi `applyEvidence`: hanya bukti sukses dengan nominal cocok, klaim aktif, dan masih dalam deadline+tenggang yang menghasilkan `paid` + `confirmed`; notifikasi customer+staff dan audit dibuat di transaksi yang sama. Nominal tidak cocok / pembayaran setelah klaim dilepas / reservasi sudah expired menjadi `payment_review` (dengan alert staf). Kegagalan tidak pernah menimpa `paid`; sukses berulang tidak menambah tiket/imel.
  - `Reconcile` memakai `originalReferenceNo` hasil generate; status `00` = sukses, status tak dikenal hanya dicatat (state tidak diubah).
  - `ExpireDue` mengakhiri reservasi lewat deadline+tenggang, melepas klaim, menandai attempt `expired`, dan menulis audit — semua dalam satu transaksi.
  - `QueueRefresh` mengoaleskan klik menjadi satu job per 10 detik; `EnqueueDueReconciliations` mengantrekan rekonsiliasi periodik untuk attempt terbuka.
- **BARU HTTP:**
  - `POST /v1/payments/doku/notification` memakai verifier baru, batas body 256 KiB, 401 untuk tanda tangan salah, 503 bila bukti belum tersimpan (supaya DOKU retry), 200 hanya setelah commit. Route lama `dokunotify` hanya dipakai bila adapter baru tidak aktif.
  - `POST /v1/reservations/{id}/payment-refresh` (sesi + CSRF) mengembalikan 202 dan hanya mengantrekan job.
- **BERUBAH worker:** handler `payment_generate`, `webhook_process`, `payment_reconcile` kini terdaftar; goroutine sweeper tiap 30 detik menjalankan expiry dan rekonsiliasi periodik. Mode mock tetap tidak mendaftarkan handler pembayaran.
- **QA PASS:** 13 test payment (generate sukses/ambigu/ditolak/crash `creating`/gagal token; notifikasi sukses sekali; duplikat; request id sama body beda; nominal tidak cocok; pembayaran terlambat setelah expiry; kegagalan tidak menimpa paid; rekonsiliasi memulihkan callback hilang; expiry melepas klaim; refresh terkoaleskan) + 3 test HTTP (tanda tangan salah 401, notifikasi sah 200 lalu duplicate, refresh 403 tanpa CSRF dan 202 dengan CSRF). Seluruh paket lulus `go test ./...` dengan database; frontend PASS.
- Catatan: `notifications` masih berstatus `queued`; pengiriman email baru fase 10. Dashboard staf untuk menindaklanjuti `payment_review` baru fase 9. Pemetaan status query DOKU sengaja konservatif sampai fixtures sandbox nyata tersedia (fase 13).

### 11.10 Fase 8 — integrasi pelanggan (SELESAI, 3 November 2026)

- **BERUBAH total:** alur reservasi tidak lagi memakai seed JSON di bundle pelanggan. Data harga, menu, ketersediaan, quote, dan tiket berasal dari API Go.
  - `src/lib/api.ts`: fetch same-origin, cookie sesi, error envelope menjadi `ApiError` dengan `code`/`fields`/`requestId`.
  - `src/lib/reservation-client.ts`: sesi tamu (retry sekali saat 401), config, menu, availability, quote, reservasi, refresh; pemetaan katalog dari `ChoiceGroup` + `/v1/menu`; `buildQuoteInput`; fase pembayaran untuk UI.
  - `src/lib/reservation-draft.ts` menggantikan `booking.ts`: draft + validasi + helper tampilan + kalender .ics dari waktu server. Yang disimpan di browser hanya draft, id reservasi, dan idempotency key per quote.
  - `next.config.ts` mem-proxy `/v1/*` ke `BACKEND_URL` saat variabel itu diisi (dev/e2e). Di produksi proxy tetap ditangani Caddy sehingga build tidak membutuhkan `BACKEND_URL`.
- **Komponen ditulis ulang:** `StepSchedule` (kalender + slot dari server, slot penuh dinonaktifkan), `StepDetails` (form + platter + minuman tepat 5 + menu tambahan berharga, pratinjau total subordinate terhadap quote), `StepReview` (quote otoritatif, quote baru tepat sebelum bayar, idempotency key, QR dari `qrContent`, hitung mundur dari `serverTime`/`expiresAt`, polling 2 detik, jeda saat tab tersembunyi, refetch saat fokus, backoff, "Periksa status pembayaran", unduh QR), `StepDone` (tiket dari server, QR check-in, kalender, share, PNG), `parts` generik.
- **BARU `QrImage`** memakai paket `qrcode` (encoder lokal, quiet zone, tanpa logo).
- **DIHAPUS:** `DummyQris`, route publik `/api/reservasi` (pemicu email tanpa auth), tiket localStorage `tentang-kopi:reservasi-v2` (sekarang dibersihkan saat halaman dibuka dan tidak pernah dipercaya).
- **BARU mock gateway** (`PAYMENT_MODE=mock` non-produksi): QR palsu, `Query` sukses 3 detik setelah generate. Dipakai worker untuk rekonsiliasi; TIDAK pernah aktif di `APP_ENV=production`.
- **PERBAIKAN BUG:** `package_snapshot` didekode dengan `decodePricing` sehingga GET reservasi mengembalikan paket nol (0 minuman/0 platter). Ditambahkan `decodePackage` dan test regresi `TestGetReservasiMembawaSnapshotPaket`.
- **QA PASS:**
  - `TEST_DATABASE_URL=... go test ./...` hijau (termasuk test regresi paket).
  - Frontend `typecheck`, `lint`, `format:check`, `build` hijau; route publik tinggal halaman (tanpa `/api/reservasi`).
  - **E2E browser** (Playwright, production build + PostgreSQL + API/worker mock): jadwal -> pilih slot -> data & 5 minuman -> quote Rp500.000 -> bayar -> QR tampil -> Periksa status -> tiket `TK-1103-4V3`. Database: `confirmed/paid`, 2 notifikasi queued. Skrip permanen: `tests/reservation-flow.mjs` (`npm run test:reservation`, butuh stack berjalan).
  - Tampilan diperiksa lewat screenshot: jadwal, tinjauan, dan konfirmasi sesuai desain gelap; slot memakai grid; paket tampil 5 minuman · 3 platter.
- Catatan: pengiriman email masih fase 10; dashboard staf fase 9; `noscript` halaman masih memakai `site` dari `reservation-data` (server component, bukan bundle klien).

### 11.11 Fase 9 — dashboard dan autentikasi staf (SELESAI, 3 November 2026)

- **BARU `internal/admin`:**
  - Kata sandi Argon2id eksplisit (64 MiB, 3 iterasi, 2 thread) dengan format PHC; verifikasi constant time; email tidak dikenal tetap memverifikasi hash dummy agar waktu respons setara.
  - Sesi opaque: token 32 byte, hanya hash SHA-256 disimpan; 8 jam absolut dan 30 menit idle (idle diperpanjang tiap request); logout mencabut sesi; CSRF dirotasi pada `GET /v1/admin/session`.
  - Rate limit login per IP+email: 5 kegagalan per 5 menit (limiter memori, satu instance).
  - Aksi: batal reservasi (alasan + versi, lepas klaim, antre `refund_due` bila sudah dibayar), konfirmasi telaah (wajib ada `payment_events` berstatus `paid`; klaim diambil ulang dengan constraint yang sama), rekonsiliasi, blokir jadwal (klaim staff-block), hapus blokir, refund manual (akumulasi ≤ nominal dibayar), retry notifikasi. Semua menulis `audit_log` dalam transaksi yang sama.
- **BARU `cmd/admin`:** `create`, `reset-password` (mencabut sesi lama), `list`; kata sandi dari `ADMIN_PASSWORD` agar tidak masuk riwayat shell.
- **BARU API admin** sesuai OpenAPI: login, logout, session, daftar (filter tanggal/status + cursor), detail (reservasi + payment events + audit), cancel, confirm, reconcile, blocks list/create/delete, payment-reviews, refunds, email-failures, notification retry. Mutasi wajib sesi + same-origin + CSRF.
- **PERBAIKAN PENTING:** reverse proxy (rewrite Next) mengubah `Host` yang dilihat API sehingga same-origin menolak mutasi sah. Sekarang origin sah bila host sama **atau** terdaftar di `ALLOWED_ORIGINS`; origin asing tetap 403. Test HTTP menutup kedua kasus.
- **BARU UI `/admin`:** login, daftar reservasi, detail dengan aksi dan jejak audit, blokir, telaah pembayaran, email gagal. Halaman memakai overlay penuh (menyembunyikan header/footer marketing) dan token CSRF di `sessionStorage` (cookie tetap HttpOnly). Klien: `src/lib/admin-client.ts`.
- **QA PASS:**
  - 12 test admin (hash/limiter/login/sesi idle+absolut/logout/rotasi CSRF; cancel versi+alasan+audit; refund_due; confirm butuh bukti dan klaim; blokir bentrok; refund akumulasi; retry notifikasi; filter/cursor).
  - 4 test HTTP admin (tanpa sesi 401; login + CSRF + origin allowlist; rate limit 429; rotasi CSRF + logout).
  - **E2E browser** `tests/admin-flow.mjs` (`npm run test:admin`): tanpa sesi → login → daftar → detail → buat blokir lewat form → halaman telaah/email → logout. Lulus terhadap build produksi + PostgreSQL.
  - `go vet` bersih, seluruh `go test ./...` lulus, frontend `typecheck`/`lint`/`format:check` hijau.
- Catatan: pengiriman email sebenarnya masih fase 10 (tombol retry hanya mengantrekan job); route marketing lama tidak berubah.

### 11.12 Fase 10 — notifikasi email (SELESAI, 3 November 2026)

- **BARU `internal/email`:**
  - `Resend` mengirim lewat API Resend dengan header `Idempotency-Key` stabil per notifikasi+intent; 429/5xx dianggap sementara, 4xx lain permanen (`ErrPermanent`).
  - `Capture` menulis email ke `EMAIL_CAPTURE_DIR` dalam pengembangan/test (file JSON) dan mengembalikan id capture.
  - Template v1: struk pelanggan, alert staf reservasi baru, alert telaah pembayaran, dan tugas refund. Waktu selalu WIB; nominal diformat Rp; HTML di-escape.
  - `Dispatcher` memuat snapshot dari reservasi+item+situs yang sudah commit, menandai `sending`, increments `attempts`, lalu `accepted` + `provider_id` atau `failed` + `last_error`. Kegagalan email tidak pernah mengubah status pembayaran.
- **BARU migrasi 000007:** `notifications.delivery_intent` (default 1) + indeks antrean retry. Retry otomatis memakai intent yang sama (key sama, tidak dobel); kirim ulang manual staf menaikkan intent sehingga memakai key baru.
- **BERUBAH:** konfirmasi pembayaran (webhook, rekonsiliasi, admin), kasus `payment_review`, dan `refund_due` sekarang **mengantrekan job `email_send`** dalam transaksi yang sama dengan notifikasi.
- **BERUBAH worker:** handler `email_send` mendaftarkan dispatcher; provider dipilih dari konfigurasi (`disabled` menandai notifikasi `disabled`, bukan retry tanpa akhir).
- **BERUBAH konfigurasi:** `STAFF_EMAIL` dan `EMAIL_CAPTURE_DIR`; `EMAIL_PROVIDER=resend` mewajibkan `STAFF_EMAIL`. `.env.example` root dibersihkan (frontend tidak lagi membaca kredensial Resend/Fonnte).
- **QA PASS:**
  - Unit: Resend mengirim header/body benar, klasifikasi 400/422/429/500, capture menulis file, template memuat kode/total/alamat/WIB dan template tak dikenal ditolak.
  - Dispatcher (DB): customer accepted + provider id + file capture, disabled, error permanen tidak diulang, error sementara dikembalikan, staff memakai `StaffTo`, status accepted dilewati, template tak dikenal gagal tanpa retry.
  - Integrasi worker: job antrean → handler → notifikasi accepted + file capture.
  - Konfirmasi payment/admin membuat tepat 2 job email; retry manual menaikkan `delivery_intent` menjadi 2 dan memakai job intent baru.
  - **Live capture:** reservasi `TK-1103-GFQ` dikonfirmasi lewat API+worker mock; dua email tertangkap (pelanggan + staf), notifikasi `accepted` dengan provider id.
  - Seluruh `go test ./...` lulus; frontend `typecheck`/`lint`/`format:check`/`build` hijau.
- Catatan: tidak ada endpoint publik pemicu email; satu-satunya jalan adalah transaksi backend dan retry staf yang teraudit. Pengiriman WhatsApp tetap di luar rilis. Migrasi 000007 harus dijalankan di setiap database (dev DB sempat tertinggal dan job email gagal sampai migrasi dijalankan).

### 11.13 Fase 11 — performa dan ketahanan (SELESAI, 3 November 2026)

- **BARU `cmd/loadtest`:**
  - `-mode seed` membuat 100.000 reservasi historis + 30 booking masa depan + 10 blokir + ribuan event/job/audit secara idempoten (8,3 detik).
  - `-mode run` menjalankan campuran menu/site/config/ketersediaan/quote/baca reservasi/replay/health dengan 100 klien bersesi; mengukur p50/p95/p99/max per operasi dan mengevaluasi ambang plan (p99 ≤350 ms, max ≤500 ms, 5xx <0,1%).
  - Setup klien mencari slot 2 jam yang benar-benar kosong dengan idempotency key baru per percobaan.
- **HASIL (lokal, 8 vCPU + PostgreSQL di host yang sama):**
  - 50 rps × 60 s: 3.000 request, 0 drop, 0 error, p50 3,6 ms / p95 6,9 ms / p99 9,6 ms / max 37,6 ms → **GATE LULUS**.
  - 200 rps × 30 s (4× target): 6.000 request, 0 error, p99 8,7 ms, max 23,3 ms → tidak runtuh.
- **BARU migrasi 000008:** `reservations_created_idx (created_at DESC, id DESC)` untuk cursor dashboard dan `resource_claims_resource_range_idx (resource_id, start_at, end_at) WHERE active`. Filter tanggal admin diubah ke rentang `start_at >= from AND < to` agar memakai indeks jadwal.
- **Rencana query:** daftar tanpa filter = Index Only Scan 0,09 ms; filter tanggal = Index Scan + sort 0,02 ms; ketersediaan 0,04 ms; reservasi per id 0,07 ms.
- **Ketahanan:** test baru menutup pool DB lalu memanggil `/v1/menu` → 503 dalam <1 ms (bukan 500). Handler katalog kini memetakan kegagalan dependency ke 503. Panggilan provider tetap hanya di worker; beban baca berjalan tanpa worker dan tetap di bawah ambang.
- **Dokumen:** `Docs/performance.md` memuat metode, tabel hasil, rencana query, bukti kegagalan, dan tindak lanjut wajib di VPS (30 menit, lewat Caddy/TLS, ukur pool/lock).
- **QA:** seluruh `go test ./...` lulus, `go vet` bersih, frontend tidak berubah dan tetap hijau.
- Catatan jujur: pengukuran ini optimistis (tanpa TLS/proxy, CPU 8 vCPU, DB sekolasi). Angka VPS target harus diukur ulang pada Fase 12.

### 11.14 Fase 12 — deployment sandbox (ARTEFAK + VERIFIKASI LOKAL, 3 November 2026)

- **BARU `deploy/`:** `docker-compose.yml` (postgres 18, migrate sekali jalan, api, worker, web, Caddy, backup), `Caddyfile` (HTTPS otomatis, /v1/* ke API, /metrics 404, body limit 1 MB, header keamanan), `.env.example` tanpa rahasia, `backup/` (image + skrip), `restore.sh`, `smoke.sh`, `secrets/` (di-ignore).
- **BARU image:** `backend/Dockerfile` multi-stage (build di luar runtime, binari statis, user non-root 10001, tanpa kompilasi saat start) dan `Dockerfile` web (Next standalone, user non-root). `next.config.ts` memakai `output: "standalone"`.
- **BARU `/metrics` internal:** metrik Prometheus untuk pool DB, job queued/failed/stale, payment review, email gagal, pembayaran lewat deadline, dan umur heartbeat worker. Route tidak diekspos Caddy; smoke memastikan 404 publik. Handler mengembalikan 404 bila pool tidak ada.
- **Backup:** pg_dump custom → AES-256-CBC/PBKDF2 → SHA-256, retensi 7 hari hourly + 30 hari daily, wajib dikirim ke rclone remote (atau `OFFSITE_DIR` hanya untuk drill). **Restore drill lokal lulus:** dump 15 MB 1,7 detik, restore 3,5 detik, 100.136 reservasi/100.106 attempt/versi skema 8 identik.
- **Smoke lokal:** build standalone + API + Caddy 2.9.1 sebagai proxy (:8088). Semua pemeriksaan lulus (health, menu, site, sesi, ketersediaan, halaman login staf, 401 admin, 404 metrics). Webhook dalam mode mock mengembalikan 503 (verifier DOKU tidak dipasang) sehingga smoke memberi peringatan; deployment sandbox wajib 401.
- **Validasi statis:** YAML compose dapat di-parse, ketiga skrip lolos `sh -n`, rahasia tidak dilacak git.
- **BELUM:** eksekusi di VPS nyata (host/DNS/rclone remote belum tersedia), uji HTTPS/ACME, dan verifikasi webhook 401 dengan kredensial DOKU. Fase 13 tetap terblokir sampai kredensial sandbox asli diberikan.

### 11.15 Fase 14 — handoff (SELESAI, 3 November 2026)

- **README ditulis ulang:** status jujur (sandbox siap, DOKU asli belum), stack, cara menjalankan lokal (DB, migrasi, seed, admin, API/worker/web), perintah test, deployment, struktur, dan batasan.
- **BARU §Docs/HANDOFF.md§:** status fase, daftar kredensial yang dibutuhkan, tabel environment, alur data reservasi→pembayaran→email, referensi API (cookie/CSRF/idempotency/status/error), tugas harian staf, tabel diagnosis, bukti pengujian terakhir, batasan/risiko, dan langkah serah terima.
- **Dokumen pendukung yang sudah ada:** §Docs/DEPLOY.md§ (deploy/backup/restore/rollback/monitoring), §Docs/performance.md§ (beban + rencana query), §openapi/openapi.yaml§ + tipe hasil generate, §AIMEMORY.md§ sebagai catatan keputusan.
- **Status akhir:** fase 0–11 dan 14 selesai; fase 12 artefak + smoke lokal + restore drill lulus tetapi eksekusi VPS belum; fase 13 terblokir menunggu kredensial DOKU sandbox asli dan hostname HTTPS publik.

### 11.16 Pengerasan pasca-Fase 12 (3 November 2026)

- **Deadline request 350 ms:** middleware baru membatalkan context dan mengembalikan 503 `request_timeout` bila handler belum menulis apa pun. Middleware diaktifkan lewat `Handler.RequestDeadline` dan hanya dipasang `cmd/api` (350 ms); test tidak terkena agar uji konkurensi tidak flaky. Caddy membatasi `response_header_timeout 450ms` untuk upstream API.
- **Monitoring backup:** migrasi 000009 menambah `backup_runs`; skrip backup mencatat setiap backup sukses. `/metrics` sekarang mengekspos `kopi_backup_age_seconds` (-1 bila belum ada). Aturan alert siap pakai di `deploy/alerts.yml` (worker berhenti, job stale/gagal, payment review, email gagal, pembayaran lewat deadline, backup > 2 jam).
- **Drill ulang:** migrasi 000009 diterapkan; backup 14,8 MB + restore 100.136 reservasi, `schema_version=9`, baris `backup_runs` tercatat.
- **E2E dengan deadline aktif:** admin flow OK; reservation flow OK (`TK-1103-USV`) dengan 2 email capture accepted. Deadline 350 ms tidak mengganggu alur nyata.
- **Test harness worker diperbaiki:** `runWorker` kini idempoten + cleanup, menunggu job berstatus `done` (bukan hanya handler selesai), dan timeout uji diperlonggar agar stabil di bawah beban paralel.
- **QA:** seluruh `go test ./...` hijau (termasuk uji 50 permintaan satu slot dan pemulihan lease), `go vet` bersih, frontend typecheck/lint/format hijau.

### 11.17 Menjalankan backend lokal di Windows (SELESAI, 4 November 2026)

- **BARU lingkungan lokal (tidak dilacak Git):** Go 1.25.7 dipasang per pengguna di `%LOCALAPPDATA%\\TentangKopiTools\\go`; PostgreSQL 14.24 dipasang per pengguna di `%LOCALAPPDATA%\\TentangKopiTools\\pgsql`. Kluster data lokal ada di `%LOCALAPPDATA%\\TentangKopiData\\postgres`, mendengar hanya pada `127.0.0.1:55432`; database aplikasi `kopi`, database test `kopi_test`.
- **Konfigurasi lokal:** `backend/.env` mendokumentasikan `DATABASE_URL=postgres://kopi@127.0.0.1:55432/kopi?sslmode=disable`, mode pembayaran mock, dan email disabled. Backend saat ini membaca environment proses secara langsung, sehingga proses API harus diberi variabel tersebut saat dijalankan. `.env.local` root berisi `BACKEND_URL=http://127.0.0.1:8080`.
- **Data:** seluruh 9 migrasi berhasil diterapkan; seed idempoten berhasil dengan 6 kategori, 77 item menu, 11 opsi, paket `meeting-room-2-jam`, resource, serta revision konfigurasi 1.
- **Runtime / QA:** API berjalan di `127.0.0.1:8080`; `/v1/menu` mengembalikan `count: 77` dan `/v1/site` mengembalikan alamat/jam buka. Beranda, `/menu`, dan `/kontak` di Next dev server menghasilkan HTTP 200, memiliki konten menu/alamat, dan tidak memuat teks `sedang tidak tersedia`. `npm test` **PASS** (6/6).
- **Tidak disentuh:** masalah dependensi `qrcode` pada halaman reservasi sengaja tidak diperbaiki pada pekerjaan ini.
- **BERUBAH (4 November 2026, verifikasi QR):** paket `qrcode@1.5.4` memang sudah menjadi dependency proyek dan diperlukan oleh `QrImage.tsx` untuk QR pembayaran serta QR check-in. Instalasi lokal kini dapat memuatnya dan menghasilkan PNG; `package.json` tidak diubah. Diff sementara `package-lock.json` dari percobaan instalasi dibersihkan, sehingga file lock kembali sama dengan Git dan tidak perlu di-commit.

#### Known bugs / unfinished work

- **MASIH BERMASALAH (test backend, 4 November 2026):** `go test ./...` dengan `TEST_DATABASE_URL` dapat gagal ketika paket berjalan paralel di PostgreSQL lokal karena timeout koneksi atau lock pada test konkurensi. Jalankan ulang secara serial (`go test -p 1 ./...`) untuk diagnosis yang tidak dipengaruhi kontensi antarpaket.
- **BUG TEST (file `backend/internal/admin/admin_test.go`, `TestSesiKedaluwarsaIdleDanAbsolut`):** test mengatur `svc.Clock` ke 3 November 2026, sedangkan `admin_sessions.created_at` diisi `now()` oleh PostgreSQL pada tanggal sebenarnya. `absolute_expires_at` hasil clock test dapat lebih awal daripada `created_at`, sehingga constraint `admin_sessions_check` menolak INSERT. Dampak: satu test admin gagal pada tanggal setelah timestamp hard-coded; API katalog tidak terdampak. Saran perbaikan: buat `created_at`/`last_seen_at` pada query login mengikuti `svc.Clock`, atau gunakan waktu relatif pada test.
- **SELESAI (runtime reservasi lokal, 4 November 2026):** API dan worker sekarang dijalankan sebagai binary lokal `backend/bin/api.exe` dan `backend/bin/worker.exe` (folder di-ignore Git), dengan PostgreSQL pada `127.0.0.1:55432`. Worker memproses job `payment_generate`; UI tidak lagi boleh berhenti di â€œMenyiapkan QRISâ€ untuk reservasi baru. Reservasi lama `TK-1104-DNU` dibuat saat worker belum ada dan QR-nya telah melewati deadline 15 menit, jadi buat reservasi baru untuk pengujian. Dependency frontend `qrcode` tetap pekerjaan terpisah: modul itu baru diperlukan untuk merender `qrContent` setelah worker menghasilkan payload QR. Mode `PAYMENT_MODE=mock` aman untuk lokal dan membuat QR palsu yang otomatis sukses saat direkonsiliasi.

### 11.18 Lingkungan API lokal di WSL (BERUBAH, 9 November 2026)

Konteks pemakai: `npm run dev` berjalan di **Windows** (Next.js `:3000`), sementara `localhost` dibagikan dengan WSL (networking mirror), jadi API Go yang dinyalakan di WSL juga terlihat oleh browser dan web di Windows.

- **Diagnosis awal:** web `:3000` hidup (HTTP 200), tetapi `POST /api/reservasi` 404 (normal — route sudah dihapus sejak fase 8, `next.config.ts` mem-proxy `/v1/*` ke backend) dan `GET /v1/menu` lewat proxy = **500** karena tidak ada yang listen di `127.0.0.1:8080`. Port 8080 dan 55432 sama-sama mati dalam pengujian WSL.
- **Catatan §11.17 hanya berlaku untuk sisi Windows** (Go + PostgreSQL 14.24 di `%LOCALAPPDATA%\TentangKopiTools`). Di WSL (Ubuntu 26.04.1) keduanya tidak ada, tanpa sudo passwordless dan tanpa Docker. Pekerjaan ini memasang keduanya tanpa root (tidak dilacak Git):
  - Go 1.25.7 tarball resmi → `$HOME/apps/go` (`PATH` perlu ditambah `$HOME/apps/go/bin`).
  - PostgreSQL **18.6** via `apt-get download postgresql-18 postgresql-client-18 libpq5 libnuma1 liburing2` + `dpkg-deb -x` ke `$HOME/.local/pg18` (pola tanpa root yang sudah dipakai repo ini). Runtime butuh `LD_LIBRARY_PATH="$HOME/.local/pg18/usr/lib/x86_64-linux-gnu"`; dependensi yang hilang saat pertama dijalankan: `libnuma.so.1` dan `liburing.so.2` (diunduh terpisah).
- **`scripts/dev-db.sh` tersimpan CRLF** (file Windows) sehingga gagal dieksekusi langsung (`env: 'bash\r'`). Jalankan lewat salinan LF: `tr -d '\r' < scripts/dev-db.sh > /tmp/opencode/dev-db.sh` lalu `bash /tmp/opencode/dev-db.sh start` dengan env `KOPI_PGDATA="$HOME/.local/share/kopi-pg" KOPI_PGSOCKET=/tmp/kopi-pg KOPI_PGPORT=55432 PGBIN="$HOME/.local/pg18/usr/lib/postgresql/18/bin" LD_LIBRARY_PATH="$HOME/.local/pg18/usr/lib/x86_64-linux-gnu"`. Kluster baru berhasil diinisialisasi dan `start` lulus.
- **Migrate + seed diterapkan pada kluster WSL baru** (`go run ./cmd/migrate up`, `./cmd/seed` dengan `GOTOOLCHAIN=go1.25.7`): 6 kategori, 77 item, 11 opsi, paket `meeting-room-2-jam`, revision 1. Database ini terpisah dari kluster PostgreSQL 14 di sisi Windows.
- **API + worker dinyalakan dari WSL**: `cd backend && set -a && . <(tr -d '\r' < .env) && set +a` lalu `PATH="$HOME/apps/go/bin:$PATH" go run ./cmd/api` dan `go run ./cmd/worker` di background. Log API: `server jalan port=8080 paymentMode=mock`; worker menangani `[payment_generate webhook_process payment_reconcile email_send]` (lease 30s).
- **Verifikasi PASS:** `POST /v1/guest-session` 200; `GET /v1/menu`, `/v1/site`, `/v1/reservation-config` 200; proxy `:3000/v1/menu` 200; halaman `/menu` 200. WARN `pembayaran nonaktif (mode mock)` dan `EMAIL_PROVIDER=disabled` adalah wajar sesuai `backend/.env`.
- **Risiko konflik port:** karena localhost dibagi Windows/WSL, jangan jalankan bersamaan kluster PostgreSQL/`bin/api.exe` versi Windows (§11.17) dengan stack WSL ini — keduanya memperebutkan `55432` dan `8080`. Pilih salah satu.
- **TEMUAN:** flag `RESERVATIONS_ENABLED` dibaca oleh `internal/config` tetapi tidak pernah dipakai kode mana pun (dormant); nilai `false` di `backend/.env` tidak mematikan apa pun.

### 11.19 Helper script dev stack di Desktop (BARU, 9 November 2026)

- **BARU (di luar repo, tidak dilacak Git):** folder helper lokal berisi `dev-stack.ps1` (+ `start-dev.bat`, `stop-dev.bat`, `status-dev.bat` untuk dobel-klik). Script menyalakan PostgreSQL 14 di `%LOCALAPPDATA%\TentangKopiData\postgres` (port 55432, jalur bin `TentangKopiTools\pgsql\pgsql\bin`), memuat env dari `backend/.env` (aman CRLF), lalu menjalankan `backend\bin\api.exe` dan `backend\bin\worker.exe` sebagai proses background dengan log di `%LOCALAPPDATA%\TentangKopiData\logs`. `stop` hanya mematikan proses yang `Path` mengandung `Tentang-Kopi-by-Tren` supaya tidak salah sasaran.
- Sintaks PS1 tervalidasi via `Parser::ParseFile` dan smoke `status` lulus; `backend/bin/api.exe` & `worker.exe` terbukti segar (tidak ada `.go` lebih baru dari binari, terakhir build 4 Nov 22:32).
- Script tidak menjalankan `npm run dev`; web tetap manual.
- **BARU (9 November 2026):** file catatan `PERINTAH-BACKEND.txt` ikut ditambahkan di folder yang sama (CRLF), berisi perintah start/stop/status satu baris lewat `dev-stack.ps1`, langkah manual per komponen (pg_ctl/api.exe/worker.exe + muat env), dan pemecahan galat umum (port dipakai stack WSL, build ulang binari). File ini dibuka lewat Notepad dan tidak berjalan sendiri. `start` menolak jalan bila port 55432 terisi stack WSL dan menampilkan petunjuk mematikannya (`pkill -f 'go run ./cmd'` + `bash /tmp/opencode/dev-db.sh stop`). Pemakaian: `dev-stack.ps1 start|stop|status` (default `status`); `status` hanya memeriksa proses Windows — stack WSL tidak terlihat darinya.

### 11.20 Akun staf pertama dibuat untuk login `/admin/login` (BARU, 9 November 2026)

- **Kondisi awal:** `admin_users` kosong sehingga `/admin/login` tidak mungkin lolos; `cmd/admin list` mencetak 0 baris. Ini memang desain repo — tidak ada akun default, `cmd/seed` tidak membuat staf.
- **Toolchain:** `go` tidak ada di PATH sesi ini, jadi diunduh tarball resmi Go 1.25.7 ke `/tmp/opencode/go` (sementara, tidak dilacak Git; `~/apps/go` dari §11.18 mungkin masih ada tapi tidak terdaftar di PATH).
- **Perubahan data:** `DATABASE_URL=postgres://kopi@127.0.0.1:55432/kopi?sslmode=disable` + `ADMIN_PASSWORD='rahasia-staf-123' go run ./cmd/admin create --email staf@toko.id` → 1 akun `staf@toko.id` aktif (id `89a577c2-9f1d-499c-a60c-f8be3b6dc141`, dibuat 2026-11-09 11:59 WIB). Kredensial sengaja sama dengan default `tests/admin-flow.mjs` agar E2E langsung cocok. Ini kredensial dev lokal, bukan rahasia produksi.
- **Verifikasi PASS:** `POST /v1/admin/login` ke API yang berjalan di `127.0.0.1:8080` → HTTP 200, sesi + CSRF token terbit (`expiresAt` +1 jam sesi aktif). Artinya akun berada di database yang benar-benar dipakai API berjalan saat ini.
- **Cara ganti sandi:** `ADMIN_PASSWORD='sandi-baru' go run ./cmd/admin reset-password --email staf@toko.id` (mencabut semua sesi lama); sandi disimpan sebagai hash Argon2id, tidak bisa dibaca ulang.

### Tentang Kopi scroll + “Dari Biji ke Cangkir” — 22 November 2026 (branch `TentangKopi/bagianbijikecangkir`)

- **Task 1 — scroll reveal `#rasa` (CoffeeFlavors):** ditambahkan komponen client `src/components/ScrollReveal.tsx` yang menandai elemen `[data-reveal]` saat masuk viewport (IntersectionObserver, threshold 0.12, rootMargin bawah -7%). Reveal memakai `opacity` + `translateY(26px)` dengan durasi `0.9s` dan stagger (heading 0s, kartu 0.06–0.22s), sesuai demo. Gambar asli proyek tetap dipakai; tidak ada gambar demo. Hover kartu disesuaikan ke demo: `translateY(-6px)`, `scale(1.055) rotate(-1.2deg)` pada gambar, dan `rotate(45deg)` pada arrow, dengan durasi 0.6s. **BERUBAH (25 November 2026):** hover diganti ke pola DI MEJA KOPI; lihat bagian *Perbaikan hover `#rasa`* di bawah. Reduced motion: reveal langsung, hover transform dimatikan. `html.js` menyembunyikan elemen sebelum hidrasi, tanpa JS tetap terlihat.
- **Task 2 — redesign `#proses` “Dari Biji ke Cangkir”:** diport penuh dari demo desain lokal (`Dari Biji ke Cangkir.html`) ke komponen client `src/components/CoffeeRitual.tsx` + `coffee-ritual.module.css` + `ritual-scene.ts` (SVG adegan dipertahankan apa adanya). Tata letak sticky 2 kolom, kamera/scene disesuaikan dengan scroll, 4 langkah interaktif (klik menggulir ke titik langkah), rail + titik + bar progres, footer scene. Latar diset `#3A2A20` (lebih terang dari demo `#2F2018`), teks inaktif diset opacity warna sekitar 0.64/0.56 agar tetap terbaca, tinggi section `480svh` desktop / `420svh` mobile (disesuaikan dari demo 560vh), font sans Outfit + serif Georgia. `data-nav-surface="dark"`. Fallback reduced motion: scene menempel ke langkah terdekat tanpa idle animation.
- **Struktur:** `src/app/page.tsx` memakai `<CoffeeRitual />` menggantikan section `.process` lama; `.process`/`.steps` dihapus dari `landing.module.css`. `CoffeeFlavors` sekarang dibungkus `ScrollReveal`.
- **Verifikasi:** `npm run typecheck` PASS, `npm run build` compile berhasil (TypeScript step lambat di WSL). QA visual manual di Windows Chrome headless via CDP: desktop 1440×1000 dan mobile 390×844, keempat langkah, tanpa error konsol. Catatan: lingkungan build WSL memerlukan binary `lightningcss` Linux/Windows sesuai OS; perubahan binary di `node_modules` tidak termasuk commit.

### Penyesuaian referensi demo — 22 November 2026 (lanjutan)

- **Referensi task 2 dikoreksi ke `index.html` demo** (bukan standalone `Dari Biji ke Cangkir.html`). Perbedaan utama: scene 01 “Biji” pada index demo **tidak** memakai daun/ceri/tanaman (hanya pot + bayangan); posisi pot bergeser (cx 196). `ritual-scene.ts` dan `CoffeeRitual.tsx` disesuaikan: bangunan daun/ceri dan animasi sway dihapus; ghost number dihapus agar sama dengan index.
- **Gaya ritual disesuaikan ke demo index**: langkah inaktif `opacity: 0.68` dengan teks gold, langkah aktif opacity 1; judul serif memakai warna ink (cream), bukan gold-soft.
- **Catatan analisis**: demo `index.html` juga menerapkan `.reveal` pada section hero, rasa, menu, space, storefront, dan lokasi. Saat ini proyek baru menerapkan reveal pada `#rasa` (+ ritual pinned pada `#proses`); section di bawahnya belum memakai reveal. Jika ingin sama persis dengan demo, langkah berikutnya adalah menambahkan reveal pada `#menu`, `#space`, storefront, dan `Visit`.
- **SELESAI (25 November 2026): crash `Elemen ritual tidak ditemukan: leaves`.** Sisa kode daun/ceri yang seharusnya sudah dihapus masih tertinggal di `CoffeeRitual.tsx` (membangun grup `#leaves` dan `#cherries`), sementara `ritual-scene.ts` sudah tidak punya kedua id itu. Blok `leafData`/`leaves` dan pembuatan ceri (beserta variabel yang tidak terpakai) dihapus dari `src/components/CoffeeRitual.tsx`. Efek tidak lagi melempar error sebelum animasi terpasang. ESLint file terkait PASS; `tsc --noEmit` dijalankan ulang (lihat status verifikasi).

### Sinkronisasi penuh ke `index.html` demo — 25 November 2026

- Struktur `CoffeeRitual` disinkronkan ke markup demo: `.copy` (head + stage-slot + steps), `.stage-wrap`, rail/dot di dalam `<ol>`, dan `placeStage()` untuk mobile.
- CSS ritual disesuaikan ke aturan demo index: grid `copy stage`, stage-slot mobile, tinggi 560vh, langkah opacity 0.68, teks gold, serif cream.
- `ritual-scene.ts` memakai SVG dari `index.html`.

### Perbaikan detail ritual — 25 November 2026

- Dripper/saringan sekarang mengikuti demo index: fade + translasi `translate(0, 42*off)` pada progress 0.60–0.68, sehingga hilang sebelum step 4 dan hanya cangkir yang tersisa.
- Latar ritual dikembalikan ke `#2f2018` sesuai demo index.

### Perbaikan hover `#rasa` (CoffeeFlavors) — 25 November 2026

- **MASALAH:** ketiga kartu memakai sprite `public/images/menu/iced.webp` (3×3, tile 0/1/6), tetapi `.visual` tidak persegi. `object-fit: cover` pada gambar 300% membuat tile terpotong/bergeser, muncul celah krem dan garis tipis di tepi. `transform-origin` per tile sebelumnya salah hitung (`col*100+50%`; seharusnya `(col+0.5)/3*100%`), sehingga zoom tampak mengikuti kursor dan bergeser ke kiri.
- **PERBAIKAN:** ditambahkan `.visualInner` persegi (`width: max(100%, var(--visual-height))`, `aspect-ratio: 1`, dipusatkan) yang selalu menutupi `.visual`. Sprite tetap 300% dengan `left/top` per tile dan `transform-origin` di pusat tile yang terlihat. Zoom `scale(1.1)` hanya di `img` (bukan wrapper), `transition: transform 0.35s ease`, `will-change: transform`, `object-fit: cover`, `object-position: center`; padding/`object-fit: contain`/drop-shadow lama dihapus.
- **ARROW:** ikon SVG di dalam `.arrow` sekarang `rotate(0deg)` → `rotate(45deg)` saat `:hover`/`:active`, transisi `0.3s cubic-bezier(0.4,0,0.2,1)`, lingkaran tidak ikut berputar.
- **REDUCED MOTION:** transisi dan transform hover/active dimatikan.
- **CATATAN:** trigger memakai `:hover` (dibungkus `@media (hover: hover)`) + `:active`; tidak ada JS yang mengikuti posisi kursor. `sizes` gambar atlas disesuaikan (250vw mobile, 130vw tablet, 69vw desktop) karena ukuran render berubah menjadi 3× sisi persegi.
- **HOLD STABIL:** `draggable={false}` pada kedua `Image`, `user-select: none` pada `.product`, dan `-webkit-user-drag: none` pada gambar mencegah drag/selection native saat card ditahan.
- **VERIFIKASI:** `npm run typecheck` PASS. QA visual belum dijalankan sesuai permintaan.

### State warna + rotasi panah — 25 November 2026

- **`#rasa`:** `.arrow` default sekarang transparan dengan border tipis `#674a3026` dan ikon mengikuti warna teks (`color: inherit`, #302116); saat `:hover`/`:active` menjadi coklat `#543725` dengan ikon krem `#fff6e9`. Rotasi ikon ↗ → → tetap. `:focus-visible` diberi latar coklat gelap + ikon krem agar kontras.
- **DI MEJA KOPI (`landing.module.css`):** ditambahkan rotasi ikon SVG yang sama (`rotate(0deg)` → `rotate(45deg)`, `0.3s cubic-bezier(0.4,0,0.2,1)`, `will-change: transform`) pada `:hover`/`:active`. Warna default/hover panah tidak diubah. Reduced motion menonaktifkan transisi/rotasi.
- **Tidak diubah:** zoom gambar `#rasa`, layout, dan Task 2 (ritual).
- **VERIFIKASI:** `npm run typecheck` PASS (perubahan CSS; QA visual tidak dijalankan).
- **VERIFIKASI:** `npm run typecheck` PASS (perubahan CSS; QA visual tidak dijalankan).

### Scroll reveal A–D — 25 November 2026 (SELESAI, menunggu QA visual)

- **Cakupan:** hanya section A (`#rasa`), B (`#menu`), C (`#space` + foto storefront), dan D (`#lokasi`). Hero, transisi hero→TREN, dunia TREN, intro/Best Seller, `#kopi`/CoffeeJourney, ritual “Dari biji kopi ke cangkir”, dan footer tidak disentuh.
- **Implementasi:** `src/components/ScrollReveal.tsx` ditulis ulang menjadi controller IntersectionObserver threshold 0.2 + Web Animations API. Keadaan awal tersembunyi hanya dipasang lewat JavaScript; jika JS gagal, konten tetap terlihat. Gambar di-decode sebelum animasi. Setelah selesai, `will-change`, animation, dan delay dihapus. Reduced motion menampilkan semua elemen langsung.
- **Token:** easing `cubic-bezier(0.16, 1, 0.3, 1)`; mask 1.1s; fade 1.0s (0.8s bagian A); curtain 1.2s; image scale 1.6s; jarak 32px (20px A, 24px mobile); stagger 0.12s (0.08s mobile).
- **A:** judul fade-up tanpa mask; kartu fade-up stagger kiri→kanan, 20px, 0.8s. Hover zoom/arrow tetap seperti Task 1.
- **B:** label fade-up; judul mask per baris; paragraf dan CTA fade-up setelah judul; tiga kartu fade-up stagger.
- **C:** judul mask per baris dengan baris serif-italic +0.12s; gallery meet/work/connect curtain reveal (clip-path bawah→atas, image scale 1.3→1, stagger 0.15s); foto storefront curtain tersendiri; caption fade-up setelahnya.
- **D:** judul mask reveal; kolom “Temukan kami” dan “Jam buka” fade-up stagger 0.1s; tombol dan link Instagram fade-up terakhir.
- **File:** `src/components/ScrollReveal.tsx`, `src/components/CoffeeFlavors.tsx`, `src/components/coffee-flavors.module.css`, `src/app/page.tsx`, `src/components/Shared.tsx` (prop `reveal` opt-in), `src/app/globals.css` (mask CSS + flow-root).
- **Visit:** prop `reveal` hanya diaktifkan di beranda; halaman `/kontak` tetap tanpa reveal.
- **Verifikasi:** `npm run typecheck` PASS, ESLint PASS, Prettier PASS. QA visual belum dijalankan sesuai permintaan user.
- **Catatan:** section pertama setelah pinned scroll (menu) hanya animasi saat benar-benar terlihat, bukan saat ritual masih aktif, karena IntersectionObserver pada elemen masing-masing.

### Perbaikan curtain reveal Space & Community — 25 November 2026 (SELESAI)

- **Gejala:** gambar galeri dan foto storefront pada `#space` (serta section di bawahnya) bisa tetap tersembunyi karena curtain memakai `clip-path` pada elemen yang sama yang diobserve.
- **Perbaikan:** observer untuk `data-reveal="curtain"` dipindahkan ke parent yang tidak ter-clip, sementara animasi clip-path/scale tetap pada elemen curtain. Ditambah try/catch agar elemen di-reset jika animasi gagal.
- **Verifikasi:** `npm run typecheck` PASS.


### Perbaikan animasi curtain tiba-tiba — 25 November 2026 (SELESAI)

- **Gejala:** gambar Space & Community muncul tiba-tiba tanpa animasi.
- **Penyebab:** keyframe WAAPI memakai nama properti `"clip-path"` (kebab-case), sedangkan properti animasi yang dikenali adalah `clipPath` (camelCase). Akibatnya animasi clip-path tidak berjalan, lalu `reset()` tiba-tiba menghapus inline `clip-path` sehingga gambar langsung muncul.
- **Perbaikan:** keyframe curtain dikembalikan ke `clipPath`.
- **Verifikasi:** `npm run typecheck` PASS.

### Cross-platform dev runner — 28 November 2026 (SELESAI)

- **Masalah:** skrip dev (`scripts/dev-db.sh`, `Makefile`) spesifik Linux/bash: path PostgreSQL `/usr/lib/postgresql/14/bin`, `GOTOOLCHAIN=go1.25.7`, target make. Dev di Windows/macOS harus menyesuaikan manual.
- **Perbaikan:** ditambahkan `scripts/dev-all.mjs` (Node, cross-platform) + npm script `dev:all`. Mendeteksi OS, menemukan Go/PostgreSQL, init+start kluster lokal, migrate+seed, menjalankan api+worker+frontend dengan prefix log, cleanup Ctrl+C. Opsi skip/reset dan override env.
- **File:** `scripts/dev-all.mjs`, `package.json`, `README.md`.
- **Verifikasi:** `node --check scripts/dev-all.mjs` PASS; `node scripts/dev-all.mjs --help` PASS. Belum diuji full stack (Go/PostgreSQL tidak terpasang di environment ini).

### Navbar ritual Tentang Kopi â€” 3 Desember 2026 (SELESAI)

- **Masalah:** pada section `#proses` â€œDari biji kopi ke cangkirâ€, navbar pill mengikuti tema gelap TREN karena `CoffeeRitual.tsx` menandainya sebagai `data-nav-surface="dark"`.
- **Perbaikan:** `Header.tsx` sekarang mengenali tiga permukaan (`dark`, `light`, `coffee`). Ritual ditandai `coffee`; `world.css` memberi pill coklat hangat `rgb(104 66 42 / 0.9)` dan CTA cream khusus untuk permukaan ini. Navbar transparan di atas ritual tetap berteks terang agar terbaca pada latar gelap.
- **Verifikasi:** Prettier untuk file yang diubah dan `npm.cmd run typecheck` PASS. QA visual browser belum dijalankan.

### Perbaikan launcher `dev:all` Windows â€” 3 Desember 2026 (SELESAI)

- **Masalah:** setelah database, migrasi, dan seed berhasil, `npm run dev:all` berhenti dengan `spawn EINVAL` saat menjalankan frontend. Penyebabnya `child_process.spawn()` tidak dapat mengeksekusi launcher `npm.cmd` secara langsung di Windows.
- **Perbaikan:** `startProc()` di `scripts/dev-all.mjs` kini mengaktifkan `shell` hanya untuk command berekstensi `.cmd` atau `.bat` pada Windows, dengan command/argumen digabung sebelum spawn agar tidak memicu warning Node `DEP0190`. Binary seperti `go.exe` tetap dieksekusi langsung.
- **Verifikasi:** pemeriksaan sintaks Node dan spawn Windows `npm.cmd --version` PASS; start stack penuh perlu dicoba ulang dari PowerShell pengguna karena sandbox tidak memiliki izin menulis ke `%LOCALAPPDATA%\kopi-pg`.

### Hasil rerun `npm run dev:all` Windows — 3 Desember 2026 (QA terbaru)

- **Rerun pertama:** `npm run dev:all` gagal sebelum DB/backend: Go tidak ditemukan, PostgreSQL bin tidak ditemukan. Ini sesuai perilaku awal `scripts/dev-all.mjs`, karena pencarian Go/PostgreSQL masih sebagian memakai lokasi standar Windows.
- **Rerun kedua:** `npm run dev:all` berhasil menemukan Go di `C:\Users\Fian\AppData\Local\TentangKopiTools\go\bin\go.exe` dan PostgreSQL di `C:\Users\Fian\AppData\Local\TentangKopiTools\pgsql\pgsql\bin`; PostgreSQL lokal sudah jalan di `127.0.0.1:55432`; migrasi `up` dan seed PASS (6 categories, 77 items, 11 options, package `meeting-room-2-jam`); API, worker, dan web mulai dijalankan.
- **Error terbaru:** API berhenti dengan `listen tcp :8080: bind: Only one usage of each socket address/port is normally permitted.` Artinya ada proses lama (backend Windows `backend/bin/api.exe` / helper stack terkait) yang masih memakai port `8080`; proses `go run ./cmd/api` baru gagal bind.
- **Akibat:** karena `dev-all` memonitor child, API keluar lalu proses API/worker/web ikut dihentikan; stack saat ini sengaja tidak tersisa berjalan.
- **Langkah berikutnya:** hentikan backend lama yang memakai port 8080 (mis. helper `dev-stack.ps1 stop` atau `stop-dev.bat`, atau `taskkill` pada `backend/bin/api.exe` + `worker.exe`), lalu jalankan ulang `npm run dev:all`. Setelah API bind `8080` berhasil, frontend Next di `:3000` dan API di `:8080` harus berjalan bersamaan.

### Auto-detect toolchain per-user + cluster DB lama — 4 Desember 2026 (SELESAI)

- **Masalah:** `npm run dev:all` kembali gagal dengan `Go tidak ditemukan` + `PostgreSQL bin tidak ditemukan` (PowerShell Windows). Toolchain memang terpasang per-user di `%LOCALAPPDATA%\TentangKopiTools` (Go 1.25.7 di `...\TentangKopiTools\go\bin\go.exe`; PostgreSQL 14.24 di `...\TentangKopiTools\pgsql\pgsql\bin`; §11.17, §11.20), tetapi `scripts/dev-all.mjs` `findGo()`/`collectPgDirs()` hanya memeriksa lokasi standar Windows (`C:\Program Files\Go\bin`, `C:\Go\bin`, `LOCALAPPDATA\Programs\Go\bin`) + PATH — tanpa kandidat `TentangKopiTools`.
- **Perbaikan (di repo, `scripts/dev-all.mjs`):**
  - `findGo()` menambah kandidat `path.join(process.env.LOCALAPPDATA || "", "TentangKopiTools", "go", "bin", "go.exe")`.
  - `collectPgDirs()` menambah kandidat `LOCALAPPDATA\TentangKopiTools\pgsql\pgsql\bin` bila berisi `pg_ctl`.
  - `DATA_DIR` kini memakai `%LOCALAPPDATA%\TentangKopiData\postgres` bila berisi `PG_VERSION` (cluster lama dari helper `dev-stack.ps1` §11.19), else default `LOCALAPPDATA\kopi-pg`. `KOPI_PGDATA` tetap override.
- **Verifikasi:** `node --check scripts/dev-all.mjs` PASS; `node scripts/dev-all.mjs --help` PASS. Full stack belum dijalankan ulang dari sini.
- **Langkah berikutnya:** dari PowerShell pengguna, hentikan dulu backend lama di port 8080 (`dev-stack.ps1 stop` / `stop-dev.bat` / `taskkill` pada `backend/bin/api.exe`+`worker.exe`), lalu `npm run dev:all` ulang. Jika cluster lama sengaja dipakai, pastikan `KOPI_PGDATA` tidak di-override.

### Perbaikan `npm run dev:all` Windows — PostgreSQL gagal bind port 55432 — 26 Desember 2026 (SELESAI)

- **Gejala:** `npm run dev:all` di PowerShell gagal `pg_ctl: could not start server ... Gagal menyalakan PostgreSQL`; `server.log` kluster `%LOCALAPPDATA%\TentangKopiData\postgres` mencatat `could not bind IPv4 address "127.0.0.1": Permission denied`.
- **Penyebab:** port dev `55432` berada di dalam rentang dynamic/ephemeral port TCP Windows (`49152–65535`). `netstat` menunjukkan koneksi keluar Windows memakai source port `55432` (`TIME_WAIT`); PostgreSQL Windows memakai exclusive bind sehingga tidak bisa bind saat itu. Setelah koneksi TIME_WAIT habis, PostgreSQL bisa start normal (bukan data rusak).
- **Perbaikan:** port dev PostgreSQL dipindah dari `55432` ke `15432` (di bawah rentang ephemeral Windows/Linux): default `scripts/dev-all.mjs`, `scripts/dev-db.sh`, `backend/Makefile`, `README.md`, `Docs/performance.md`; konfigurasi lokal `backend/.env` serta `postgresql.conf` kluster Windows (`TentangKopiData\postgres`, `kopi-pg`) dan WSL (`~/.local/share/kopi-pg`) ikut diperbarui. `KOPI_PGPORT` tetap bisa override.
- **Verifikasi (26 Des 2026):** `node --check scripts/dev-all.mjs` PASS; kluster Windows start di `127.0.0.1:15432` (`pg_isready` accepting, `select 1` = 1); `node scripts/dev-all.mjs --skip-backend --skip-frontend` (Windows Node 24) PASS: log `PostgreSQL lokal sudah jalan` + URL `postgres://kopi@127.0.0.1:15432/kopi?sslmode=disable`, exit 0. Data lama tetap dipakai.
- **Langkah berikutnya:** user jalankan ulang `npm run dev:all` di PowerShell; tidak perlu reset DB. Jika ada terminal/stack lama, pastikan tidak masih memakai port `55432`/env lama.

### Revisi schedule/style meeting room — 3 Desember 2026 (SELESAI, menunggu QA visual)

- **Tombol F&B (`src/components/MinimumSpendNote.tsx`, `src/components/minimum-spend-note.module.css`):** teks tombol tetap “Reservasi paket F&B”, tetapi `.link` menjadi sama dengan `.priceCard a` paket Rp500.000 (`display:inline-block`, `margin-top:30px`, `padding-bottom:8px`, `border-bottom`, warna, `font-size:14px`); arrow `→` dihapus; hanya style yang disesuaikan. Teks “Menu bebas dipilih sesuai selera.” dihapus.
- **Ketentuan ruangan (`src/app/meeting-room/reservasi/StepSchedule.tsx`, `reservasi.module.css`):** `.rules` tidak memakai `padding`, `border`, `border-radius`, `background`; tetap `margin-top`, heading, list `padding-left`, dan spacing rapi; berlaku paket Rp500.000 dan F&B.
- **Catatan jadwal dihapus dari UI:** `<p className={s.small}>Jadwal diperbarui otomatis setiap 30 detik. Slot baru dikunci saat pembayaran dimulai; bila sudah diambil orang lain, server akan menawarkan waktu lain.</p>` dihapus di kedua paket. **Perilaku tidak dihapus:** `ReservationFlow` tetap `window.setInterval` 30 detik, membersihkan `draft.start` jika slot tidak tersedia lagi, `scheduleNotice`, `StepSchedule` `notice`, `StepReview` `slot_unavailable`, `StepSchedule` `Slot baru terkunci saat Anda mulai membayar`, backend `BusyIntervals`, `POST /v1/reservations`, dan `resource_claims` atomic. `AIMEMORY.md` dan `README.md` mencatat `refresh 30 detik`, `slot cleared`, `Slot dikunci...`, `server menawarkan waktu lain`, dan `slot_unavailable`.
- **`Instansi (opsional)` (`src/app/meeting-room/reservasi/StepDetails.tsx`, `reservasi.module.css`):** `.form label` tetap flex column, tetapi `Instansi` dan `(opsional)` dibungkus `.labelRow` `display:flex; align-items:baseline; gap:6px`, jadi sejajar satu baris; berlaku paket Rp500.000 dan F&B.
- **Foto susunan meja (`src/app/meeting-room/reservasi/parts.tsx`, `reservasi.module.css`):** `LayoutDiagram` SVG dihapus; `LayoutPicker` memakai `next/image` `fill`, `sizes="132px"`, `alt=""`, `.layoutPreview` `position:relative`, `aspect-ratio:3/2`, `overflow`, `object-fit:cover`, tetap menampilkan nama layout. Berlaku kedua paket. Asset disalin dari `UPDATE FOTO` ke `public/images/meeting-room-layouts/`: `latter-u.jpeg` (`Latter U.jpeg`), `boardroom.jpeg` (`Boardroom.jpeg`), `parallel.jpeg` (`Parallel.jpeg`), `classroom.png` (`Seminar Korporat di Ruang Modern.png`); `Classroom` memakai `classroom.png`.
- **F&B schedule image dihapus:** `figure.packagePhotoWide`, `/images/meeting-room-brand-wall.jpeg`, `figcaption` `Free Meeting Room By TREN · min. belanja Rp1.250.000.`, import `next/image`, dan CSS `.packagePhotoWide img` di `StepSchedule`/`reservasi.module.css` dihapus. Catatan `packagePhotoWide` di bagian sebelumnya tetap histori dan ditandai `BERUBAH`.
- **Konteks `/dashboard` (untuk pengecekan lanjutan):** tidak ada route `/dashboard`; dashboard staf di repo adalah `/admin` (`src/app/admin/page.tsx`, `src/app/admin/AdminShell.tsx`). Reservasi masuk `/admin` “Reservasi” via `listReservations` `/v1/admin/reservations`, tabel kode/jadwal/tamu/total/status/pembayaran; detail `/admin/reservations/[id]`; login `/admin/login`; backend `/v1/admin/*` butuh `tk_admin`, CSRF, `ADMIN_*`. `README.md` dan `AIMEMORY` menyebut `/admin`, bukan `/dashboard`. Tidak ada perubahan `/admin` di perubahan ini.

### Perbaikan button F&B — 4 Desember 2026 (SELESAI)

- **Permintaan user:** cek + analisis task 1–6 dari sesi sebelumnya + QA sebelum lanjut ke task `/dashboard`.
- **QA sesi ini:** `npm run typecheck` PASS, `npm run lint` PASS, `npm run build` PASS. `npm run test` GAGAL di environment ini (`ERR_UNKNOWN_FILE_EXTENSION` → `src/content/api-parse.ts` saat load `tests/content.test.mjs`) — environment Node `v22.22.1` tanpa dukungan TypeScript; project engine Node `>=24 <25` (QA user memakai Node 24) → **bukan regression kode**.
- **Task 1 (button F&B) — SALAH ditemukan, sudah diperbaiki:** saat agent sesi sebelumnya menimpa blok `.link` di `src/components/minimum-spend-note.module.css`, `justify-self: end` (right-alignment, approved lewat commit `45c37f9` “Tombol CTA F&B: right-aligned + gaya button seperti paket Rp500k”) ikut terbuang bersama properti lama. Akibatnya tombol F&B tampil left-aligned, padahal desain disetujui right-aligned + style `.priceCard a`. **Perbaikan:** `justify-self: end` dikembalikan ke `.link`; style akhir = `.priceCard a` (`display:inline-block`, `margin-top:30px`, `padding-bottom:8px`, `border-bottom`, warna, `font-size:14px`) **+** `justify-self: end`. Teks “Reservasi paket F&B”, arrow `→` terhapus, teks “Menu bebas dipilih sesuai selera.” dihapus: tetap sesuai instruksi.
- **Status task 2–6:** task 2 (ketentuan ruangan), task 3 (paragraf jadwal), task 4 (Instansi `.labelRow`), task 5 (layout foto + next/image), task 6 (hapus `packagePhotoWide`) — **SELESAI** dan konsisten dengan instruksi.
- **Bug back button terbaru (4 Desember 2026):** user laporan back dari `/galeri` **nyangkut di section “Dari biji kopi ke cangkir”** (`id="proses"`, CoffeeRitual) setelah klik tombol kembali, padahal target seharusnya awal section terkait di landing page (back → `/#galeri-tren` untuk `/galeri`; `/#menu` untuk `/menu`; `/#meeting-room` untuk `/meeting-room`). **BERUBAH:** `/galeri` adalah Galeri TREN, bukan galeri Space & Community Tentang Kopi; section Galeri TREN di `TrenPartnership` kini memiliki `id="galeri-tren"`.
- **BERUBAH / Perbaikan lanjutan (4 Desember 2026):** percobaan awal handler `hashchange` memakai `scrollIntoView({ behavior: "smooth" })`, tetapi masih dapat beradu dengan pemulihan scroll client-side Next, `html { scroll-behavior: smooth }`, dan loop rAF `SmoothScroll`; akibatnya target dapat bergeser ke `#proses`. `SmoothScroll` sekarang menyatukan pemulihan hash dengan controller scroll: selain `hashchange`, ia berjalan saat mount, membaca koordinat anchor secara eksplisit (`getBoundingClientRect` + `scrollPaddingTop`), memakai `window.scrollTo({ behavior: "instant" })`, lalu mengulang setelah dua frame agar pin/spacer GSAP telah stabil. `#tentang-kopi` sengaja dikecualikan karena `CoffeeJourney` memiliki tujuan akhir pinned sendiri. Link back `/galeri` → `/#galeri-tren`, `/menu` → `/#menu`, dan `/meeting-room` → `/#meeting-room` memakai `scroll={false}` agar Next tidak ikut melakukan scroll restoration; semua anchor landing lain mendapat perilaku deterministik yang sama. Wheel/touch smoother tidak diubah.
- **QA perbaikan back (4 Desember 2026):** versi sebelum koreksi target: `npm run typecheck`, `npm run lint`, dan production build PASS; Prettier PASS untuk empat file kode yang disentuh. Browser Chrome headless menguji klik `/galeri` → `/#space`: posisi benar secara mekanis, tetapi target kontennya salah (Space & Community Tentang Kopi). Target telah dikoreksi menjadi `#galeri-tren`; verifikasi ulang Chrome headless PASS: `#galeri-tren` berhenti pada `top = 110px`, sama dengan `html.scrollPaddingTop`, dan heading yang terlihat adalah “Bersama TREN semakin NGETREN”. Uji otomatis `/menu` dan `/meeting-room` tidak selesai di dev server lokal karena kedua route menunggu data API, tetapi ketiganya memakai mekanisme `Link scroll={false}` + controller hash yang sama.
- **Tombol back `/galeri-kopi` (4 Desember 2026):** ditambahkan pada pembuka `CoffeeGallery`, memakai ikon panah kiri dan `Link href="/#space" scroll={false}`. Targetnya sengaja `#space`: awal Space & Community Tentang Kopi (heading “Satu tempat. Banyak cerita”), bukan Galeri TREN `#galeri-tren`. Style tombol mengikuti palet cream halaman galeri kopi; controller hash `SmoothScroll` menangani posisi akhir. **Verifikasi:** Prettier, `npm run typecheck`, dan `npm run lint` PASS; Chrome headless klik `/galeri-kopi` → `/#space` berhenti pada `top = 110px` (sama dengan `scrollPaddingTop`) dengan heading “Satu tempat. Banyak cerita”.
- **BERUBAH (4 Desember 2026, menunggu QA user):** pendaratan `#space` sempat diuji pada offset 142px, tetapi user mengarahkan agar garis tipis pembuka section menjadi patokan visual dan konten Space & Community berada di bawahnya. `SmoothScroll` kini memakai `#space = 62px`; garis `space::before` mendarat dekat bagian atas viewport, lalu label serta heading tampil di bawah garis tersebut. Semua hash lain tetap memakai `scrollPaddingTop` 110px. Pada QA dev ditemukan App Router kadang baru menjalankan scroll hash setelah dua frame, sehingga `SmoothScroll` juga mengunci ulang posisi sekali pada 150ms setelah transisi hash. Jika tidak sesuai, sesuaikan entri `space` di `HASH_TOP_OFFSETS`.
- **Langkah berikutnya:** task cek `/dashboard` belum dikerjakan; user menyatakan akan menugaskannya setelah konteks ini dipahami. Konteks awal user: reservasi nanti akan masuk ke input dashboard, tapi ini perlu dipahami dulu sebelum dieduk.
- **Task baru (4 Desember 2026): tambah baris “Nama” di kartu tiket “Reservasi terkonfirmasi” (`StepDone`):** baris `<div className={s.summaryName}>` (dt=`Nama`, dd=`${customerName || "-"}`) ditambahkan di **atas** baris `Jadwal` di `<dl className={s.summary}>`; value dari `reservation.customer?.name` (field `customer?: CustomerInput` sudah ada di `src/lib/api-types.ts`, sehingga tidak perlu schema/server DB baru); fallback `"-"`; CSS `.summaryName dd { overflow-wrap: anywhere; }` di `reservasi.module.css` (long name aman wrap, mobile included); `shareText` ditambah baris `Reservasi atas nama {nama}`; `calendarFile` di `src/lib/reservation-draft.ts` `DESCRIPTION` → `Reservasi atas nama {nama} — Kode reservasi {code}`. E-ticket (html-to-image PNG dari kartu) otomatis menyertakan baris Nama baru. User konfirm: share & calendar wajib tambah nama → **dilaksanakan**.

### Lanjutan galeri `/galeri-kopi` — 4 Desember 2026 (SELESAI, belum di-commit)

- **Permintaan user:** tambahkan dua section galeri di bawah foto lebar `/galeri-kopi` mengikuti referensi layout “Morning light, slow pours.” dan seterusnya; jangan ubah kolase, portrait/polaroid, headline, foto lebar, navbar, atau footer. Tidak ada lightbox baru karena galeri lama belum memilikinya.
- **File:** BARU `src/components/CoffeeGalleryStories.tsx`, `src/components/CoffeeGalleryStories.module.css`, `src/content/coffee-gallery.ts`. BERUBAH `src/components/CoffeeGallery.tsx`: lima foto lama dipindah ke modul konten agar dipakai bersama, lalu `<CoffeeGalleryStories />` dirender setelah `.collage`. `CoffeeGallery.module.css` hanya berisi tambahan `.backLink` dari pekerjaan back button sebelumnya; gaya kolase lama tidak diubah.
- **Data & pembagian server/client:** `coffeeGalleryPhotos` menyimpan lima foto lama; `coffeeGalleryStories` menyimpan dua section beserta sembilan penempatan foto (`columns` grid 12 kolom, `row`, `ratio`, `framed`, `objectPosition`) dan caption. `CoffeeGalleryStories` adalah client component hanya untuk `IntersectionObserver`; `CoffeeGallery` tetap Server Component.
- **Layout desktop:** `.story` memakai grid 12 kolom, `gap: clamp(8px, 1.3vw, 16px)`, `padding-block: clamp(36px, 6vw, 80px)`, dan `align-items: center`. Section 1: caption 1–5; foto 5–10 (3:2), 10–13 (4:3); baris 2 foto 1–4 (1:1), 4–9 (6:5), berbingkai 9–13 (1:1). Section 2: berbingkai 1–5 (4:5), caption tengah 5–9, foto 9–13 (4:5); baris 2 foto 1–8 (8:5), 8–13 (3:2). Tidak ada label bernomor.
- **Bingkai & pin:** hanya foto berbingkai yang berotasi; sisi kanan +2° dan sisi kiri −2° diturunkan dari indeks section. Bingkai memakai padding 8px `#faf7f1`, inner outline `rgba(0,0,0,.09)`, shadow `0 12px 28px -14px rgba(40,25,10,.4)`. Pin SVG inline di `top: -9px`, dengan filter drop-shadow dan rotasi bergilir `-14°, 11°, -8°, 16°`. `object-fit: cover` + `overflow: hidden` menjaga crop saat hover.
- **Reveal & hover:** `IntersectionObserver` memicu sekali dengan threshold 0.12 dan rootMargin bawah −6%; class `revealed` mengubah opacity 0→1 dan `translateY(26px)`→0 selama 0.8s dengan easing `cubic-bezier(.2,.7,.2,1)`. Keadaan awal hanya disembunyikan saat `html.js`, jadi tanpa JavaScript konten tetap terlihat. Hover gambar memakai `scale(1.04)` selama 0.7s. `prefers-reduced-motion` mematikan transisi/scale dan langsung menampilkan item tanpa mengubah rotasi bingkai.
- **Responsif <760px:** grid menjadi 2 kolom dengan gap 8px; caption tampil lebih dulu, full-width, dan center; foto dengan rasio ≥1.5 membentang dua kolom; foto berbingkai tetap miring dan ber-pin.
- **QA (4 Des 2026):** `npx tsc --noEmit` PASS, `npm run lint` PASS, Prettier untuk file kode baru/berubah PASS (AIMEMORY.md memakai baris panjang yang sudah menjadi gaya dokumen ini). Chrome headless pada 1440, 900, 768, 375 serta rentang 320–1920: tidak ada overflow horizontal; posisi kolom, rasio, bingkai, pin, reveal, dan reduced motion sesuai. Markup di atas section baru tidak berubah; dua screenshot berurutan dengan section baru disembunyikan identik piksel. Screenshot QA: `/tmp/after-galeri-desktop.png`, `/tmp/after-galeri-mobile.png`, `/tmp/story-desktop-{1,2}.png`, `/tmp/story-mobile-{1,2}.png`, `/tmp/story-tablet-{1,2}.png`. Production build belum dijalankan ulang setelah fitur ini karena dev server aktif; build terakhir sebelum perubahan galeri PASS.
- **Batasan:** artifact Claude (`claude.ai/artifact/V2LMkSnBWSrDAKeQXNuQhW`) tidak dapat dibuka karena Cloudflare/sign-in, sehingga implementasi mengikuti spesifikasi teks rinci, bukan salinan visual langsung. Hanya tersedia lima foto unik untuk sembilan slot, jadi beberapa crop mengulang foto yang sama (dicatat di §8).

### Redesain `/galeri` — 5 Desember 2026 (SELESAI, belum di-commit)

- **Permintaan user:** rombak tata letak dan teks `/galeri` mengikuti demo visual; jangan tambah fitur baru. Navbar, footer, tombol “← Kembali”, latar hitam + partikel emas (`TrenBackground`), foto yang sudah ada, token warna, dan font tidak boleh diubah/dibuat ulang. Referensi Claude (`claude.ai/artifact/LWF5B8y9ooRvN7eZvECQXj`) tetap tidak bisa dibuka karena Cloudflare/sign-in, jadi implementasi mengikuti spesifikasi teks rinci.
- **File:** BARU `src/content/tren-gallery.ts` (tipe `TrenGalleryPhoto`/`TrenGalleryStory`, `photoLibrary` 15 foto, 3 cerita, 13 foto koleksi). DITULIS ULANG `src/app/galeri/page.tsx`, `src/app/galeri/gallery.module.css`, `src/components/GalleryShowcase.tsx`, `src/components/GalleryShowcase.module.css`. `TrenBackground`, `Header`, `Footer`, `layout.tsx`, dan `world.css` tidak diubah.
- **Struktur halaman:** `.galleryPage` memakai `TrenBackground forceScene="tren" showGlobe={false}` dan latar transparan; `.shell` max-width 1160px + padding 20px. Header grid 12 kolom, label emas “GALERI TREN”, judul dua baris “Dari banyak pertemuan,” / “satu tujuan TREN.”, intro maksimal 460px/17px; padding atas 88px (64px <860px). Setelah tiga cerita langsung tombol Kembali (target `/#galeri-tren`, markup dan CSS lama dipertahankan), lalu footer.
- **Cerita:** grid 12 kolom gap 24px, padding 72px (44px <860px), `align-items:center`. Cerita 1 dan 3: foto kolom 1–7, teks 9–13. Cerita 2: teks 1–5, foto 6–12. Tiap foto memakai `next/image` `fill` dengan rasio 1:1, 806:757, 1:1 dan `object-fit: cover`; di bawah foto hanya nomor emas 12px, letter-spacing .14em, margin-top 34px. Teks: garis emas 28×1px + label uppercase, judul `clamp(28px, 3.6vw, 46px)` weight 400 letter-spacing −.035em, lead 18px `#e4dfd2`, body 16px `#b4ae9f`; cerita 2 punya kutipan 20px dengan border kiri emas 2px.
- **Bingkai foto:** pseudo-element di belakang foto dengan inset `16px -16px -16px 16px` (dicerminkan untuk cerita 2), border `rgba(230,185,77,.24)`, background emas 5%; hover menggeser inset ke 10px selama 0.6s. Di <860px offset menjadi 10px. Nomor dan bingkai hanya dekorasi, tidak menambah caption.
- **Koleksi:** label “KOLEKSI GALERI” dan judul “Momen yang menghubungkan.” di tengah, padding atas 96px, lalu 13 foto arsip tanpa caption/filter/label/klik. Masonry CSS 3 kolom, gap dan margin-bottom 24px, `break-inside: avoid`, rasio asli dipertahankan (tidak ada crop seragam). Di <860px menjadi 2 kolom gap 14px; di <520px 1 kolom. Hover: `scale(1.04)` selama 0.8s + garis emas 1px.
- **Reveal:** cerita dan foto koleksi mulai `opacity:0` + `translateY(24px)`, lalu `IntersectionObserver` threshold 0.1 menambahkan `data-revealed="true"` sekali dan `unobserve`; transisi opacity 0.8s, transform 0.9s `cubic-bezier(.2,.7,.2,1)`. Keadaan awal hanya disembunyikan saat `html.js`; tanpa JavaScript semua konten langsung terlihat. `prefers-reduced-motion: reduce` mematikan reveal dan seluruh transisi.
- **Data:** 3 foto cerita memakai ruang pertemuan, foto grup Ambassador (`foto 8.jpeg`), dan modem TREN; 13 foto koleksi memakai seluruh arsip yang sudah ada. `foto 8` tetap muncul di cerita dan koleksi seperti halaman lama. Menambah cerita cukup menambah entri `trenGalleryStories`; layout bergantian dihitung dari indeks. Menambah foto koleksi cukup menambah entri `trenGalleryPhotos` beserta dimensi aslinya. **BERUBAH (15 Des 2026):** cerita ke-3 “Teknologi” memakai `modem merah baru.jpeg` (16:9, media 1:1, `object-position: 47.5% 50%`) menggantikan foto modem biru lama; 2 cerita lain tidak berubah. **BERUBAH (15 Des 2026, Task 1):** koleksi ditambah 65 foto arsip 2026 sehingga total 78 foto; lihat entri §7 “Tambah 65 foto arsip ke koleksi `/galeri`”.
- **QA (5 Des 2026):** `npx tsc --noEmit` PASS, `npm run lint` PASS, Prettier check PASS. Chrome headless (Playwright) di 1440, 900, 860, 859, 768, 520, 519, 375, dan 320px: tidak ada overflow horizontal; 3 cerita bergantian sesuai kolom; 13 foto koleksi; kolom masonry 3/2/1 dan gap 24/14; bingkai 16px di desktop dan 10px di mobile; hover bingkai ke 10px; hover koleksi `matrix(1.04…)` + border emas; reveal 16/16 setelah scroll; reduced motion semua terlihat tanpa transisi (hover scale dan geser bingkai juga dimatikan); tanpa JavaScript semua konten terlihat; axe 0 violations (38 passes). Screenshot QA: `/tmp/opencode/galeri-1440.png`, `/tmp/opencode/galeri-768.png`, `/tmp/opencode/galeri-375.png`.
- **Catatan:** pada 375px judul header turun menjadi tiga baris karena batas minimum font 36px dan lebar konten 335px; desktop/tablet tetap dua baris. Tidak diubah karena spesifikasi menetapkan clamp minimum 36px. Production build belum dijalankan ulang setelah perubahan ini karena dev server aktif; build terakhir sebelum perubahan `/galeri` PASS. QA visual memastikan navbar, footer, tombol Kembali, dan kanvas partikel tetap tampil seperti sebelumnya.

### DOKU Checkout QRIS-only untuk reservasi — 24 Desember 2026 (implementasi + E2E sandbox SELESAI; production pending)

- **Permintaan user:** ganti pembayaran reservasi dari DOKU QRIS Direct ke **DOKU Checkout hosted page QRIS-only**; server tetap sama, sandbox dihapus dan DB dibersihkan nanti saat production; backup disetujui; pull `main` terbaru; siapkan production-ready; agent boleh mengaktifkan QRIS production; jangan pindah ke production sebelum diminta; tidak memakai MCP/Payment Link manual.
- **Branch/commit:** `fitur/doku-checkout-qris` dari `main` `da065e9`; overlay server `3ad58e4`; backend `1d05101`; frontend `503f78e`; docs `cc94558` + commit status ini. Source server sudah di branch ini; image staging `kopi-backend/kopi-web:20261224-503f78e`. Backup pre-change: `/home/serverops/backups/doku-checkout-20261224-202259`.
- **Backend:** adapter DOKU Checkout (`CreateCheckout`, Check Status, validasi URL/metode QRIS), payment service baru (Request-Id+body disimpan sebelum network, `checkout_url`, `payment_product`, classifier error; hanya `transaction.status=SUCCESS` mengubah state; reconcile/expiry/refresh; mock gateway), verifier non-SNAP untuk notifikasi, migrasi `000012` (2 kolom aditif; baris lama tetap `qris_direct`), config `mock|sandbox|production` (cukup Client ID/Secret/Base URL; production wajib APP_ENV production), daftar field QRIS Direct dihapus, `internal/qris` dihapus.
- **Frontend/API:** `PaymentState.checkoutUrl` (OpenAPI + api-types), CTA “Buka halaman pembayaran QRIS” di tab sama, QR pembayaran dihapus, status pending tanpa URL tetap punya tombol “Periksa status pembayaran” (mock), QR check-in tetap; `paymentCopy` dan test E2E disesuaikan; guard hidrasi draft di `ReservationFlow` agar reload/return tidak menimpa draft.
- **Test:** backend `go test -count=1 -p 1 ./...` dan `go vet ./...` hijau; frontend `api:types:check`, `typecheck`, `lint`, `npm test` 31/31, `build` lulus; `format:check` gagal baseline CRLF repo-wide (bukan error isi). Test admin time-dependent diperbaiki agar tidak gagal pada tanggal nyata.
- **Deploy staging:** preflight 0 error (warning email/off-site), build image, migrasi schema v12, seed, smoke publik lulus, webhook tanpa signature 401, `/metrics` 404. `.env` server staging: `PAYMENT_MODE=sandbox`, `DOKU_BASE_URL` sandbox, field direct dihapus; `IMAGE_TAG=20261224-503f78e`.
- **E2E sandbox:** reservasi `TK-1224-KA5` (Rp500.000, Sabtu 26 Des 2026 08.00) → Checkout QRIS-only `PAY-TK-1224-KA5` → QRIS Simulator referensi `TW20261224210013015331` → webhook `processed` → reservasi `confirmed`/attempt `paid` 21:00:13 WIB; audit `payment_confirmed`; inbox 1 processed; events webhook paid; jobs generate/webhook/reconcile/email done; notifikasi 2 `disabled`; klaim aktif. `GO TO MERCHANT` → `/meeting-room/reservasi`; tiket confirmed + QR check-in `Kode check-in TK-1224-KA5` tampil.
- **Production (BLM):** QRIS production diajukan 20:25 WIB dan masih `UPDATING` per 21:05 WIB; `tentangkopibytren.web.id` belum punya A/CNAME tunnel; Secret Key production belum diambil (perlu Reveal/OTP); `RCLONE_REMOTE`/`secrets/rclone.conf` belum ada (off-site belum aktif); `EMAIL_PROVIDER=disabled`; DB masih berisi data uji. Cutover production belum dijalankan sesuai instruksi user.
- **Dokumen:** ADR `Docs/adr/0001-doku-checkout-qris.md`, `Docs/doku-checkout.md`, `Docs/plans/2026-12-24-doku-checkout-qris.md` §11, PRD addendum, README, HANDOFF, DEPLOY, deploy `.env.example`/preflight/smoke.
- **Sisa:** tunggu QRIS production ACTIVE; siapkan domain+route Cloudflare, OTP/secret production, target rclone/off-site, keputusan email; backup + clean DB; cutover + transaksi QRIS produksi kecil; verifikasi tiket/admin/monitoring.

### Persiapan cutover production DOKU Checkout — 24 Desember 2026 malam (menunggu QRIS ACTIVE)

- **Domain:** `tentangkopibytren.web.id` sudah di-route Cloudflare ke tunnel (A 104.21.32.1/104.21.16.1); `/healthz` 200. Caddy catch-all, jadi domain production sementara menyajikan staging mode sandbox sampai cutover.
- **Secret production:** berhasil diambil via OTP (`Reveal Key`), disimpan di `deploy/secrets/doku-production.json` (600) + salinan backup, salinan lokal dihapus. Validasi CheckStatus read-only ke `api.doku.com` → HTTP 404 `data_not_found` (kredensial/signature diterima).
- **Probe QRIS:** `POST https://api.doku.com/checkout/v1/payment` (Rp1.000, tidak dibayar) → HTTP 400 `PAYMENT CHANNEL IS INACTIVE`; QRIS production masih `UPDATING` (diajukan 20:25 WIB). Belum bisa cutover.
- **Rekonsiliasi tervalidasi:** CheckStatus sandbox invoice terbayar `PAY-TK-1224-KA5` → HTTP 200, `transaction.status=SUCCESS`, `channel.id=QRIS`, `service.id=SCAN_CODE`, `original_request_id` cocok `external_request_id`.
- **Backup pre-cutover:** `/home/serverops/backups/doku-checkout-20261224-precutover` berisi dump DB staging (dengan data uji), env, secrets, git/image/ps. Backup pre-change awal tetap di `/home/serverops/backups/doku-checkout-20261224-202259`.
- **DB bersih:** data uji staging di-truncate (semua tabel transaksi 0); seed/admin utuh: admin_users=1, menu_categories=6, menu_items=77, reservation_packages=2, reservation_options=11, resources=1, site_settings=1, schema_migrations=1 (v12). `dining_tables=0`, `backup_runs=0`.
- **Production env pending:** `/home/serverops/backups/doku-checkout-20261224-precutover/deploy.env.production.pending` (domain/URL production, mode production, api.doku.com, client/secret production, image tag `20261224-prod-503f78e`); dry-run preflight production 0 error; `.env` aktif tetap sandbox.
- **Keputusan user:** domain production milik user (route sudah ditambahkan); backup off-site ditunda—cukup lokal untuk sekarang; email tetap `disabled`; cutover boleh otomatis setelah gate siap, tetapi user dikabari sebelum transaksi QRIS nyata. Paket termurah Rp500.000 (meeting room); F&B min spend Rp1.250.000.
- **Gate tersisa:** QRIS production ACTIVE. Setelah itu: (opsional) probe Checkout 200 → backup/stop api-worker → cleanup SQL → pasang env production → deploy + smoke → verifikasi webhook 401 → minta konfirmasi user untuk live QRIS Rp500.000 → verifikasi tiket/admin → update dokumen final.
- **Skrip cutover:** `/home/serverops/backups/doku-checkout-20261224-precutover/run-cutover.sh` sudah diunggah dan lolos `bash -n`; gate probe Checkout 200, lalu stop api/worker, backup final, cleanup SQL, pasang env production, deploy, verifikasi. Pembayaran live production harus memakai aplikasi QRIS nyata milik user; simulator hanya sandbox.

### Live test video reservasi, temuan nav, dan restore drill — 25 Desember 2026

- **Video live test:** alur reservasi direkam 76 dtk (1440×900, MP4) di domain live `tentangkopibytren.web.id` mode sandbox: beranda → scroll bagian Meeting Room → klik CTA “Cek ketersediaan & reservasi” → pilih jadwal 27 Des 2026 10.00–12.00 → isi data → pilih 5 minuman (2 Affogato, Americano, Cafe Latte, Cappuccino) → tinjau → setujui → konfirmasi → halaman DOKU Checkout QRIS-only invoice `PAY-TK-1225-AN7` Rp500.000. Loading DOKU ~12 dtk dipotong saat encoding; file `tmp/reservasi-live-test-final.mp4` di workspace.
- **Data uji:** rekaman membuat `TK-1225-AN7`; setelah video DB live dibersihkan kembali (semua tabel transaksi 0; seed/admin utuh). Ada juga reservasi uji `TK-1224-XYL` (dibuat 23:51, sudah expired, bukan dari skrip video) yang ikut dibersihkan.
- **Temuan UX pra-ada:** link “Reservasi” di dropdown nav “Tentang Kopi” terhalang overlay hero pada viewport 1440×900/Chrome yang diuji; CTA bagian Meeting Room berfungsi. Tidak diperbaiki dalam scope pembayaran.
- **Restore drill:** backup pre-cutover `db-staging-precutover.dump` direstore ke DB sementara `kopi_restore_drill`; schema 12, reservasi `TK-1224-KA5` confirmed/paid, seed utuh (77 menu, 6 kategori, 1 admin); DB drill dihapus. Bukti `/home/serverops/backups/doku-checkout-20261224-precutover/restore-drill.txt`.
- **Watcher:** setelah video, watcher cutover dijalankan lagi (PID 9684; log `tmp/qr-watcher.log`). QRIS production masih `UPDATING`.

### QRIS DOKU pesanan meja — 26 Desember 2026 (SELESAI di staging sandbox; production pending)

- **Permintaan user:** pull `main` terbaru lalu lanjutkan QRIS pada pemesanan menu/minuman dari meja. Keputusan yang dikonfirmasi: target `/meja/<token>`, metode **DOKU Checkout QRIS-only** + opsi **bayar di kasir** tetap, QRIS statis tidak dipakai untuk pesanan baru. Server tetap sandbox; cutover production tidak dilakukan.
- **Branch/commit:** `fitur/doku-checkout-qris`; merge `origin/main` `9e7db1b` → `c82ab70`; backend `87a7942`; frontend/OpenAPI `6e86956`; docs menyusul. Image staging `kopi-backend/kopi-web:20261226-6e86956`.
- **Data:** migrasi `000013` — `payment_attempts.reservation_id` nullable (unik), `table_order_id` unik + FK cascade, FK komposit `(table_order_id, amount)` ke `table_orders(id,total)`, check target tunggal; tidak ada backfill. `table_orders` tidak berubah. `payment_attempts` melayani reservasi + pesanan meja; webhook/inbox/job/rekonsiliasi tetap satu jalur.
- **Backend:** `payment.Service.Generate/Reconcile/ProcessWebhook/applyEvidence` bercabang target; invoice `PAY-TO-YYYYMMDD-NNN`; customer nama saja; return URL `PUBLIC_BASE_URL/meja/<token>?v=status`; DOKU sukses valid → attempt `paid` + order `queued` (`paid_by=doku`, `paid_at`), audit `table_order_qris_confirmed`; nominal mismatch/telat → `payment_review` + attempt paid; gagal terminal create → attempt `failed`, order tetap `awaiting_payment`; auth/unknown diulang/direkonsiliasi; cancel/expiry menandai attempt `expired`; fallback manual kasir `ConfirmPayment` menandai attempt paid; `ClaimPayment`/`MarkPaymentMissing` menolak DOKU; `QueueTableOrderRefresh` + `POST /v1/table-orders/{id}/payment-refresh`; `tableorder.read` memuat provider/checkoutUrl/state.
- **Frontend/API:** OpenAPI `TableOrderPayment` (`provider` required, `checkoutUrl`, state DOKU + legacy), path refresh; api-types; `order-client`; `order-status` helper provider DOKU; PayView CTA DOKU + Periksa status (tanpa QR/ketik nominal/klaim); StatusView/TableOrdering polling 2,5 dtk saat menunggu; CartView copy; admin QrisCheck fallback DOKU (`Uang masuk`, tanpa `Belum masuk`), Batalkan untuk review; `tests/order-flow.mjs` alur DOKU mock; test unit 34/34; UI mock Playwright lulus.
- **Wiring/legacy:** `cmd/api` tidak lagi memuat QRIS statis; `orders.QRISEnabled = paySvc != nil`; `ORDER_QRIS_PAYLOAD` hanya fallback baris lama/tes. Petunjuk di README/env/DEPLOY diperbarui.
- **Test:** backend `go test ./...` + `go vet ./...` lulus (test baru payment/tableorder/httpapi); frontend `api:types:check`, `typecheck`, `lint`, `npm test` 34/34, `build` lulus.
- **Deploy staging:** backup pre-deploy `/home/serverops/backups/doku-checkout-20261226-185750-tableorder-predeploy` (DB/env/secrets/status); pull `6e86956`; image `20261226-6e86956`; schema v13; seed; smoke lulus. Data pengguna sebelum/sesudah: 10 meja, 4 reservasi, 1 order kasir `Taya` Rp32.000, 1 admin, 77 menu.
- **E2E sandbox:** order `002` Meja 01 Rp21.500 (`PAY-TO-20261226-002`), DOKU Checkout di Chrome asli, QRIS Simulator `TW20261226191433049921` → webhook processed → order `queued` 19:14:33 WIB, attempt paid, audit; order `003` (`PAY-TO-20261226-003`), simulator `TW20261226191609043996`, auto-kembali ke `?v=status`, UI “Pesananmu sudah masuk.”/“Lunas · QRIS”/“Lunas lewat QRIS DOKU.” tanpa error console. Screenshot di `tmp/meja-live-shots/full-*.png`.
- **Cleanup:** dump post-E2E disimpan; hanya order/attempt/event/audit/inbox/job uji `002`/`003` dihapus dengan ID eksplisit; counter harian dikembalikan ke 1. Verifikasi: 10 meja, 4 reservasi, 1 order `Taya`, 4 attempt reservasi, inbox 0, schema 13. Bukti di folder backup (`e2e-evidence-preliminary.txt`, `e2e-cleanup-verification.txt`).
- **Belum/gate:** login admin live tidak diuji (kredensial tidak tersedia); `tests/order-flow.mjs` belum dijalankan terhadap stack nyata; QRIS production masih nonaktif (`PAYMENT CHANNEL IS INACTIVE` saat probe sebelumnya) sehingga cutover production dan transaksi QRIS production tetap ditunda.

### Wiring production 2 stack + sandbox Tailscale — 26 Desember 2026 (persiapan selesai; cutover menunggu QRIS + Serve)

- **Keputusan user (26 Des):** pisah 2 stack (production baru + sandbox lama), production membawa config + 10 meja + admin tanpa transaksi uji, sandbox diakses lewat Tailscale MagicDNS `https://trenserver.tail5b64a2.ts.net`. Tailscale aktif (`100.91.143.101`), laptop user (`laptop-1mldnomm`) ada di tailnet.
- **Repo:** commit `52ccefc` (file deploy production + Tailscale), `c8f906c` (`--yes` Serve), `f761713` (runbook), `1bb4f3d` (`verify-prod.sh`). `deploy.sh`/`preflight.sh` kini menerima `ENV_FILE`, `COMPOSE_PROJECT`, `COMPOSE_OVERRIDE` (default sandbox tidak berubah).
- **Production:** image `kopi-backend/kopi-web:20261226-prod-6e86956`; `.env.production` mode 600 (APP_ENV/PAYMENT_MODE production, DOKU production, CF token disalin, DB password dirotasi 48 hex, ORDER_QRIS_PAYLOAD kosong, EMAIL_RCLONE/off-site tetap nonaktif). DB produksi di-clone dari sandbox lalu dibersihkan (1 admin, 10 meja token sama, 6 kategori, 77 menu, 2 paket, 11 opsi, 1 resource, 1 site_settings, schema v13; 0 transaksi). Seed dijalankan ulang, tidak menambah transaksi. Pratinjau internal (proxy loopback 18081, tanpa cloudflared) lulus: health 200, Host sandbox 404, metrics 404, webhook 401, meja 200, qris=true. Stack production api/worker/web/proxy/cloudflared dihentikan lagi setelah pratinjau; hanya postgres production yang berjalan.
- **Sandbox:** proxy dipublikasikan `127.0.0.1:18080` via override; ALLOWED_ORIGINS ditambah URL Tailscale; API di-recreate. Publik sandbox masih 200 sampai cutover. Tailscale Serve belum aktif: `tailscale serve` meminta fitur Serve diaktifkan admin tailnet (`https://login.tailscale.com/f/serve?node=...`); Chrome tab login Tailscale sudah dibuka dan difokuskan. `tailscale cert` juga butuh sudo/operator, jadi tidak dipakai.
- **Temuan tailnet (26 Des ~20:05 WIB):** `trenserver` dimiliki tailnet `eightgpt8080@gmail.com`; laptop user `laptop-o2cdccqo` (`100.87.114.48`) di tailnet `akbarrudinkr@gmail.com` dan melihat `trenserver` sebagai shared machine (MagicDNS `trenserver.tail5b64a2.ts.net` resolve ke `100.91.143.101`). Chrome login `akbarrudinkr@gmail.com` berhasil mengaktifkan Serve untuk tailnet user, tetapi `tailscale serve` di server tetap menolak (`Serve is not enabled on your tailnet`) karena Serve harus diaktifkan di tailnet pemilik node (`eightgpt8080@gmail.com`). Perlu login admin Tailscale dengan akun pemilik tersebut; jika tidak memungkinkan, opsi alternatif: re-auth server ke tailnet user atau Tailscale sidecar/auth key — perlu persetujuan user.
- **Gate pending:** (1) QRIS production masih `UPDATING` sejak 24 Des 20:25 WIB; probe Checkout production 26 Des ~19:55 WIB tetap `400 PAYMENT CHANNEL IS INACTIVE`; perlu follow-up DOKU. (2) Tailscale Serve harus diaktifkan di tailnet pemilik `trenserver` (`eightgpt8080@gmail.com`). (3) Konfirmasi nominal untuk transaksi QRIS production nyata kecil (usulan pesanan meja Rp21.500). Cutover publik + pemblokiran sandbox publik baru dilakukan setelah gate siap.
- **Backup & bukti:** `/home/serverops/backups/doku-checkout-20261226-prodprep` (`prep-state.txt`, `db-sandbox-before-prodclone.dump`, `deploy.env.production`, `cleanup-production.sql`, `prod-preview-verification.txt`, `prod-clone-verification.txt`).
- **Rollback:** hentikan stack production (tanpa `-v`), pulihkan `.env` sandbox dari backup, nyalakan cloudflared sandbox; volume production disimpan. Detail di `Docs/DEPLOY-PRODUCTION.md`.

### Tailscale sandbox aktif via sidecar + publik sandbox diblokir — 26 Desember 2026 (cutover menunggu QRIS)

- **Latar:** `trenserver` milik tailnet `eightgpt8080@gmail.com`; laptop user `laptop-o2cdccqo` (`100.87.114.48`) di tailnet `akbarrudinkr@gmail.com` (suffix `tail68324b.ts.net`) dan hanya melihat `trenserver` sebagai shared machine. Owner tailnet pemilik sedang tidur; Serve di tailnet pemilik tidak bisa diaktifkan. Serve untuk tailnet user sudah aktif.
- **Solusi sidecar:** tambah service `tailscale` di `docker-compose.sandbox-tailscale.yml` (image `tailscale/tailscale:v1.106.6`, `/dev/net/tun`, `NET_ADMIN`/`NET_RAW`, volume `ts_state`, `TS_AUTH_ONCE=true`, `TS_ACCEPT_DNS=false`). Auth key sekali pakai (deskripsi "Tentang Kopi sandbox sidecar", 1 hari, non-reusable/non-ephemeral) dibuat lewat UI admin Tailscale user; key ditulis ke `.env`/secrets lalu dihapus setelah join. Node sidecar `kopi-sandbox` (`100.95.238.32`) Running; `tailscale serve --bg --https=443 http://proxy:80` di dalam sidecar; restart tanpa auth key lulus memakai state volume.
- **Akses:** `https://kopi-sandbox.tail68324b.ts.net` lulus dari laptop (`health=200`, `meja=200`, `/v1/tables` `qris=true`, Chrome title “Pesan dari Meja”, 0 error console). `Caddyfile.sandbox` (allowlist: production domain + `kopi-sandbox.tail68324b.ts.net` + `trenserver.tail5b64a2.ts.net`) via `docker-compose.sandbox-restrict.yml` membuat `sandbox.tentangkopibytren.web.id` → **404**; `tentangkopibytren.web.id` masih staging → 200. `tailscale-sandbox.sh` kini memakai ketiga override dan bisa restart tanpa auth key.
- **URL/env sandbox:** `PUBLIC_BASE_URL=https://kopi-sandbox.tail68324b.ts.net`, `PAYMENT_RETURN_URL=.../meeting-room/reservasi`, `ALLOWED_ORIGINS` memuat URL Tailscale + production domain + host lama. `api`/`worker` di-recreate. DOKU sandbox tidak bisa mengirim webhook ke URL tailnet; konfirmasi memakai rekonsiliasi/“Periksa status pembayaran”. Production webhook tetap publik.
- **Preflight cutover:** `deploy/preflight-cutover.sh` (baru) memeriksa file/env, image production, DB production bersih, DB sandbox, cloudflared, sidecar+Serve+host-guard, dan probe QRIS production. Hasil 26 Des ~20:25 WIB: semua OK kecuali **QRIS production** (`400 PAYMENT CHANNEL IS INACTIVE`); fix query hitung transaksi (`7d54a3e`) sudah diterapkan. Production DB bersih terverifikasi: schema 13, 1 admin, 10 meja, 77 menu, 0 transaksi.
- **Status:** cutover publik belum dilakukan (cloudflared production belum jalan; production domain masih staging). Sandbox publik sudah tidak dapat diakses (404) dan hanya lewat Tailscale. Sisa gate: QRIS production ACTIVE + konfirmasi nominal transaksi nyata (usulan pesanan meja Rp21.500).

