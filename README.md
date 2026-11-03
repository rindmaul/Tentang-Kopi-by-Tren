# Tentang Kopi by TREN

Situs kedai kopi di Tangerang Selatan dengan reservasi meeting room berbasis
PostgreSQL dan pembayaran QRIS DOKU (sandbox). Reservasi, harga, ketersediaan,
pembayaran, email, dan dashboard staf ditangani backend Go; frontend Next.js
hanya menampilkan data server dan tidak pernah membuat payload pembayaran.

Status: aplikasi siap sandbox, tetapi **transaksi QRIS DOKU asli belum
diverifikasi** (Fase 13 menunggu kredensial). Deployment VPS belum dieksekusi;
artefak dan drill lokal sudah tersedia.

## Stack

- Next.js 16 (App Router), React 19, TypeScript, CSS Modules.
- Go 1.25.7, net/http, pgx/v5, golang-migrate.
- PostgreSQL 18 di produksi (14 untuk pengembangan lokal).
- Caddy, Docker Compose, image non-root, backup terenkripsi.

## Mulai lokal

Prasyarat: Go 1.25.7 (lewati lewat `GOTOOLCHAIN`), Node 24, PostgreSQL lokal.

```bash
scripts/dev-db.sh start
cd backend
export DATABASE_URL="$(scripts/dev-db.sh url)"
export GOTOOLCHAIN=go1.25.7
go run ./cmd/migrate up
go run ./cmd/seed

# terminal terpisah
go run ./cmd/api       # :8080
go run ./cmd/worker    # job pembayaran/email

# akun staf (tidak ada pendaftaran publik)
ADMIN_PASSWORD='rahasia-staf-123' go run ./cmd/admin create --email staf@toko.id
```

Frontend:

```bash
cp .env.example .env.local   # BACKEND_URL=http://127.0.0.1:8080
npm ci
npm run dev                  # http://localhost:3000
```

Pembayaran lokal memakai `PAYMENT_MODE=mock`. Email lokal memakai
`EMAIL_PROVIDER=capture` dan ditulis ke `EMAIL_CAPTURE_DIR`.

## Pemeriksaan

```bash
cd backend
TEST_DATABASE_URL='postgres://kopi@127.0.0.1:55432/kopi_test?sslmode=disable' \
  GOTOOLCHAIN=go1.25.7 go test ./... -count=1

npm run typecheck && npm run lint && npm run format:check && npm test
npm run test:reservation   # butuh API+web+DB
npm run test:admin         # butuh akun staf
```

Uji beban dan laporan performa: lihat [Docs/performance.md](Docs/performance.md).

## Deployment

Ikuti [Docs/DEPLOY.md](Docs/DEPLOY.md). Ringkasnya:

```bash
cp deploy/.env.example deploy/.env   # isi rahasia
cd deploy && docker compose build && docker compose up -d
BASE_URL=https://domain sh smoke.sh
```

## Dokumentasi

- [Docs/PRD-reservasi-doku-postgres.md](Docs/PRD-reservasi-doku-postgres.md) — PRD dan batasan rilis.
- [AIMEMORY.md](AIMEMORY.md) — catatan keputusan dan status tiap fase.
- [Docs/HANDOFF.md](Docs/HANDOFF.md) — runbook operator, API, diagnosis.
- [Docs/DEPLOY.md](Docs/DEPLOY.md) — deployment, backup, restore, rollback.
- [Docs/performance.md](Docs/performance.md) — hasil uji beban dan rencana query.
- [openapi/openapi.yaml](openapi/openapi.yaml) — kontrak API (28 path, 30 operasi).

## Struktur

- `src/app` — halaman publik, wizard reservasi, dashboard `/admin`.
- `src/lib` — klien API, tipe hasil generate OpenAPI, draft reservasi.
- `backend/cmd` — `api`, `worker`, `migrate`, `admin`, `seed`, `loadtest`.
- `backend/internal` — domain reservasi, pembayaran, QRIS, email, admin, worker.
- `backend/migrations` — 8 migrasi SQL.
- `deploy` — Compose, Caddy, backup/restore, smoke test.
- `tests` — e2e Playwright reservasi dan dashboard staf.

## Batasan

- Hanya DOKU sandbox; endpoint produksi ditolak konfigurasi.
- Fase 13 (transaksi QRIS asli) belum dijalankan.
- Deployment VPS/HTTPS/backup off-site belum dieksekusi.
- Satu VPS tanpa HA; refund hanya catatan manual, bukan transfer otomatis.
- WhatsApp di luar cakupan rilis.
