# Runbook Deployment Sandbox — Tentang Kopi by TREN

Status per 3 November 2026: **artefak siap dan terverifikasi lokal; eksekusi
di VPS belum dilakukan** karena host, DNS, dan tujuan backup off-server belum
tersedia. Fase 13 (DOKU asli) juga menunggu kredensial.

## Topologi

Caddy (HTTPS) → `/v1/*` ke Go API, sisanya ke Next.js. Worker dan PostgreSQL
hanya di jaringan internal. Migrasi dijalankan sekali sebagai service
`migrate`. Backup berjalan tiap jam dan dikirim terenkripsi ke rclone remote.

```
proxy (80/443)
 ├── /v1/*, /healthz → api:8080
 ├── /metrics        → 404 (internal saja)
 └── /*              → web:3000
api, worker, migrate, backup → postgres:5432 (network internal)
```

## Prasyarat

- VPS 4 vCPU / 8 GB, Ubuntu 22.04+, Docker Engine + Compose plugin.
- DNS A/AAAA untuk `DOMAIN` sudah mengarah ke VPS; port 80/443 terbuka.
- `deploy/secrets/backup_passphrase` (minimal 32 karakter acak).
- `deploy/secrets/rclone.conf` untuk remote off-server (S3/B2/rclone).
- Kredensial DOKU sandbox (Fase 13) dan Resend.
- Jam server sinkron (chrony/systemd-timesyncd).

## Deployment pertama

```bash
git clone <repo> && cd <repo>
cp deploy/.env.example deploy/.env
# isi DOMAIN, POSTGRES_PASSWORD, DATABASE_URL, DOKU_*, EMAIL_*, RCLONE_REMOTE
printf '%s' "$(openssl rand -base64 48)" > deploy/secrets/backup_passphrase
cp /path/rclone.conf deploy/secrets/rclone.conf
chmod 600 deploy/secrets/*

cd deploy
docker compose build          # build di luar jam sibuk; image tidak kompilasi saat start
docker compose up -d postgres
docker compose run --rm migrate
docker compose up -d api worker web proxy
```

Buat akun staf (tidak ada pendaftaran publik):

```bash
docker compose run --rm -e ADMIN_PASSWORD='...' api \
  /usr/local/bin/admin create --email staf@domain.id
```

Caddy menerbitkan sertifikat otomatis setelah DNS aktif. Jangan mendaftarkan
callback DOKU sebelum HTTPS hidup.

## Verifikasi

```bash
BASE_URL=https://sandbox.example.id sh deploy/smoke.sh
docker compose exec api wget -qO- http://127.0.0.1:8080/metrics | head
docker compose logs -f --tail=50 api worker proxy
```

Smoke memeriksa health, menu, site, sesi tamu, ketersediaan, halaman login
staf, penolakan webhook tanpa tanda tangan, 401 admin, dan 404 `/metrics`
publik. Pada mode `mock`, endpoint webhook tidak terdaftar (404) atau
mengembalikan 503 dan smoke memberi peringatan; deployment `sandbox`/`production`
dengan DOKU Checkout **wajib** menghasilkan 401. Untuk production, pastikan juga
satu transaksi QRIS nyata kecil sudah diverifikasi di luar smoke.

## Backup dan restore

Backup otomatis tiap jam oleh service `backup`:

- `pg_dump --format=custom` → AES-256-CBC (PBKDF2) → `hourly/kopi-<stamp>.dump.enc` + SHA-256.
- Promosi harian sekali per hari; retensi 7 hari hourly dan 30 hari daily.
- Salinan dikirim ke `RCLONE_REMOTE`; backup lokal saja dianggap gagal.

Restore drill (wajib sebelum acceptance):

```bash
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
2. `docker compose up -d api worker web` (image lama, tanpa build).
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

- Satu VPS, tanpa HA; PostgreSQL dan aplikasi sekolasi.
- Image memakai tag versi; pin digest immutable wajib dilakukan sebelum
  produksi.
- Hanya DOKU sandbox; endpoint produksi ditolak konfigurasi.
- Fase 13 belum dijalankan: belum ada transaksi QRIS DOKU asli.
- Backup off-server belum diuji ke remote nyata; drill lokal memakai
  `OFFSITE_DIR`.
