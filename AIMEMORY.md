# AIMEMORY — Tentang Kopi by TREN

> **Memori kerja proyek.** Terakhir diperbarui: **2 Desember 2026** (pesan per meja dengan QRIS statis di-commit di branch `fitur/pesan-per-meja`, belum di-push; database dev user sudah dimigrasi; lihat §7). Sebelumnya 1 Desember 2026.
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
| `npm test` | **PASS** (3 test integritas data menu). **BERUBAH (17 Nov 2026, branch `desain/redesain-menu`):** PASS 10 test, termasuk 4 test baru untuk `src/content/menu-layout.ts` (pasangan Iced/Hot, semua 77 item tampil tepat sekali, kartu besar, nama tampil). |
| `npm run typecheck` | **MASIH BERMASALAH (environment lokal Windows, 1 Nov 2026)** — `html-to-image` ada di `package.json` tetapi belum terpasang di `node_modules`, sehingga `StepDone.tsx` gagal di-resolve. Sudah ada juga di `main`, bukan dari redesain. Jalankan `npm ci`. **SELESAI (17 Nov 2026):** `npx tsc --noEmit` PASS di checkout Windows ini. |
| `npm run build` | **PASS** — 12 route, termasuk `/api/reservasi`. Sempat gagal karena native module `lightningcss` belum terbaca, lalu berhasil setelah modul tersedia. **17 Nov 2026:** PASS 16 route; `/menu` diprerender statis (data menu diambil saat build, jadi backend harus hidup ketika build). |
| `npm run lint` | **PASS** — termasuk aturan `react-hooks/set-state-in-effect`; restore tiket tidak lagi memakai setState di effect. |
| `npm run test:e2e` | **PASS** (diulang 1 Nov 2026 di Windows setelah redesain beranda bawah) — 77 item menu, header, 6 viewport, mobile nav, reduced motion, no-JS, axe. Butuh `LD_LIBRARY_PATH` berisi `libnspr4`/`libnss3`/`libasound` di environment ini. **MASIH BERMASALAH (17 Nov 2026):** berhenti di asersi beranda “Navbar must sit on the right, before the CTA” karena PR #23 memindahkan menu navbar ke tengah (bukan dari redesain menu; lihat Known bugs). Dengan asersi itu dilewati (salinan sementara, sudah dihapus) sisa e2e **PASS**, termasuk axe `/menu` dan 6 lebar layar. **SELESAI (19 Nov 2026, branch `desain/redesain-menu`):** asersi navbar disesuaikan dengan desain PR #23; `npm run test:e2e` **PASS penuh** tanpa asersi yang dilewati. **BERUBAH (19 Nov 2026, setelah PR #24):** PR #24 mengembalikan menu desktop rata kanan pada keadaan awal, sehingga asersi navbar asli kembali benar; perubahan asersi tadi dibuang saat branch di-rebase ke `origin/main` `76faf78`. `npm run test:e2e` dengan asersi asli **PASS penuh** di atas `main` + redesain menu. |
| `node tests/menu-browser.mjs` | **PASS** — 77 item, pencarian, kategori, harga, axe, no-JS. **BERUBAH (17 Nov 2026):** ditulis ulang untuk menu baru; PASS di dev server dan di build produksi (`next start` port 3100). |
| `npm run format:check` | **SEBAGIAN** — file yang diubah sudah Prettier; 8 file lama masih belum diformat (lihat output). |
| Pesan per meja (1 Des 2026, branch `fitur/pesan-per-meja`) | **PASS** — `npm test` 28/28, `tsc`, `eslint .`, `npm run build` (18 halaman), `go vet`, `go test ./...` kecuali satu test lama (`TestSesiKedaluwarsaIdleDanAbsolut`, §11.17), `order-flow`/`reservation-flow`/`admin-flow`/`menu-browser`/`test:e2e` di build produksi port 3100. Rincian di §7. |
| Stack API lokal (9 Nov 2026) | **PASS** — PostgreSQL 18.6 di 127.0.0.1:55432 + API `:8080` + worker berjalan di WSL; `POST /v1/guest-session`, `GET /v1/menu|/v1/site|/v1/reservation-config` = 200, proxy `:3000/v1/menu` dan halaman `/menu` = 200. Rincian setup di §11.18. |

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
    GalleryShowcase.tsx         # galeri TREN
    CoffeeGallery.tsx           # galeri kedai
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
    menu.json                   # data menu runtime
    menu-presentation.ts        # deskripsi, foto atlas, tag, format harga
    reservation.ts              # konfigurasi paket meeting room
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
| `/galeri` | `src/app/galeri/page.tsx` | Showcase + grid arsip foto TREN |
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
- `CoffeeJourney`: animasi scroll panjang dari dunia TREN ke suasana kopi.
- `CoffeeFlavors`: tiga kartu produk (Cafe Latte, Americano, Caramel Latte) yang link ke item menu.
- Proses “Dari Biji ke Cangkir”.
- **BERUBAH (1 Nov 2026, branch `desain/redesain-meja-kopi`)** — redesain dari “Di Meja Kopi” ke bawah:
  - **Di Meja Kopi (`#menu`)**: header 2 kolom (judul kiri, intro + CTA “Lihat Menu Lengkap” + jumlah menu di kanan), 3 kartu foto dari `featured` (foto/deskripsi dari `menuPresentation()` lewat komponen `MenuPhoto`, tag kategori, kartu pertama diberi “Signature”), lalu indeks kategori ke `/menu#<category.id>` (tanpa `tambahan`). Di mobile, kartu menjadi carousel geser horizontal (scroll-snap).
  - **Space & Community (`#space`)**: header 2 kolom + CTA Instagram dan link `/galeri-kopi`, galeri bento 3 foto `tentang-kopi-gallery` dengan caption “meet. / work. / connect.”, dan baris ajakan ke `/meeting-room` (angka dari `meetingPackage`).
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

### 5.3 Galeri

- `/galeri`: showcase besar bergantian + grid arsip.
- `/galeri-kopi`: kolase asimetris foto kedai.
- Efek reveal memakai `IntersectionObserver`.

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
| `page.tsx` | Shell halaman, metadata, font Plus Jakarta Sans, `<noscript>` |
| `ReservationFlow.tsx` | State machine `schedule → details → review → done`, restore tiket via `useSyncExternalStore`, restart, kirim notifikasi setelah bayar |
| `booking.ts` | Tipe `Draft`/`Booking`, email, token, helper tanggal, harga, validasi, `calendarFile`, localStorage |
| `StepSchedule.tsx` | Info paket, fasilitas, ketentuan, kalender, pilihan jam |
| `StepDetails.tsx` | Form data pemesan + email, platter, minuman, menu tambahan, ringkasan |
| `StepReview.tsx` | Tinjauan, ketentuan, QRIS dummy, timer, simulasi bayar |
| `StepDone.tsx` | E-ticket, QR check-in, status email, kalender, share, unduh PNG, kirim WhatsApp, kontak admin |
| `parts.tsx` | `Steps`, `Calendar`, `Picker`, `GroupTabs`, `PriceLines` |
| `reservasi.module.css` | Styling halaman reservasi |

Konfigurasi paket saat ini di `src/content/reservation.ts`:

```ts
floor: 3
price: 500_000
hours: 2
platters: 3
drinks: 5
maxGuests: 25
paymentMinutes: 15
maxExtraPerItem: 20
```

#### Langkah 1 — Jadwal

- Kalender H-1 sampai H+60.
- Slot jam mengikuti jam buka per hari dikurangi durasi paket 2 jam.
- Menampilkan harga paket, fasilitas, cara kerja, dan ketentuan.
- Ketentuan saat ini:
  - reservasi H-1, maksimal 60 hari,
  - durasi 2 jam untuk maksimal 25 orang,
  - penambahan 1 jam dikenakan **Rp50.000**,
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
- Ruang: indoor/outdoor.
- Platter: maksimal 3 piring; tiap piring berisi 4 camilan.
- Makanan berat tidak lagi dipilih terpisah; `riceOptions` dan `riceMin` sudah dihapus.
- Minuman: **tepat 5** dari Ice Coffee, Hot Drinks, Non Coffee.
- Menu tambahan opsional dari 6 kategori, maksimal 20 per item.
- Total = harga paket + seluruh menu tambahan.
- Validasi dilakukan di `validateDetails` (`booking.ts`).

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

### 6.1 `src/content/menu.json`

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

### 6.2 `src/content/menu-presentation.ts`

- Berisi deskripsi editorial, atlas foto, tile, tag, dan `menuPrice`.
- **Aturan penting:** setiap item non-`tambahan` harus punya entry `details`. Jika tidak, `menuPresentation()` melempar error dan halaman `/menu` bisa gagal render.
- Saat menambah item menu baru, wajib tambahkan entry di `details` (lihat item baru yang sudah ditambahkan).
- Kategori `tambahan` boleh tanpa deskripsi/foto.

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
- **`BIG_CARDS`** = kartu besar mosaik sesuai urutan tampil (Americano, Caramel Latte, Cafe Latte dengan foto cangkir `public/images/menu/cup-*.webp`; Chocolate, Green Matcha Latte berbingkai). Kartu besar disisipkan tiap 4 ubin kecil, bergantian kiri/kanan.
- `displayName()` membuang awalan `Ice `/`Hot ` (“Ice Chocolate” → “Chocolate”); “Iced Tea” tetap karena itu nama minumannya. Menu signature (`featuredIds[0]`) memimpin ubin kecil dan diberi lencana.
- Kategori baru dari katalog yang belum dikenal tetap tampil (daftar bila punya foto, daftar harga bila tidak).
- `tests/content.test.mjs` memeriksa: setiap pasangan ada di katalog dan namanya cocok, 77 item tampil tepat sekali, jumlah kartu per section, posisi kartu besar.

---

## 7. Keputusan/perubahan terbaru yang perlu diketahui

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
  - Migrasi `000010` ditulis ulang: tabel `order_payments`/`order_payment_events` hilang; `table_orders` mendapat `payment_claimed_at` dan `payment_missing_at`; status `payment_failed` dihapus; constraint `payment_review` hanya untuk QRIS yang sudah diklaim; unique index “satu QRIS belum lunas per sesi” kini mencakup `awaiting_payment` **dan** `payment_review`. `000010.down.sql` juga membersihkan tabel dan job DOKU versi lama.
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

- Migrasi `000010_table_orders`: `dining_tables`, `table_order_counters`, `table_orders`, `table_order_items`, `order_payments` (FK gabungan memaksa nominal = total), `order_payment_events`. Migrasi turun juga menghapus job `order_payment_*`.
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

1. `docker compose -f deploy/docker-compose.dev.yml up -d` (**menaikkan database dev ke migrasi 10**; lihat §8 sebelum pindah branch), lalu `npm run dev`.
2. Login `/admin/login` (`staf@toko.id`), buka `/admin/meja`, tambah meja, klik “Buka” pada salah satu meja. Alamat pelanggan **bukan** `/meja/<nomor>`: `/meja/07` atau kode karangan selalu menampilkan “QR meja ini tidak berlaku”. Buka lewat tombol “Buka” atau scan QR.
3. Pesan dari tab itu dan pantau di `/admin/pesanan`. QRIS mock lunas sendiri dalam ±30–60 detik; “Periksa status” setelah 3 detik mempercepatnya. **BERUBAH (2 Des 2026):** QRIS sekarang statis (contoh dev “TENTANG KOPI DEV”, tidak bisa dibayar sungguhan): tekan “Saya sudah bayar”, lalu “Uang masuk” atau “Belum masuk” di jalur Cek QRIS `/admin/pesanan`.
4. Uji dengan HP di Wi-Fi yang sama: pakai build produksi (`npm run build`, lalu `npx next start -H 0.0.0.0 -p 3100`), buka `/admin/meja` lewat alamat LAN supaya QR berisi alamat itu, dan tambahkan origin LAN ke `ALLOWED_ORIGINS`. `next dev` menolak origin selain localhost kecuali `allowedDevOrigins` diisi.

**BERUBAH (2 Desember 2026) — stack dev user:** user menyalakan compose dev pukul 11.23 (database naik ke migrasi 10, container `api`/`worker` dibuat ulang dengan `ALLOWED_ORIGINS` baru, akun `staf@toko.id` ada). Sekitar 11.25 tabel pesanan hilang lagi (log: `/v1/admin/tables` 200 pukul 11.24.58, worker `relation "table_orders" does not exist` pukul 11.25.49, `schema_migrations` = 9). Penyebab paling mungkin: perintah `migrate down` di pesan penutup agent ditulis sebagai blok PowerShell bertombol Run tepat di bawah langkah menjalankan, sehingga ikut dijalankan. **SELESAI 11.29:** `docker compose -f deploy/docker-compose.dev.yml run --rm setup` → migrasi 10, 2 reservasi dan akun staf utuh, API menjawab `table_not_found`, worker tanpa error. Pelajaran: perintah rollback/opsional jangan diberi blok siap-jalan di samping langkah utama.

**Langkah berikutnya:** user mencoba dan memutuskan daftar tambahan per menu; ~~commit~~ (SELESAI 2 Des 2026), push + PR bila disetujui; ~~uji QRIS DOKU sandbox saat kredensial ada~~ (**BERUBAH 2 Des 2026:** diganti mengubah alur ke QRIS statis setelah mockup revisi diputuskan); cetak QR dari domain asli (bukan localhost/staging); bereskan temuan deploy 28 November di §8 sebelum naik ke VPS.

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

---

## 8. Known bugs / unfinished work / QA gaps

> Bagian ini sengaja jujur. Beberapa hal mungkin belum terlihat saat QA manual. Agent berikutnya sebaiknya memverifikasi dan menindaklanjuti.

### Tinggi

1. **Belum ada backend penyimpanan / slot tidak diblokir**
   - Booking hanya di `localStorage`; menghapus storage menghilangkan riwayat.
   - Slot yang sudah dibayar tidak diblokir, jadi dua orang bisa memesan waktu yang sama.
   - Email/WhatsApp sekarang dikirim lewat `/api/reservasi`, tetapi jika env belum diisi hasilnya `skipped`.
   - Saran: integrasi database/backend dan cek ketersediaan slot jika ingin produksi.

2. **Biaya penambahan jam belum diimplementasikan**
   - Baru berupa teks ketentuan.
   - Tidak ada pilihan durasi tambahan, tidak ada penambahan total, tidak ada perubahan `DTEND` kalender.
   - Saran: tambahkan field `extraHours` di draft/booking, hitung `hours + extraHours`, dan masukkan ke total serta `calendarFile`.

3. **API notifikasi publik belum punya auth/rate limit**
   - `POST /api/reservasi` memvalidasi payload, tetapi siapa pun bisa memanggilnya berulang kali.
   - Jika `RESEND_API_KEY`/`FONNTE_TOKEN` terisi, endpoint bisa dipakai untuk spam email/WhatsApp.
   - Saran: tambahkan rate limit, secret header, atau panggil hanya dari server action dengan verifikasi.

### Sedang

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
  - File: `backend/migrations/000010_table_orders.*.sql`, service `setup` di `deploy/docker-compose.dev.yml`.
  - Gejala: setelah stack dev dinyalakan di `fitur/pesan-per-meja`, pindah ke `main` membuat `setup` gagal (`no migration found for version 10`) sehingga `api` dan `worker` tidak menyala. Sudah dibuktikan pada database uji.
  - Dampak: hanya dev lokal, selama branch ini belum masuk `main`.
  - Saran: sebelum pindah branch jalankan `docker compose -f deploy/docker-compose.dev.yml run --rm setup go run ./cmd/migrate down` (turun satu versi; **data meja dan pesanan uji terhapus**, reservasi dan menu tidak tersentuh).
  - **BERUBAH (2 Des 2026):** `000010.down.sql` kini juga membersihkan tabel `order_payments` dan job DOKU dari versi lama migrasi ini.

- **SELESAI (2 Des 2026 18.30 WIB) — Database dev user masih memakai skema `000010` lama** (ditemukan 2 Desember 2026)
  - File: `backend/migrations/000010_table_orders.*.sql` (ditulis ulang), `deploy/docker-compose.dev.yml` (kini berisi `ORDER_QRIS_PAYLOAD` contoh).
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

- **BARU (di luar repo, tidak dilacak Git):** `C:\Users\Fian\Desktop\FOR RUN DEV\` berisi `dev-stack.ps1` (+ `start-dev.bat`, `stop-dev.bat`, `status-dev.bat` untuk dobel-klik). Script menyalakan PostgreSQL 14 di `%LOCALAPPDATA%\TentangKopiData\postgres` (port 55432, jalur bin `TentangKopiTools\pgsql\pgsql\bin`), memuat env dari `backend/.env` (aman CRLF), lalu menjalankan `backend\bin\api.exe` dan `backend\bin\worker.exe` sebagai proses background dengan log di `%LOCALAPPDATA%\TentangKopiData\logs`. `stop` hanya mematikan proses yang `Path` mengandung `Tentang-Kopi-by-Tren` supaya tidak salah sasaran.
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
- **Task 2 — redesign `#proses` “Dari Biji ke Cangkir”:** diport penuh dari demo `ADEMO/Dari Biji ke Cangkir.html` ke komponen client `src/components/CoffeeRitual.tsx` + `coffee-ritual.module.css` + `ritual-scene.ts` (SVG adegan dipertahankan apa adanya). Tata letak sticky 2 kolom, kamera/scene disesuaikan dengan scroll, 4 langkah interaktif (klik menggulir ke titik langkah), rail + titik + bar progres, footer scene. Latar diset `#3A2A20` (lebih terang dari demo `#2F2018`), teks inaktif diset opacity warna sekitar 0.64/0.56 agar tetap terbaca, tinggi section `480svh` desktop / `420svh` mobile (disesuaikan dari demo 560vh), font sans Outfit + serif Georgia. `data-nav-surface="dark"`. Fallback reduced motion: scene menempel ke langkah terdekat tanpa idle animation.
- **Struktur:** `src/app/page.tsx` memakai `<CoffeeRitual />` menggantikan section `.process` lama; `.process`/`.steps` dihapus dari `landing.module.css`. `CoffeeFlavors` sekarang dibungkus `ScrollReveal`.
- **Verifikasi:** `npm run typecheck` PASS, `npm run build` compile berhasil (TypeScript step lambat di WSL). QA visual manual di Windows Chrome headless via CDP: desktop 1440×1000 dan mobile 390×844, keempat langkah, tanpa error konsol. Catatan: lingkungan build WSL memerlukan binary `lightningcss` Linux/Windows sesuai OS; perubahan binary di `node_modules` tidak termasuk commit.

### Penyesuaian referensi demo — 22 November 2026 (lanjutan)

- **Referensi task 2 dikoreksi ke `ADEMO/index.html`** (bukan standalone `Dari Biji ke Cangkir.html`). Perbedaan utama: scene 01 “Biji” pada index demo **tidak** memakai daun/ceri/tanaman (hanya pot + bayangan); posisi pot bergeser (cx 196). `ritual-scene.ts` dan `CoffeeRitual.tsx` disesuaikan: bangunan daun/ceri dan animasi sway dihapus; ghost number dihapus agar sama dengan index.
- **Gaya ritual disesuaikan ke demo index**: langkah inaktif `opacity: 0.68` dengan teks gold, langkah aktif opacity 1; judul serif memakai warna ink (cream), bukan gold-soft.
- **Catatan analisis**: demo `index.html` juga menerapkan `.reveal` pada section hero, rasa, menu, space, storefront, dan lokasi. Saat ini proyek baru menerapkan reveal pada `#rasa` (+ ritual pinned pada `#proses`); section di bawahnya belum memakai reveal. Jika ingin sama persis dengan demo, langkah berikutnya adalah menambahkan reveal pada `#menu`, `#space`, storefront, dan `Visit`.
- **SELESAI (25 November 2026): crash `Elemen ritual tidak ditemukan: leaves`.** Sisa kode daun/ceri yang seharusnya sudah dihapus masih tertinggal di `CoffeeRitual.tsx` (membangun grup `#leaves` dan `#cherries`), sementara `ritual-scene.ts` sudah tidak punya kedua id itu. Blok `leafData`/`leaves` dan pembuatan ceri (beserta variabel yang tidak terpakai) dihapus dari `src/components/CoffeeRitual.tsx`. Efek tidak lagi melempar error sebelum animasi terpasang. ESLint file terkait PASS; `tsc --noEmit` dijalankan ulang (lihat status verifikasi).

### Sinkronisasi penuh ke `ADEMO/index.html` — 25 November 2026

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
