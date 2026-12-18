# Runbook Deploy ke Server Fisik — Lenovo ThinkCentre M700 Tiny

Panduan langkah demi langkah memasang website **Tentang Kopi by TREN** di
PC mini kantor (i5-6500T, RAM 16 GB, SSD 256 GB). Ditulis 14 Desember 2026
berdasarkan isi repo saat itu (`deploy/docker-compose.yml`, `Dockerfile`,
`backend/Dockerfile`). Kalau file-file itu berubah, cek ulang langkah yang
terkait.

> Spesifikasi ini **lebih dari cukup**: stack (PostgreSQL + API Go + worker +
> Next.js + Caddy + backup) hanya memakai kira-kira 0,2 GB RAM saat diam (diukur 18 Des 2026); build web yang paling berat. Yang
> perlu diperhatikan justru listrik, internet, dan backup — bukan tenaga.

---

> **Server yang sebenarnya (18 Desember 2026):** hostname `trenserver`, akun bersama
> `serverops`, diakses lewat Tailscale. Di mana pun panduan ini menulis `ops@192.168.1.23`
> atau `kopi-server`, pakai nilai itu. PostgreSQL berjalan di dalam Docker, jadi
> **jangan** memasang database langsung di Ubuntu.
>
> **Progres:** langkah 1–4 selesai (Ubuntu 26.04.1 LTS, disk 232 GB, Docker 29.10.2,
> Compose 5.8.1, sleep dimatikan). Lanjut dari **langkah 5**. Tes reboot lulus (18 Des,
> boot 17.15): server online lagi dalam ±1,5 menit, Docker dan Tailscale hidup sendiri.
> BIOS *After Power Loss* = **Power On** (dibaca dari Ubuntu lewat
> `/sys/class/firmware-attributes`). Tes cabut listrik sungguhan belum dilakukan.
> Deploy key `~/.ssh/github_deploy` sudah terdaftar di GitHub (*read-only*) dan lulus tes
> `ssh -T`; sisa langkah 5 (clone) menunggu perbaikan deploy ada di GitHub.
>
> **Kalau server tidak terjangkau setelah reboot**, cek kabel LAN dulu: `ip -br a`
> (`enp0s31f6` harus `UP`) dan `sudo dmesg | grep enp0s31f6`. Pada 18 Des link
> putus-nyambung tiap ±22 detik di 100 Mbps, dan stabil setelah naik ke 1000 Mbps.

## Gambaran besar

```
Pelanggan (HP/laptop)
   │ HTTPS
   ▼
Cloudflare (DNS + Tunnel)            ← opsi A, disarankan untuk internet kantor biasa
   │ terowongan keluar dari server, tanpa buka port di router
   ▼
ThinkCentre (Ubuntu Server 24.04 + Docker)
   └── proxy (Caddy :80)
         ├── /v1/*, /healthz → api (Go :8080)
         └── selain itu      → web (Next.js :3000)
       api, worker, migrate, backup → postgres (:5432, hanya jaringan internal Docker)
```

Urutan kerja:

1. [Kumpulkan keputusan & data dari atasan](#0-kumpulkan-dulu-sebelum-mulai)
2. [Siapkan hardware & BIOS](#1-hardware--bios)
3. [Install Ubuntu Server](#2-install-ubuntu-server-2404-lts)
4. [Amankan server](#3-pengamanan-dasar)
5. [Install Docker](#4-install-docker)
6. [Ambil kode & isi konfigurasi](#5-ambil-kode--isi-konfigurasi)
7. [Siapkan backup](#6-siapkan-backup-off-server)
8. [Pilih cara website bisa diakses dari internet](#7-buka-ke-internet)
9. [Build & jalankan pertama kali](#8-build--jalankan-pertama-kali)
10. [Cek semuanya jalan](#9-verifikasi)
11. [Rutinitas: update, rollback, restore, pantau](#10-rutinitas-setelah-live)

---

## 0. Kumpulkan dulu sebelum mulai

Tanyakan/siapkan ini supaya tidak berhenti di tengah jalan:

| Yang dibutuhkan | Untuk apa | Catatan |
|---|---|---|
| **Nama domain** (mis. `tentangkopi.id`) + akses ke pengelola domainnya | Alamat website + HTTPS | Untuk opsi Cloudflare Tunnel, nameserver domain harus dipindah ke Cloudflare (gratis). |
| **Jenis internet di lokasi server** | Menentukan opsi A atau B di langkah 7 | IndiHome/Biznet rumahan biasanya **tanpa IP publik (CGNAT)** → pakai opsi A. |
| **Teks QRIS statis kafe** (diawali `000201`) | `ORDER_QRIS_PAYLOAD` untuk pesan dari meja | Scan QRIS kasir pakai aplikasi pembaca QR biasa, salin teksnya. Kosong = hanya bayar di kasir. |
| **Apakah reservasi meeting room dibuka?** | `RESERVATIONS_ENABLED` | Atasan memutuskan tidak pakai DOKU (2 Des 2026). Di `APP_ENV=production` pembayaran DOKU/mock **mati**. Belum diputuskan apakah reservasi tetap dibuka tanpa pembayaran online → **tanyakan**. ⚠️ Per 18 Des 2026 variabel ini **belum berpengaruh di kode**: walau `false`, pelanggan tetap bisa memesan, pembayarannya menggantung, dan slotnya terkunci sampai dibatalkan staf. **Perbaiki dulu sebelum website dibuka ke publik.** |
| **Email notifikasi** (opsional) | Email ke pelanggan/staf | Butuh akun Resend + verifikasi domain. Kalau belum ada, `EMAIL_PROVIDER=disabled`. |
| **Tempat backup di luar server** | Backup otomatis tiap jam | Google Drive kantor (via rclone) atau HDD eksternal. Backup **wajib** keluar dari server; tanpa ini service backup gagal tiap jam. |
| **Email staf/admin pertama** + password kuat | Login `/admin` | Tidak ada pendaftaran publik. |
| Akses ke repo GitHub | Clone kode | Repo private → pakai deploy key (langkah 5). |

Barang fisik: flashdisk ≥ 8 GB (installer Ubuntu), kabel LAN, monitor + keyboard
(hanya saat install), dan **UPS** (sangat disarankan; mati listrik mendadak bisa
merusak database).

---

## 1. Hardware & BIOS

1. Pasang server di tempat berventilasi, colok **kabel LAN** langsung ke router
   (jangan Wi-Fi), colok ke UPS.
2. Nyalakan, tekan **F1** berulang untuk masuk BIOS (ThinkCentre). Atur:
   - **Power → After Power Loss → Power On** (server otomatis hidup lagi setelah listrik kembali).
   - **Devices/Storage → SATA mode: AHCI**.
   - **Security → Secure Boot**: boleh tetap aktif (Ubuntu mendukung).
   - Matikan fitur hemat daya yang membuat PC tidur (mis. *Intelligent Cooling* biarkan, tapi pastikan tidak ada *sleep/hibernate* otomatis).
   - Opsional: update BIOS dari situs Lenovo sebelum install.
3. Simpan (F10).

---

## 2. Install Ubuntu Server 24.04 LTS

Di laptop kamu:

1. Unduh **Ubuntu Server 24.04 LTS** (ISO) dari ubuntu.com.
2. Tulis ke flashdisk pakai **Rufus** atau **balenaEtcher**.

Di server:

1. Colok flashdisk, nyalakan, tekan **F12** → pilih flashdisk.
2. Ikuti installer:
   - Bahasa: English (pesan error lebih mudah dicari di Google).
   - Network: biarkan DHCP dulu, catat IP yang muncul (mis. `192.168.1.23`).
   - Storage: **Use an entire disk** + **Set up this disk as an LVM group**. Setelah itu, di ringkasan, edit `ubuntu-lv` supaya memakai **seluruh** ruang (bawaan installer hanya ~100 GB).
   - Profile: nama server mis. `kopi-server`, username mis. `ops`, password kuat.
   - **Install OpenSSH server: centang.**
   - Featured snaps: **jangan pilih apa pun** (Docker dipasang manual nanti).
3. Reboot, cabut flashdisk, login.

### IP tetap

Server harus punya IP lokal yang tidak berubah. Cara termudah: di **router**,
buat *DHCP reservation* (static lease) untuk MAC address server.
Lihat MAC dengan `ip link`. Alternatifnya atur netplan di server:

```bash
sudo nano /etc/netplan/50-cloud-init.yaml
```

```yaml
network:
  version: 2
  ethernets:
    enp0s31f6:            # cek nama interface dengan: ip a
      dhcp4: false
      addresses: [192.168.1.23/24]
      routes: [{ to: default, via: 192.168.1.1 }]
      nameservers: { addresses: [1.1.1.1, 8.8.8.8] }
```

```bash
sudo netplan apply
```

Mulai dari sini kerjakan dari laptop via SSH: `ssh ops@192.168.1.23`.

---

## 3. Pengamanan dasar

```bash
# update sistem + zona waktu
sudo apt update && sudo apt full-upgrade -y
sudo timedatectl set-timezone Asia/Jakarta
timedatectl            # pastikan "System clock synchronized: yes"

# update keamanan otomatis
sudo apt install -y unattended-upgrades fail2ban git curl ufw
sudo dpkg-reconfigure -plow unattended-upgrades   # pilih Yes
```

### Login SSH pakai key, matikan password

Di **laptop** (PowerShell):

```powershell
ssh-keygen -t ed25519
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh ops@192.168.1.23 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
```

Pastikan `ssh ops@192.168.1.23` sudah masuk **tanpa** ditanya password, baru:

```bash
sudo nano /etc/ssh/sshd_config.d/99-hardening.conf
```

```
PasswordAuthentication no
PermitRootLogin no
```

```bash
sudo systemctl restart ssh
```

### Firewall

```bash
sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp   # SSH hanya dari LAN
sudo ufw enable
```

> **Penting:** port yang dipublikasikan container Docker (`ports:`) **melewati
> UFW**. Jadi jangan publish port yang tidak perlu. Konfigurasi di langkah 7
> sudah memperhitungkan ini.

### Akses SSH dari luar kantor (opsional, disarankan)

Jangan buka port 22 ke internet. Pasang **Tailscale** (gratis) di server dan
laptop: `curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up`.
Setelah itu SSH lewat IP Tailscale dari mana saja.

### Matikan sleep

```bash
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

---

## 4. Install Docker

Pakai repo resmi Docker (bukan `docker.io` dari Ubuntu, bukan snap):

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

sudo usermod -aG docker $USER     # lalu logout & login ulang
docker run --rm hello-world
docker compose version            # minimal v2.24.4 (butuh tag !reset/!override)
```

Batasi ukuran log container supaya SSD tidak penuh:

```bash
sudo tee /etc/docker/daemon.json > /dev/null <<'EOF'
{ "log-driver": "local", "log-opts": { "max-size": "20m", "max-file": "5" } }
EOF
sudo systemctl restart docker
```

Docker otomatis jalan saat boot, dan semua service di compose memakai
`restart: unless-stopped`, jadi website hidup lagi sendiri setelah listrik
kembali.

---

## 5. Ambil kode & isi konfigurasi

### Clone repo (private) dengan deploy key

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ""
cat ~/.ssh/github_deploy.pub
```

Tempel isi `.pub` di GitHub → repo → **Settings → Deploy keys → Add deploy key**
(cukup *read-only*). Lalu:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/github_deploy
EOF

sudo mkdir -p /opt/kopi && sudo chown $USER: /opt/kopi
git clone git@github.com:rindmaul/Tentang-Kopi-by-Tren.git /opt/kopi/app
cd /opt/kopi/app
git config core.autocrlf false
```

### Isi `deploy/.env`

```bash
cd /opt/kopi/app/deploy
cp .env.example .env
chmod 600 .env
openssl rand -base64 32 | tr -d '/+=' | cut -c1-32     # pakai untuk POSTGRES_PASSWORD
nano .env
```

Nilai untuk server produksi (ganti `kopi.contoh.id` dengan domain asli).
Baris yang tidak disebut di sini boleh dibiarkan/kosong:

```dotenv
DOMAIN=kopi.contoh.id
ACME_EMAIL=email-admin@contoh.id
# Naikkan tiap rilis, mis. tanggal atau hash commit
IMAGE_TAG=2026-12-14

POSTGRES_DB=kopi
POSTGRES_USER=kopi
POSTGRES_PASSWORD=<hasil openssl tadi>
DATABASE_URL=postgres://kopi:<password yang sama>@postgres:5432/kopi?sslmode=disable

# BUKAN development: cookie Secure, validasi ketat
APP_ENV=production
# Di production artinya pembayaran DOKU mati (keputusan atasan)
PAYMENT_MODE=mock
PUBLIC_BASE_URL=https://kopi.contoh.id
ALLOWED_ORIGINS=https://kopi.contoh.id
# Ubah ke true hanya setelah dikonfirmasi atasan
RESERVATIONS_ENABLED=false

TABLE_ORDERING_ENABLED=true
# Teks QRIS statis kafe; kosong = bayar di kasir saja
ORDER_QRIS_PAYLOAD=000201...
ORDER_PAYMENT_MINUTES=30
ORDER_CASHIER_TTL_MINUTES=180

# Kosongkan semua DOKU_* (tidak dipakai)

# Atau resend + RESEND_API_KEY, EMAIL_FROM, STAFF_EMAIL
EMAIL_PROVIDER=disabled
# Lihat langkah 6
RCLONE_REMOTE=gdrive:kopi-backup
```

Catatan:

- Password di `DATABASE_URL` harus **sama persis** dengan `POSTGRES_PASSWORD`.
  Hindari karakter `@ : / ? #` di password (perintah di atas sudah membuangnya).
- `POSTGRES_PASSWORD` hanya dipakai saat database **pertama kali** dibuat.
  Mengubahnya belakangan tidak mengubah password di database.
- Kalau QRIS rusak/dinamis, API sengaja **menolak start** (lihat log `api`).
- **Jangan menaruh komentar di baris yang sama dengan nilai** dan **jangan pakai
  tanda kutip** (tulis `EMAIL_FROM=Tentang Kopi <reservasi@contoh.id>`). File ini
  juga dibaca `docker run --env-file` di langkah 8.4, yang tidak membuang
  komentar maupun tanda kutip: `APP_ENV=production # ...` akan terbaca utuh
  dan API menolak start.

---

## 6. Siapkan backup off-server

Service `backup` membuat `pg_dump` terenkripsi tiap jam dan **wajib** mengirim
salinannya keluar server. Siapkan dua file rahasia:

```bash
cd /opt/kopi/app/deploy
mkdir -p secrets
openssl rand -base64 48 | tr -d '\n' > secrets/backup_passphrase
cat secrets/backup_passphrase; echo
```

> **Simpan isi `secrets/backup_passphrase` di password manager kantor.** Tanpa
> passphrase ini, semua file backup tidak bisa dibuka.

### Pilihan A — Google Drive (disarankan)

Di **laptop** (lebih mudah karena perlu login browser): install rclone, lalu
`rclone config` → `n` (new) → nama `gdrive` → storage `drive` → ikuti login
Google akun kantor. Setelah selesai, salin file konfigurasinya ke server:

```powershell
rclone config file      # menunjukkan lokasi rclone.conf
scp <lokasi>\rclone.conf ops@192.168.1.23:/opt/kopi/app/deploy/secrets/rclone.conf
```

Di `.env`: `RCLONE_REMOTE=gdrive:kopi-backup`.

### Pilihan B — HDD/flashdisk eksternal di server

Kurang aman (ikut rusak kalau server terbakar/dicuri), tapi lebih baik daripada
tidak ada. Mount disk di `/mnt/backup-usb` (via `/etc/fstab`), kosongkan
`RCLONE_REMOTE`, buat file kosong `touch secrets/rclone.conf`, lalu tambahkan
ke `docker-compose.server.yml` (langkah 7):

```yaml
  backup:
    environment:
      OFFSITE_DIR: /offsite
    volumes:
      - /mnt/backup-usb/kopi:/offsite
```

```bash
sudo mkdir -p /mnt/backup-usb/kopi && sudo chown 70:70 /mnt/backup-usb/kopi
```

### Terakhir: atur izin file rahasia (kedua pilihan)

Container `backup` berjalan sebagai user `postgres` dengan **uid 70**. File
`600` milik akun kamu tidak bisa dibacanya dan backup akan gagal, jadi serahkan
kepemilikannya setelah kedua file ada:

```bash
sudo chown 70:70 secrets/backup_passphrase secrets/rclone.conf
sudo chmod 600 secrets/backup_passphrase secrets/rclone.conf
```

---

## 7. Buka ke internet

Cek dulu jenis koneksi: buka admin router, lihat **WAN IP**. Bandingkan dengan
`curl -4 ifconfig.me` dari server.

- **Beda** (atau WAN IP diawali `100.64–100.127`, `10.`, `192.168.`) → kamu di
  belakang CGNAT → **wajib opsi A**.
- **Sama** dan ISP memberi IP statis → boleh opsi B. Opsi A tetap disarankan
  (IP kantor tidak terekspos, tidak perlu buka port router).

### Opsi A — Cloudflare Tunnel (disarankan)

1. Daftarkan domain di Cloudflare (gratis), ganti nameserver di registrar
   sesuai instruksi Cloudflare, tunggu status **Active**.
2. Cloudflare dashboard → **Zero Trust → Networks → Tunnels → Create a tunnel**
   → tipe *Cloudflared* → nama `kopi-server`. Salin **token** dari perintah
   instalasi yang ditampilkan (string panjang setelah `--token`).
3. Masih di tunnel itu → **Public Hostname → Add**:
   - Subdomain/Domain: `kopi.contoh.id` (sama dengan `DOMAIN`)
   - Service: `HTTP` → `proxy:80`
4. Di server, tambahkan token ke `deploy/.env`:

   ```dotenv
   CLOUDFLARE_TUNNEL_TOKEN=eyJh...
   ```

5. Buat `deploy/Caddyfile.server` (salinan Caddyfile, tapi Caddy hanya HTTP
   di port 80 karena HTTPS sudah ditangani Cloudflare):

   ```bash
   cd /opt/kopi/app/deploy
   sed 's/^{\$DOMAIN} {/:80 {/' Caddyfile > Caddyfile.server
   grep -n '^:80 {' Caddyfile.server        # harus muncul satu baris: :80 {
   ```

6. Buat `deploy/docker-compose.server.yml` (file khusus server ini, jangan di-commit):

   ```yaml
   services:
     proxy:
       ports: !reset []          # jangan publish 80/443 ke host
       volumes: !override
         - ./Caddyfile.server:/etc/caddy/Caddyfile:ro
         - caddy_data:/data
         - caddy_config:/config

     cloudflared:
       image: cloudflare/cloudflared:latest
       command: tunnel --no-autoupdate run
       environment:
         TUNNEL_TOKEN: ${CLOUDFLARE_TUNNEL_TOKEN}
       depends_on:
         - proxy
       restart: unless-stopped
       networks:
         - internal
   ```

7. Di Cloudflare → **SSL/TLS → Overview**: mode **Full**. Aktifkan juga
   **Always Use HTTPS**.

### Opsi B — IP publik + port forward

1. Di DNS domain, buat record **A** `kopi.contoh.id` → IP publik kantor.
2. Di router, port forward **TCP 80, TCP 443, UDP 443** ke `192.168.1.23`.
3. Pakai `Caddyfile` apa adanya: Caddy mengurus sertifikat HTTPS Let's Encrypt
   otomatis (butuh port 80 bisa diakses dari internet).
4. Buat `deploy/docker-compose.server.yml` berisi minimal:

   ```yaml
   services: {}
   ```

   (supaya perintah di langkah berikutnya sama untuk kedua opsi).

### Alias perintah compose

Semua perintah selanjutnya memakai dua file compose. Supaya tidak salah ketik:

```bash
echo "alias dc='docker compose -f /opt/kopi/app/deploy/docker-compose.yml -f /opt/kopi/app/deploy/docker-compose.server.yml --project-directory /opt/kopi/app/deploy'" >> ~/.bashrc
source ~/.bashrc
dc config --quiet && echo "compose OK"
```

---

## 8. Build & jalankan pertama kali

Semua dijalankan dari `/opt/kopi/app/deploy`. Ganti `2026-12-14` dengan
`IMAGE_TAG` di `.env`.

```bash
cd /opt/kopi/app/deploy
export TAG=$(grep '^IMAGE_TAG=' .env | cut -d= -f2 | tr -d ' \r')
echo "TAG=$TAG"                                # pastikan hanya tag, tanpa spasi/komentar

# 8.1 Build image backend (Go) — compose tidak mem-build image ini sendiri
docker build -t kopi-backend:$TAG ../backend

# 8.2 Database + migrasi + data awal (menu, identitas usaha, paket)
dc up -d postgres
dc run --rm migrate
dc run --rm migrate /usr/local/bin/seed      # idempoten, aman diulang

# 8.3 Akun staf pertama (password minimal 12 karakter)
dc run --rm -e ADMIN_PASSWORD='PasswordKuatDiSini' api \
  /usr/local/bin/admin create --email staf@contoh.id
```

### 8.4 Build image web (Next.js) — wajib dengan API hidup

Halaman seperti `/menu` dirender **sekali saat build** dengan data dari API.
Kalau API mati saat build, halaman menu ikut kosong sampai build berikutnya.
`docker compose build` tidak bisa menjangkau API, jadi build web dilakukan
manual dengan API sementara:

```bash
# API sementara yang bisa dijangkau dari host di 127.0.0.1:18080
docker run -d --rm --name kopi-api-build \
  --network tentang-kopi_internal --env-file .env \
  -p 127.0.0.1:18080:8080 kopi-backend:$TAG
sleep 3 && curl -fsS http://127.0.0.1:18080/v1/menu | head -c 200; echo

docker build --network host \
  --build-arg BACKEND_URL=http://127.0.0.1:18080 \
  -t kopi-web:$TAG -f ../Dockerfile ..

docker stop kopi-api-build
```

`curl` di atas harus menampilkan JSON berisi `"categories"`. Kalau error, jangan
lanjut build — cek `docker logs kopi-api-build`.

Build pertama memakan ~5–10 menit di i5-6500T.

### 8.5 Image backup & jalankan semuanya

```bash
dc build backup
dc up -d
dc ps
```

Semua service harus `running`/`healthy`, kecuali `migrate` yang `exited (0)`.

---

## 9. Verifikasi

```bash
# dari server (atau laptop) — ganti domain
BASE_URL=https://kopi.contoh.id sh /opt/kopi/app/deploy/smoke.sh
```

Harus berakhir `SMOKE LULUS`. Peringatan `adapter DOKU nonaktif (404)` itu
**wajar**, karena DOKU memang tidak dipakai.

Cek manual di browser (HP dengan data seluler, bukan Wi-Fi kantor):

- [ ] `https://kopi.contoh.id` terbuka, gembok HTTPS valid.
- [ ] `/menu` menampilkan semua item dan harga (bukan pesan "konten tidak tersedia").
- [ ] `/admin/login` → login dengan akun staf dari 8.3 berhasil.
- [ ] Di `/admin`, buat meja, cetak/buka QR meja, lalu pesan dari HP → pesanan muncul di layar kasir.
- [ ] Bila `ORDER_QRIS_PAYLOAD` diisi: halaman bayar menampilkan QRIS dengan **nama merchant kafe yang benar**, dan bisa di-scan e-wallet.

Cek backup (tunggu ±1 menit setelah `up`):

```bash
dc logs --tail=20 backup          # harus ada "backup selesai"
docker run --rm -v $PWD/secrets/rclone.conf:/c.conf rclone/rclone --config /c.conf ls gdrive:kopi-backup
```

Lalu **reboot test**: `sudo reboot`, tunggu 2 menit, pastikan website hidup
lagi tanpa disentuh. Lakukan juga tes cabut listrik sekali (dengan UPS dilepas)
untuk memastikan BIOS *After Power Loss* sudah benar.

---

## 10. Rutinitas setelah live

### Update ke versi baru

```bash
cd /opt/kopi/app && git pull
cd deploy
nano .env                                   # naikkan IMAGE_TAG, mis. 2026-12-20
export TAG=$(grep '^IMAGE_TAG=' .env | cut -d= -f2 | tr -d ' \r')
echo "TAG=$TAG"                                # pastikan hanya tag, tanpa spasi/komentar

docker build -t kopi-backend:$TAG ../backend
dc run --rm migrate
dc run --rm migrate /usr/local/bin/seed
dc up -d api worker                         # pakai image backend baru

# build web dengan API (langkah 8.4, sama persis)
docker run -d --rm --name kopi-api-build --network tentang-kopi_internal \
  --env-file .env -p 127.0.0.1:18080:8080 kopi-backend:$TAG
sleep 3 && curl -fsS http://127.0.0.1:18080/v1/menu | head -c 100; echo
docker build --network host --build-arg BACKEND_URL=http://127.0.0.1:18080 \
  -t kopi-web:$TAG -f ../Dockerfile ..
docker stop kopi-api-build

dc up -d                                    # ganti container web
BASE_URL=https://kopi.contoh.id sh smoke.sh
```

Lakukan di luar jam ramai. Downtime hanya beberapa detik saat container diganti.
Perubahan menu di `backend/internal/catalog/data/menu.json` juga butuh langkah
ini penuh (seed + build web), karena halaman menu dirender saat build.

### Rollback

1. Kembalikan `IMAGE_TAG` di `.env` ke tag sebelumnya (image lama masih ada di
   server; cek dengan `docker images | grep kopi`).
2. `dc up -d api worker web`.
3. Migrasi database hanya maju. Kalau versi baru membawa migrasi yang merusak,
   restore backup (di bawah).

Hapus image lama sesekali supaya SSD tidak penuh: `docker image prune -a`
(setelah memastikan versi berjalan sehat; ini menghapus semua image yang tidak
dipakai container).

### Restore backup

```bash
cd /opt/kopi/app/deploy
dc exec backup ls /backup/hourly | tail          # pilih file
dc exec postgres createdb -U kopi kopi_restore
dc run --rm -v $PWD/restore.sh:/usr/local/bin/restore.sh:ro \
  -e PGDATABASE=kopi_restore backup \
  sh /usr/local/bin/restore.sh /backup/hourly/<file>.dump.enc kopi_restore
```

Restore ke database baru dulu (`kopi_restore`), periksa isinya, baru arahkan
`DATABASE_URL` ke `kopi_restore` dan `dc up -d api worker`.
Untuk file dari Google Drive, unduh dulu ke volume `backups` atau mount
foldernya ke container `backup`.

> Lakukan **restore drill** sekali setelah live dan tiap bulan. Backup yang
> belum pernah dicoba restore belum terbukti bisa dipakai.

### Pantau

| Apa | Cara |
|---|---|
| Website hidup? | Daftarkan `https://kopi.contoh.id/healthz` di **UptimeRobot** / Better Stack (gratis), notifikasi ke WhatsApp/email/Telegram. |
| Status container | `dc ps` |
| Log error | `dc logs -f --tail=100 api worker proxy` |
| Disk | `df -h /` dan `docker system df` (alarm kalau > 80%) |
| Backup terakhir | `dc logs --tail=5 backup` atau `dc exec api wget -qO- http://127.0.0.1:8080/metrics \| grep backup_age` |
| Suhu CPU | `sudo apt install lm-sensors && sensors` — mini PC di ruang panas sering throttling. |

Aturan alert Prometheus siap pakai ada di `deploy/alerts.yml` bila nanti
memasang Prometheus/Grafana. Untuk awal, UptimeRobot + cek backup mingguan
sudah cukup.

---

## Troubleshooting cepat

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `api` restart terus | `.env` salah (log menyebut variabelnya) | `dc logs api` — validasi menampilkan semua kesalahan sekaligus. |
| `PUBLIC_BASE_URL harus https` | `APP_ENV=production` tapi URL `http://` | Pakai `https://`. |
| `ORDER_QRIS_PAYLOAD: ...` | Teks QRIS terpotong / QRIS dinamis | Scan ulang QRIS **statis** kasir, salin utuh. |
| Login admin `403 origin_invalid` | `ALLOWED_ORIGINS` tidak sama dengan domain | Isi persis `https://domain` tanpa `/` di akhir. |
| Login berhasil tapi langsung keluar | Akses lewat `http://` atau IP lokal | Akses lewat `https://domain` (cookie `Secure`). |
| `/menu` kosong | Web di-build saat API mati / seed belum jalan | Ulangi 8.2 (seed) lalu 8.4. |
| Backup gagal `RCLONE_REMOTE belum diisi` | Tujuan backup belum diset | Langkah 6. |
| `502` dari Cloudflare | `proxy` atau `cloudflared` mati | `dc ps`, `dc logs cloudflared proxy`. |
| Sertifikat gagal (opsi B) | Port 80 tidak sampai ke server / DNS belum mengarah | Cek port forward, `dig kopi.contoh.id`. |
| `migrate` tidak pernah selesai | Image backend lama (ENTRYPOINT `api`) | Pastikan `backend/Dockerfile` memakai `CMD` (diperbaiki 14 Des 2026), build ulang. |
| Backup: `can't create directory '/backup/hourly': Permission denied` | Image backup lama; volume `/backup` milik root | Pastikan `deploy/backup/Dockerfile` memuat `chown postgres:postgres /backup` (diperbaiki 18 Des 2026), lalu `dc rm -sf backup`, `docker volume rm tentang-kopi_backups` (hanya bila masih kosong), `dc build backup`, `dc up -d backup`. |
| Backup: `Can't open file /run/secrets/backup_passphrase` | File rahasia bukan milik uid 70 | Ulangi `sudo chown 70:70 secrets/...` di langkah 6. |
| Restore menampilkan `error writing output file` | `pg_restore` menutup pipa lebih dulu | Tidak berbahaya; pada uji 18 Des 2026 isi semua tabel sama persis. Tetap cek angka verifikasinya. |
| `postgres` berstatus `Restarting` | Volume lama dipasang di `/var/lib/postgresql/data`, ditolak image `postgres:18` | Pastikan `deploy/docker-compose.yml` memakai `pgdata:/var/lib/postgresql` (diperbaiki 18 Des 2026). |
| Build web: `Can't resolve '../../backend/internal/catalog/data/menu.json'` | `.dockerignore` membuang `backend/` | Pastikan ada baris `!backend/internal/catalog/data/` (diperbaiki 18 Des 2026). |
| `backup.sh: set: illegal option` | Skrip ter-checkout dengan CRLF | `git config core.autocrlf false`, lalu `git checkout -- deploy/`. `.gitattributes` memaksa `*.sh` LF sejak 14 Des 2026. |

---

## Checklist ringkas hari-H

- [ ] Keputusan & data di langkah 0 lengkap
- [x] BIOS: After Power Loss = Power On (18 Des 2026)
- [ ] Ubuntu 24.04, IP tetap, SSH key, UFW, timezone Asia/Jakarta
- [x] Docker + compose plugin, log dibatasi (18 Des 2026)
- [ ] Repo di `/opt/kopi/app`, `deploy/.env` terisi (`APP_ENV=production`)
- [ ] `secrets/backup_passphrase` (disimpan juga di password manager) + `secrets/rclone.conf`
- [ ] Tunnel/port forward + `docker-compose.server.yml`
- [ ] Build backend → migrate → seed → admin → build web (API hidup) → `dc up -d`
- [ ] `smoke.sh` lulus, cek manual di HP, backup terkirim
- [ ] Reboot test + uptime monitor aktif
