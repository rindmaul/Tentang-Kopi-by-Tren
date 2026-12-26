# Deploy ke Domain dengan Cloudflare Tunnel

Runbook ini menghubungkan aplikasi Tentang Kopi ke domain milik sendiri lewat
**Cloudflare Tunnel**: tidak ada port 80/443 yang dibuka di host, tidak ada
sertifikat yang diurus di origin, dan origin (Caddy + Next + Go) hanya hidup di
jaringan Docker privat.

Status: konfigurasi di repo sudah diverifikasi lokal (Compose render, Caddyfile
valid, build Next, smoke runtime). Eksekusi tunnel/DNS nyata dan kredensial DOKU
tetap dilakukan operator.

> **Production 2 stack (26 Des 2026):** pemisahan stack production
> (`tentang-kopi-prod`) + sandbox Tailscale, clone DB config, host-guard Caddy,
> dan urutan cutover dijelaskan di
> [DEPLOY-PRODUCTION.md](DEPLOY-PRODUCTION.md). Dokumen ini tetap menjadi acuan
> dasar Cloudflare Tunnel/Caddy.

---

## 1. Arsitektur

```
Browser
  │ HTTPS (TLS Cloudflare, WAF, cache)
  ▼
Cloudflare edge ──(koneksi keluar)──► cloudflared (container)
                                        │ HTTP, jaringan Docker privat
                                        ▼
                                      Caddy :80
                                        ├── /v1/*, /healthz → api:8080 (Go)
                                        ├── /metrics        → 404
                                        └── /*              → web:3000 (Next.js)
                                                              └── api:8080 (SSR)
```

Konsekuensi penting:

- `cloudflared` membuka koneksi **keluar** ke Cloudflare. Server/laptop boleh di
  balik NAT tanpa IP publik.
- TLS publik diakhiri Cloudflare. Origin memakai HTTP; jangan mengaktifkan
  redirect HTTP→HTTPS di origin (Cloudflare yang mengalihkan).
- Satu hostname untuk web dan API. Ini menjaga cookie sesi tetap same-origin
  (tidak ada CORS); jangan memisahkan `api.domain` dari `domain`.
- `/metrics` tidak pernah publik; smoke memastikan 404.

Topologi publik langsung (tanpa tunnel) tetap tersedia untuk VPS ber-IP publik:
lihat bagian 12.

---

## 2. Berkas yang dipakai

| Berkas | Fungsi |
| --- | --- |
| `deploy/docker-compose.yml` | Stack: PostgreSQL 18, migrate, api, worker, web, Caddy, cloudflared (profil `tunnel`), backup (profil `backup`) |
| `deploy/Caddyfile` | Edge internal untuk tunnel: HTTP :80, header keamanan, routing, IP asli |
| `deploy/.env.example` | Template env deploy (disalin ke `deploy/.env`) |
| `deploy/setup-env.sh` | Membuat `.env` dari template: password DB acak, domain, token, mode 600 |
| `deploy/preflight.sh` | Memeriksa env, rahasia, Docker, dan DNS sebelum deploy |
| `deploy/deploy.sh` | Build → PostgreSQL → migrasi → stack → tunggu sehat → smoke |
| `deploy/smoke.sh` | Smoke test rute kritis dari domain publik |
| `deploy/check-cloudflare.sh` | Verifikasi DNS, TLS, header, cookie, cache, dan rute via Cloudflare |
| `deploy/Caddyfile.public` + `docker-compose.public.yml` | Alternatif tanpa tunnel (ACME 80/443) |
| `deploy/cloudflared/config.yml` + `docker-compose.tunnel-local.yml` | Alternatif tunnel yang dikelola CLI |

---

## 3. Prasyarat

1. **Domain aktif di Cloudflare.** Nameserver domain sudah diarahkan ke
   Cloudflare dan zona berstatus *Active*.
   ```bash
   dig +short NS domain-anda.id
   # harus berakhiran .ns.cloudflare.com
   ```
2. **Docker Engine 24+ dan plugin Compose v2.20+** di host yang menjalankan
   stack (VPS Ubuntu, atau WSL2 di laptop).
   ```bash
   docker --version
   docker compose version
   docker info >/dev/null && echo daemon-ok
   ```
   Di WSL, bila `docker info` gagal: `sudo usermod -aG docker "$USER"`, lalu
   keluar-masuk shell (atau `newgrp docker`).
3. **Akses dashboard Cloudflare Zero Trust** (gratis sampai 50 user).
4. **Resource:** minimal 2 vCPU / 4 GB RAM untuk build image Node; runtime
   stack sendiri ringan (PostgreSQL + Go + Next). Spesifikasi i5 Gen 6 /
   16 GB RAM / SSD 256 GB lebih dari cukup; sisakan >20 GB disk dan 2–4 GB
   swap bila server belum punya swap.
5. **Jam server sinkron** (`timedatectl`); cookie dan tanda tangan DOKU sensitif
   waktu.
6. **Rahasia backup** (disarankan sejak awal):
   ```bash
   openssl rand -base64 48 > deploy/secrets/backup_passphrase
   chmod 600 deploy/secrets/*
   ```
   Backup off-server wajib untuk produksi. Untuk demo tanpa bucket, biarkan
   `RCLONE_REMOTE` kosong; profil backup tidak dijalankan dan preflight memberi
   peringatan.

---

## 4. Langkah 1 — Buat tunnel di Cloudflare

1. Buka **Zero Trust → Networks → Tunnels** (pada dashboard lama:
   *Access → Tunnels*) → **Create a tunnel**.
2. Pilih **Cloudflared** → beri nama, mis. `kopi-sandbox` → **Save tunnel**.
3. Pada halaman instalasi, salin **token** (`eyJ...`, panjang). Token ini
   nanti menjadi `CF_TUNNEL_TOKEN`. Jangan tempel ke chat/commit.
4. Buka tab **Public Hostname** → **Add a public hostname**:
   - **Subdomain:** `kopi` (atau `app`, terserah).
   - **Domain:** pilih domain Anda.
   - **Path:** kosongkan.
   - **Service → Type:** `HTTP`.
   - **Service → URL:** `proxy:80` — **bukan** `localhost:80`, karena
     `cloudflared` berjalan sebagai container di jaringan Compose yang sama
     dengan service `proxy`.
5. **Save**. Cloudflare otomatis membuat CNAME
   `<TUNNEL-ID>.cfargotunnel.com` (proxied/orange) untuk hostname tersebut.

Catatan:

- Hostname final contoh: `kopi.domain-anda.id`. Nilai ini harus sama dengan
  `DOMAIN` dan `PUBLIC_BASE_URL` di `deploy/.env`.
- Jangan membuat hostname kedua (`www`) kecuali memang perlu. Bila perlu,
  arahkan juga ke `http://proxy:80` lalu buat Redirect Rule di Cloudflare
  (`www` → apex) supaya cookie dan origin konsisten.
- Tunnel hanya butuh koneksi keluar; jangan membuka port apa pun di firewall.

---

## 5. Langkah 2 — Isi `deploy/.env`

Cara cepat (disarankan):

```bash
sh deploy/setup-env.sh
# non-interaktif (token tunnel lebih aman diisi lewat prompt):
sh deploy/setup-env.sh --domain kopi.domain-anda.id \
  --email ops@domain-anda.id --image-tag 20261213-a1b2c3d
```

Skrip menulis `deploy/.env` dengan mode 600, membuat password PostgreSQL
acak (hex, aman untuk URL), mengisi URL publik, dan membuat
`secrets/backup_passphrase` bila belum ada. Token tunnel boleh dikosongkan
dulu.

Alternatif manual:

```bash
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
openssl rand -hex 24           # simpan hasilnya untuk POSTGRES_PASSWORD
```

Edit `deploy/.env`. Nilai minimum yang harus benar:

| Variabel | Contoh | Keterangan |
| --- | --- | --- |
| `DOMAIN` | `kopi.domain-anda.id` | Sama persis dengan hostname tunnel; tanpa `https://` |
| `ACME_EMAIL` | `ops@domain-anda.id` | Dipakai hanya pada mode publik; tetap diisi agar valid |
| `IMAGE_TAG` | `20261213-a1b2c3d` | Tag rilis; lihat bagian 11 |
| `CF_TUNNEL_TOKEN` | `eyJ...` | Token dari langkah 1; rahasia |
| `CF_TUNNEL_ID` | `0f1e...` | Opsional, untuk verifikasi DNS |
| `POSTGRES_PASSWORD` | hasil `openssl rand` | Minimal 24 karakter |
| `DATABASE_URL` | `postgres://kopi:<sandi>@postgres:5432/kopi?sslmode=disable` | Sandi harus sama; karakter khusus di-URL-encode |
| `APP_ENV` | `production` | Wajib: cookie `Secure` + validasi URL https |
| `PUBLIC_BASE_URL` | `https://kopi.domain-anda.id` | Tanpa path/trailing slash |
| `PAYMENT_RETURN_URL` | `https://kopi.domain-anda.id/meeting-room/reservasi` | Halaman kembali setelah bayar |
| `ALLOWED_ORIGINS` | `https://kopi.domain-anda.id` | Boleh dipisah koma |
| `PAYMENT_MODE` | `mock` | `mock` untuk demo; `sandbox`/`production` untuk DOKU Checkout |
| `EMAIL_PROVIDER` | `disabled` atau `resend` | `resend` butuh `RESEND_API_KEY`, `EMAIL_FROM`, `STAFF_EMAIL` |
| `RCLONE_REMOTE` | `s3:kopi-backup` | Kosong = backup off-server mati (hanya demo) |

`setup-env.sh` tidak mengubah `PAYMENT_MODE`, `EMAIL_PROVIDER`, kredensial
DOKU/Resend, atau `RCLONE_REMOTE`; lengkapi nilai itu secara manual sesuai
tahap (demo vs produksi).

Variabel pesan-per-meja (scan QR) tersedia di `deploy/.env.example`:
`TABLE_ORDERING_ENABLED`, `ORDER_PAYMENT_MINUTES`, dan
`ORDER_CASHIER_TTL_MINUTES`. Pesanan QRIS baru memakai DOKU Checkout
(`PAYMENT_MODE`, Client ID/Secret DOKU, dan `PUBLIC_BASE_URL` untuk return URL
`/meja/<token>?v=status`). `ORDER_QRIS_PAYLOAD` adalah fallback QRIS statis
legacy dan tidak dipakai untuk pesanan baru; biarkan kosong. Opsi bayar di
kasir tetap tersedia walau DOKU nonaktif.

Catatan keamanan:

- `deploy/.env` dan `deploy/secrets/*` sudah masuk `.gitignore`. Jangan
  menghapus aturan itu.
- Jangan memakai `APP_ENV=development` untuk domain publik: cookie tidak
  `Secure` dan validasi URL produksi mati.
- Password dengan karakter `@ : / # ?` harus di-URL-encode di `DATABASE_URL`,
  mis. `@` → `%40`.
- File yang diedit di Windows bisa menjadi CRLF. Preflight mendeteksinya;
  perbaiki dengan `sed -i 's/\r$//' deploy/.env`.

---

## 6. Langkah 3 — Preflight

```bash
bash deploy/preflight.sh --mode tunnel
```

Yang diperiksa: kesiapan host (arsitektur/RAM/disk/curl), placeholder, CRLF, `APP_ENV`, URL/HTTP origin, panjang password,
kredensial DOKU/email sesuai mode, token tunnel, rahasia backup, Docker daemon,
dan DNS.

Contoh kegagalan umum dan solusinya:

| Pesan | Solusi |
| --- | --- |
| `DOMAIN masih placeholder` | Isi domain asli, bukan `example.id` |
| `APP_ENV harus production` | Set `APP_ENV=production` |
| `CF_TUNNEL_TOKEN kosong` | Salin token dari dashboard tunnel |
| `tidak bisa mengakses daemon Docker` | `sudo usermod -aG docker "$USER"` lalu login ulang |
| `DNS ... mengembalikan A` | Normal bila CNAME diproksikan; route tunnel tetap dibuat di dashboard |
| `deploy/.env memakai CRLF` | `sed -i 's/\r$//' deploy/.env` |

Preflight tidak mengubah apa pun selain `chmod 600` pada `.env`.

---

## 7. Langkah 4 — Deploy

```bash
bash deploy/deploy.sh --mode tunnel
```

Urutan yang dijalankan:

1. preflight (berhenti bila ada error),
2. `docker compose --profile tunnel build` — image backend Go dan web Next
   (backup ikut dibangun bila profilnya aktif),
3. PostgreSQL dinyalakan dan ditunggu sehat,
4. `migrate up` dijalankan sekali (idempoten), lalu `seed` dijalankan sekali
   (idempoten) untuk mengisi katalog dan identitas bisnis awal,
5. seluruh stack dinyalakan termasuk `cloudflared`,
6. API ditunggu sehat,
7. smoke test publik dicoba berulang sampai DNS/tunnel siap.

Build pertama bisa 5–15 menit (Go + Next). Bila berhasil, `deploy.sh` mencetak
status container dan URL publik.

Perintah manual yang setara (bila ingin kontrol per langkah):

```bash
cd deploy
cp .env.example .env          # lalu isi
docker compose --profile tunnel build
docker compose up -d postgres
docker compose run --rm --no-deps migrate
docker compose run --rm --no-deps migrate /usr/local/bin/seed
docker compose --profile tunnel up -d
docker compose --profile tunnel ps
```

Untuk melihat koneksi tunnel:

```bash
docker compose logs -f --tail=100 cloudflared
# cari: "Registered tunnel connection" dan "Connection ... registered"
```

---

## 8. Langkah 5 — Verifikasi

```bash
BASE_URL="https://kopi.domain-anda.id" bash deploy/check-cloudflare.sh
BASE_URL="https://kopi.domain-anda.id" bash deploy/smoke.sh
```

`check-cloudflare.sh` memeriksa:

- DNS (`A`/`CNAME`), sertifikat edge, HTTP/2;
- header `Strict-Transport-Security`, `X-Content-Type-Options`,
  `X-Frame-Options`, `Referrer-Policy`;
- `cf-ray` dan `server: cloudflare` (memastikan lewat Cloudflare);
- `cf-cache-status` beranda tidak `HIT` (HTML tidak boleh di-cache);
- `/v1/menu` tidak di-cache;
- redirect HTTP → HTTPS;
- cookie sesi `HttpOnly; Secure; SameSite=Lax`;
- `/healthz` 200, `/metrics` 404, `/admin` tanpa sesi 401, halaman login 200,
  JSON menu/site valid.

`smoke.sh` memeriksa alur reservasi dasar (guest session, availability, webhook
menolak tanpa tanda tangan, admin 401).

Verifikasi manual cepat:

```bash
curl -sSI https://kopi.domain-anda.id/ | grep -iE 'HTTP/|cf-ray|strict-transport|server:'
curl -s  https://kopi.domain-anda.id/v1/menu | head -c 200
curl -s -o /dev/null -w '%{http_code}\n' https://kopi.domain-anda.id/metrics   # 404
```

Di browser: buka beranda, `/menu`, `/meeting-room/reservasi`, dan
`/admin/login`. Cookie sesi harus terlihat `Secure` di DevTools → Application.

---

## 9. Langkah 6 — Setelan Cloudflare yang wajib

Setelan ini mencegah masalah yang khas: HTML basi, cookie tidak tersimpan,
webhook DOKU diblokir bot, dan POST terkirim ganda.

### 9.1 SSL/TLS

| Lokasi | Setelan | Nilai |
| --- | --- | --- |
| SSL/TLS → Overview | Encryption mode | **Full (strict)** — jangan `Flexible` |
| SSL/TLS → Edge Certificates | Always Use HTTPS | **On** |
| | Minimum TLS Version | **TLS 1.2** |
| | TLS 1.3 | **On** |
| | HSTS | **Off** (origin sudah mengirim HSTS; hindari header ganda) |
| | 0-RTT Connection Resumption | **Off** (replay dapat menggandakan POST reservasi) |
| | Automatic HTTPS Rewrites | **On** |

Catatan: mode enkripsi tidak dipakai oleh jalur Tunnel (TLS berakhir di edge),
tetapi tetap diset ketat agar record lain tidak turun ke `Flexible`.

### 9.2 Speed dan Scrape Shield

| Lokasi | Setelan | Nilai |
| --- | --- | --- |
| Speed → Optimization | Brotli | **On** |
| | Rocket Loader | **Off** (merusak hidrasi Next.js) |
| | Auto Minify | **Off** bila masih ada |
| Scrape Shield | Email Address Obfuscation | **Off** (mengubah HTML) |
| | Hotlink Protection | **Off** (gambar disajikan dari origin sendiri) |

### 9.3 Cache Rules

Buat di **Caching → Cache Rules**:

1. **Bypass API, admin, healthz** — expr:
   ```
   (starts_with(http.request.uri.path, "/v1/")
    or starts_with(http.request.uri.path, "/admin")
    or http.request.uri.path eq "/healthz")
   ```
   Action: **Bypass cache**.
2. **Cache aset Next** (opsional, mempercepat) — expr:
   ```
   starts_with(http.request.uri.path, "/_next/static/")
   ```
   Action: **Eligible for cache**, Edge TTL **1 year**, Browser TTL **1 year**.
3. **Cache gambar** (opsional) — expr:
   `starts_with(http.request.uri.path, "/images/")`, Edge TTL 1 month.

Jangan membuat rule *Cache Everything* untuk `/*`: halaman publik dirender
dinamis dari PostgreSQL dan HTML basi akan menampilkan harga/menu lama.

### 9.4 WAF, bot, dan webhook DOKU

DOKU mengirim callback server-ke-server ke
`/v1/payments/doku/notification`. Cloudflare harus meloloskannya:

1. **Security → Bots:** matikan **Bot Fight Mode** (mode ini menantang request
   non-browser).
2. **Security → WAF → Custom rules**, buat *Skip*:
   - Expression: `http.request.uri.path eq "/v1/payments/doku/notification"`
   - Komponen yang di-skip: **Managed rules**, **Super Bot Fight Mode**,
     **Security Level**. Jangan skip rate limiting tanpa alasan.
   - Catatan: webhook tetap wajib gagal `401` tanpa tanda tangan; smoke
     memeriksanya. Bila adapter DOKU belum aktif (mode `mock`), endpoint webhook tidak terdaftar dan mengembalikan `404` (smoke memberi peringatan).
3. **Rate limiting (opsional):** rule pada `/v1/admin/login`, mis. 10
   request/menit per IP, action *Block* 60 detik.
4. **Security Level:** Medium; **Under Attack Mode: Off** selama operasi normal.

### 9.5 DNS

- Record untuk hostname tunnel: `CNAME <TUNNEL-ID>.cfargotunnel.com`,
  **Proxied** (orange). Jangan diganti A record ke IP lama.
- Hapus record A/AAAA lama yang menunjuk server lama agar tidak ada jalur
  bypass Cloudflare.

### 9.6 Cloudflare Access (opsional, disarankan untuk `/admin`)

Zero Trust → Access → Applications → **Add an application → Self-hosted**:

- Domain: `kopi.domain-anda.id`, path `admin`.
- Policy: allow email staf (one-time PIN) atau Google Workspace.

Ini menambah lapisan login sebelum login staf aplikasi. Jangan aktifkan sebelum
identitas staf siap, karena `/admin` akan tertutup bagi semua orang.

---

## 10. Langkah 7 — Akun staf

Tidak ada akun default. Buat satu:

```bash
cd deploy
docker compose run --rm --no-deps \
  -e ADMIN_PASSWORD='sandi-panjang-acak' \
  api /usr/local/bin/admin create --email staf@domain-anda.id
```

Perintah lain:

```bash
docker compose run --rm --no-deps api /usr/local/bin/admin list
docker compose run --rm --no-deps \
  -e ADMIN_PASSWORD='sandi-baru' \
  api /usr/local/bin/admin reset-password --email staf@domain-anda.id
```

`reset-password` mencabut semua sesi lama. Sandi disimpan sebagai hash Argon2id
dan tidak dapat dibaca ulang.

Alternatif: isi `ADMIN_EMAIL` dan `ADMIN_PASSWORD` di `deploy/.env` sebelum
`deploy.sh`; script membuat akun (atau mereset bila sudah ada). Hapus kembali
nilai password setelah selesai.

---

## 11. Update, rollback, dan operasi harian

### Update rilis

```bash
cd ~/magang
git pull
# set IMAGE_TAG di deploy/.env ke commit/tanggal rilis
bash deploy/deploy.sh --mode tunnel
```

`IMAGE_TAG` dibaca Compose dari `deploy/.env`; jangan hanya mengekspornya di
shell karena `deploy.sh` memuat `.env`.

### Rollback

Migrasi bersifat maju. Bila rilis lama kompatibel dengan skema saat ini:

```bash
cd deploy
# set IMAGE_TAG di .env ke tag rilis sebelumnya
docker compose --profile tunnel up -d --no-build api worker web
```

Bila migrasi tidak kompatibel, restore backup terakhir ke database baru lalu
arahkan `DATABASE_URL` (lihat `Docs/DEPLOY.md` bagian restore).

### Log dan kesehatan

```bash
cd deploy
docker compose --profile tunnel ps
docker compose logs -f --tail=100 cloudflared proxy api worker web
docker compose exec api wget -qO- http://127.0.0.1:8080/metrics | head
```

Rotasi log container dibatasi `max-size: 10m`, `max-file: 3` per service.

### Backup off-server

Isi `secrets/rclone.conf`, buat `secrets/backup_passphrase`, isi
`RCLONE_REMOTE`, lalu:

```bash
bash deploy/deploy.sh --mode tunnel
# profil backup otomatis aktif karena RCLONE_REMOTE terisi
docker compose --profile backup logs --tail=50 backup
```

Backup berjalan tiap jam, terenkripsi AES-256, dan wajib terkirim ke remote.
Restore drill ada di `Docs/DEPLOY.md`.

---

## 12. Alternatif: tanpa tunnel (VPS dengan IP publik)

Dipakai hanya bila host punya IP publik dan port 80/443 bisa dibuka.

```bash
cd deploy
# di .env: CF_TUNNEL_TOKEN kosong, DOMAIN dan PUBLIC_BASE_URL tetap domain
docker compose -f docker-compose.yml -f docker-compose.public.yml up -d --build
```

Caddy akan menerbitkan sertifikat ACME. Bila DNS diproksikan Cloudflare
(orange), HTTP-01 bisa gagal karena challenge ikut diproksikan dan "Always Use
HTTPS" mengalihkannya. Pilihan yang aman:

1. Set record DNS ke **DNS only** (grey) sampai sertifikat terbit, lalu
   proksikan kembali; atau
2. Gunakan **Cloudflare Origin Certificate** yang dipasang di Caddy
   (`tls /certs/origin.pem /certs/origin-key.pem`) dengan mode Full (strict).

Untuk domain yang sudah diproksikan, Tunnel tetap lebih sederhana.

---

## 13. Alternatif: tunnel dikelola CLI (locally-managed)

Mode token (bagian 4) disarankan karena token dapat dirotasi dari dashboard.
Bila ingin menyimpan konfigurasi ingress di repo:

```bash
cloudflared tunnel login
cloudflared tunnel create kopi-sandbox
cloudflared tunnel route dns kopi-sandbox kopi.domain-anda.id
# salin ~/.cloudflared/<TUNNEL-ID>.json ke deploy/cloudflared/credentials.json
# (path itu sudah di-ignore Git)
```

Sesuaikan `deploy/cloudflared/config.yml` (hostname dan `<TUNNEL-ID>`), lalu:

```bash
cd deploy
chmod 600 cloudflared/credentials.json
docker compose -f docker-compose.yml -f docker-compose.tunnel-local.yml \
  --profile tunnel up -d
```

---

## 14. Troubleshooting

| Gejala | Penyebab umum | Tindakan |
| --- | --- | --- |
| Halaman **Error 1033** | Tunnel tidak terhubung | `docker compose logs cloudflared`; token salah/kedaluwarsa; profil `tunnel` tidak dijalankan |
| **Error 502/504** dari Cloudflare | Origin mati atau service hostname salah | `docker compose ps`; pastikan public hostname → `http://proxy:80`; `docker compose exec proxy wget -qO- http://api:8080/healthz` |
| **Error 1016** | Record DNS tunnel hilang | Buat ulang public hostname di dashboard |
| Halaman tampil tapi CSS/gambar 404 | `proxy` tidak meneruskan asset atau build web tidak lengkap | cek `docker compose logs web`; build ulang image web |
| **"Menu sedang tidak tersedia"** | Web tidak bisa mencapai API, migrasi/seed belum jalan, atau DB mati | `docker compose logs api web`; cek `BACKEND_URL=http://api:8080`; `docker compose exec api wget -qO- http://127.0.0.1:8080/v1/menu` |
| Login staf berhasil tapi sesi hilang | Cookie `Secure` tidak terkirim (akses HTTP), atau `ALLOWED_ORIGINS` salah | akses via HTTPS; `APP_ENV=production`; samakan origin |
| **403 CSRF** saat aksi admin | `Origin` tidak cocok dengan host yang dilihat API | pastikan satu hostname kanonik; isi `ALLOWED_ORIGINS` |
| Webhook DOKU 403/1010 | WAF/Bot Fight Mode menantang request server | buat skip rule pada path webhook; matikan Bot Fight Mode |
| HTML menampilkan data lama | Rule *Cache Everything* pada `/*` | bypass cache untuk HTML/`/v1/*`; purge cache |
| **Error 524** | Origin > 100 detik | periksa query/DB; Caddy membatasi API 450 ms |
| `docker compose` gagal membaca `.env` | CRLF atau karakter kutip rusak | `sed -i 's/\r$//' deploy/.env`; cek preflight |
| Build web OOM | RAM < 2 GB saat build | tambah swap/RAM; build di mesin lain lalu push image |

Log yang paling berguna:

```bash
cd deploy
docker compose logs --tail=200 cloudflared
docker compose logs --tail=200 proxy
docker compose logs --tail=200 api worker
```

---

## 15. Checklist go-live

- [ ] Domain aktif di Cloudflare; nameserver benar.
- [ ] Tunnel `Healthy` di dashboard; public hostname → `http://proxy:80`.
- [ ] `deploy/.env` terisi, `chmod 600`, tidak masuk Git.
- [ ] `bash deploy/preflight.sh --mode tunnel` lulus (atau hanya peringatan
      backup yang disengaja).
- [ ] `APP_ENV=production`; `check-cloudflare.sh` melihat cookie `Secure`.
- [ ] `/metrics` 404, `/v1/admin/*` 401 tanpa sesi.
- [ ] HSTS dan header keamanan terlihat di response.
- [ ] Cache bypass untuk `/v1/*`, `/admin*`, `/healthz`; HTML tidak `HIT`.
- [ ] Bot Fight Mode off; skip rule webhook DOKU; rate limit login.
- [ ] Tidak ada port 80/443 yang dipublikasikan
      (`docker compose ps` → kolom PORTS kosong untuk `proxy`).
- [ ] Akun staf dibuat, sandi kuat, akun uji default dihapus.
- [ ] `RCLONE_REMOTE` terisi, backup sukses, restore drill pernah lulus.
- [ ] `IMAGE_TAG` menunjuk rilis tertentu (bukan `sandbox`).
- [ ] Pemantauan log/disk dan pengingat rotasi token tunnel.
- [ ] Bila pembayaran aktif: `PAYMENT_MODE=sandbox` atau `production`,
      Client ID + Secret Key DOKU sesuai environment, base URL cocok,
      callback URL `https://<DOMAIN>/v1/payments/doku/notification`, verifikasi
      401 tanpa tanda tangan, dan satu transaksi uji (sandbox: QRIS simulator;
      production: nominal kecil yang disetujui).
- [ ] Untuk production: layanan QRIS aktif di dashboard DOKU production,
      `PAYMENT_RETURN_URL`/`PUBLIC_BASE_URL` memakai domain production, dan data
      uji sudah dibersihkan.
