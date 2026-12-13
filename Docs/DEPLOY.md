# Runbook Deployment Sandbox — Tentang Kopi by TREN

Status per 13 Desember 2026: **artefak deployment Cloudflare Tunnel siap dan
terverifikasi lokal; eksekusi tunnel/DNS nyata serta deployment VPS publik belum
dilakukan**. Fase 13 (DOKU asli) menunggu kredensial sandbox.

Panduan langkah demi langkah untuk domain + Cloudflare Tunnel:
[DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md).

## Dua mode ingress

- **Cloudflare Tunnel (disarankan)** — service `cloudflared` di Compose membuka
  koneksi keluar; tidak ada port 80/443 di host. TLS dan sertifikat diurus
  Cloudflare.
- **Publik langsung** — `docker-compose.public.yml` + `Caddyfile.public`; Caddy
  mendengar 80/443 dan menerbitkan sertifikat ACME.

## Topologi

Cloudflare (TLS) → `cloudflared` → Caddy → `/v1/*` ke Go API, sisanya ke
Next.js. Worker dan PostgreSQL hanya di jaringan internal. Migrasi dijalankan
sekali sebagai service `migrate`. Backup berjalan tiap jam (profil `backup`) dan
dikirim terenkripsi ke rclone remote.

```
proxy (tunnel: expose 80 saja; publik: 80/443)
 ├── /v1/*, /healthz → api:8080
 ├── /metrics        → 404 (internal saja)
 └── /*              → web:3000
api, worker, migrate, backup → postgres:5432 (network internal)
```

Pada mode tunnel, `cloudflared` dan Caddy berada di network Docker yang sama;
public hostname tunnel harus menunjuk `http://proxy:80`. Caddy tidak memakai
ACME dan tidak mengalihkan HTTP ke HTTPS (redirect terjadi di Cloudflare).

PostgreSQL 18 menyimpan cluster di `/var/lib/postgresql/18/docker`, sehingga
volume dipasang di `/var/lib/postgresql` (bukan `.../data` seperti seri 17).

## Prasyarat

- VPS 4 vCPU / 8 GB, Ubuntu 22.04+, Docker Engine 24+ dan Compose plugin v2.20+.
- Mode tunnel: domain aktif di Cloudflare dan tunnel sudah dibuat
  (lihat [DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md)); tidak perlu port
  terbuka.
- Mode publik: DNS A/AAAA untuk `DOMAIN` sudah mengarah ke VPS dan port 80/443
  terbuka.
- `deploy/secrets/backup_passphrase` (minimal 32 karakter acak) bila backup
  diaktifkan.
- `deploy/secrets/rclone.conf` untuk remote off-server (S3/B2/rclone).
- Kredensial DOKU sandbox (Fase 13) dan Resend.
- Jam server sinkron (chrony/systemd-timesyncd).

## Deployment pertama

```bash
git clone <repo> && cd <repo>
sh deploy/setup-env.sh          # isi DOMAIN + token tunnel lewat prompt
# atau manual: cp deploy/.env.example deploy/.env lalu isi sendiri
# lengkapi DOKU_*, EMAIL_*, RCLONE_REMOTE sesuai tahap
chmod 600 deploy/.env
printf '%s' "$(openssl rand -base64 48)" > deploy/secrets/backup_passphrase
cp /path/rclone.conf deploy/secrets/rclone.conf
chmod 600 deploy/secrets/*
```

Mode Cloudflare Tunnel (disarankan):

```bash
bash deploy/preflight.sh --mode tunnel
bash deploy/deploy.sh --mode tunnel
```

`deploy.sh` menjalankan: build image (backend Go dan web Next, plus backup bila
profilnya aktif) → PostgreSQL → `migrate up` → seluruh stack + cloudflared →
tunggu API sehat → smoke test publik (dengan retry sampai DNS/tunnel siap).

Mode publik langsung (tanpa tunnel):

```bash
cd deploy
docker compose -f docker-compose.yml -f docker-compose.public.yml up -d --build
```

Langkah manual yang setara:

```bash
cd deploy
docker compose --profile tunnel build   # build di luar jam sibuk
docker compose up -d postgres
docker compose run --rm --no-deps migrate
docker compose --profile tunnel up -d
```

Buat akun staf (tidak ada pendaftaran publik):

```bash
cd deploy
docker compose run --rm --no-deps -e ADMIN_PASSWORD='...' api \
  /usr/local/bin/admin create --email staf@domain.id
```

Caddy menerbitkan sertifikat otomatis hanya pada mode publik. Jangan
mendaftarkan callback DOKU sebelum HTTPS/domain hidup.

## Verifikasi

```bash
BASE_URL=https://sandbox.example.id sh deploy/smoke.sh
BASE_URL=https://sandbox.example.id sh deploy/check-cloudflare.sh
docker compose --profile tunnel exec api wget -qO- http://127.0.0.1:8080/metrics | head
docker compose logs -f --tail=50 api worker proxy cloudflared
```

Smoke memeriksa health, menu, site, sesi tamu, ketersediaan, halaman login
staf, penolakan webhook tanpa tanda tangan, 401 admin, dan 404 `/metrics`
publik. Pada mode mock, webhook mengembalikan 503 dan smoke memberi peringatan;
deployment sandbox dengan kredensial DOKU **wajib** menghasilkan 401.

`check-cloudflare.sh` menambah pemeriksaan DNS/TLS, header keamanan, cookie
`Secure`, dan cache HTML/`/v1/*` lewat Cloudflare.

## Backup dan restore

Backup berjalan sebagai profil Compose `backup`; `deploy.sh` mengaktifkannya
otomatis bila `RCLONE_REMOTE` terisi. Tanpa `RCLONE_REMOTE`, profil tidak
dijalankan dan preflight hanya memberi peringatan — konfigurasi itu **tidak
layak produksi**.

- `pg_dump --format=custom` → AES-256-CBC (PBKDF2) → `hourly/kopi-<stamp>.dump.enc` + SHA-256.
- Promosi harian sekali per hari; retensi 7 hari hourly dan 30 hari daily.
- Salinan dikirim ke `RCLONE_REMOTE`; backup lokal saja dianggap gagal.

```bash
cd deploy
docker compose --profile backup logs --tail=50 backup
docker compose --profile backup up -d backup
```

Restore drill (wajib sebelum acceptance):

```bash
cd deploy
docker compose exec postgres createdb -U kopi kopi_restore
docker compose run --rm -e PGHOST=postgres -e PGDATABASE=kopi_restore \
  -e BACKUP_PASSPHRASE_FILE=/run/secrets/backup_passphrase backup \
  /usr/local/bin/restore.sh /backup/hourly/<file>.enc kopi_restore
```

Bukti drill lokal 3 November 2026 (dataset 100.136 reservasi): backup 15 MB
selesai 1,7 detik; restore 3,5 detik; jumlah reservasi, payment attempt, dan
`schema_version=9` identik dengan sumber. Setiap backup sukses tercatat di
tabel `backup_runs`.

## Rollback

1. Set `IMAGE_TAG` ke tag rilis sebelumnya di `deploy/.env`.
2. `cd deploy && docker compose --profile tunnel up -d --no-build api worker web`
   (image lama, tanpa build).
3. Migrasi bersifat maju; bila rilis berisi migrasi yang tidak kompatibel,
   restore backup terakhir ke database baru lalu arahkan `DATABASE_URL`.

## Monitoring dan alert

Metrik Prometheus di `/metrics` (hanya jaringan internal):

- `kopi_db_pool_connections`, `kopi_db_pool_acquire_total`
- `kopi_jobs{state=queued|failed|stale}`
- `kopi_payment_reviews`, `kopi_email_failed`, `kopi_payments_past_deadline`
- `kopi_worker_heartbeat_age_seconds`, `kopi_backup_age_seconds`, `kopi_uptime_seconds`

Aturan alert siap pakai ada di `deploy/alerts.yml`: worker berhenti, job
stale/gagal menumpuk, payment review, email gagal, pembayaran lewat deadline,
dan backup lebih dari 2 jam (atau belum pernah ada). Scrape `/metrics` dari
jaringan internal (mis. target Prometheus `api:8080`), bukan lewat Caddy.

Backup sukses menulis baris `backup_runs`, sehingga API dapat menghitung
`kopi_backup_age_seconds`. Verifikasi berkala file di remote tetap dilakukan
karena isi remote tidak diketahui API.

## Batasan yang diketahui

- Satu host, tanpa HA; PostgreSQL dan aplikasi sekolasi.
- Image memakai tag versi; pin digest immutable wajib dilakukan sebelum
  produksi.
- Hanya DOKU sandbox; endpoint produksi ditolak konfigurasi.
- Fase 13 belum dijalankan: belum ada transaksi QRIS DOKU asli.
- Backup off-server belum diuji ke remote nyata; drill lokal memakai
  `OFFSITE_DIR`.
- Eksekusi Cloudflare Tunnel nyata (token, DNS, header/cookie lewat edge) belum
  dilakukan; verifikasi yang ada bersifat lokal (Compose render, Caddy adapt,
  build, dan runtime dengan API stub).
