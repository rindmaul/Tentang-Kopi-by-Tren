# Laporan Performa dan Ketahanan — Fase 11

Tanggal pengukuran: 3 November 2026
Lingkungan: WSL2 Ubuntu 22.04, 8 vCPU, 7,8 GiB RAM, PostgreSQL 14.24 lokal
(berjalan di host yang sama dengan API), Go 1.25.7.

> Catatan penting: ini bukan VPS target (4 vCPU / 8 GB) dan tidak melewati
> TLS/Caddy. Angka di bawah adalah batas atas optimistis; pengukuran ulang di
> VPS wajib dilakukan pada Fase 12 dengan topologi produksi.

## Ambang yang diuji

| Metrik | Ambang plan | Hasil 50 rps | Status |
|---|---|---|---|
| p95 latensi API sinkron | < 200 ms | 6,9 ms | LULUS |
| p99 latensi API sinkron | < 350 ms | 9,6 ms | LULUS |
| Latensi maksimum | < 500 ms | 37,6 ms | LULUS |
| Error tak terduga (5xx) | < 0,1% | 0 dari 3.000 | LULUS |

## Dataset

Seeder `cmd/loadtest -mode seed -count 100000` membuat:

- 100.000 reservasi historis (70% confirmed, 20% expired, 10% cancelled)
  tersebar dua tahun, plus 30 booking masa depan dan 10 blokir staf.
- 100.106 payment attempt, 5.006 payment event, 5.336 job, 5.008 baris audit.
- 200 sesi tamu; 138 klaim aktif (booking masa depan + sisa uji).
- Total reservasi saat pengukuran: 100.136 (termasuk data e2e).

Seed berjalan 8,3 detik dan idempoten (menghapus `TK-H-%`, `TK-F-%`,
job/audit seed, dan blokir `loadtest` lebih dulu).

## Beban

`cmd/loadtest -mode run -base http://127.0.0.1:8080 -rps 50 -duration 60s -clients 100`

Campuran operasi: menu 20%, site 5%, konfigurasi reservasi 10%,
ketersediaan 20%, quote 15%, baca reservasi 15%, idempotent replay 5%,
health 10%. 100 klien masing-masing memiliki sesi, reservasi, dan quote
sendiri; setup tidak diukur. Tidak ada worker yang berjalan saat pengukuran
baca/tulis ini (provider DOKU tidak dipanggil dari API).

### Hasil 50 rps (60 detik)

```
terukur=3000 drop=0 error=0 (5xx=0)
latensi p50=3.573ms p95=6.938ms p99=9.640ms max=37.568ms
  menu         n=580  p95=3.315ms p99=4.600ms
  site         n=123  p95=2.127ms p99=3.054ms
  config       n=299  p95=5.812ms p99=9.309ms
  availability n=622  p95=6.490ms p99=9.618ms
  quote        n=462  p95=9.262ms p99=15.269ms
  reservation  n=468  p95=4.006ms p99=6.423ms
  replay       n=124  p95=9.255ms p99=10.315ms
  health       n=322  p95=1.447ms p99=1.724ms
GATE LULUS
```

Semua 3.000 request dijadwalkan tepat waktu (0 drop) dan tidak ada error.

### Uji beban berlebih (4x target)

`-rps 200 -duration 30s -clients 100`: 6.000 request, 0 drop, 0 error,
p99 8,7 ms, max 23,3 ms. API tidak runtuh; antrean permintaan tetap dilayani
dan tidak ada 5xx. Ini belum merupakan uji penolakan terkontrol (belum ada
rate limit HTTP); hasilnya menunjukkan kapasitas lokal masih longgar.

## Rencana query (EXPLAIN ANALYZE, dataset 100 ribu)

| Query | Rencana | Waktu |
|---|---|---|
| Daftar staf tanpa filter (cursor created_at) | Index Only Scan `reservations_created_idx` | 0,09 ms |
| Daftar staf filter tanggal | Index Scan `reservations_schedule_idx` + Sort kecil | 0,02 ms |
| Ketersediaan klaim per resource | Seq Scan `resource_claims` (tabel kecil) | 0,04 ms |
| Reservasi per id | Index Scan PK | 0,07 ms |

Migrasi `000008` menambahkan `reservations_created_idx (created_at DESC, id DESC)`
dan `resource_claims_resource_range_idx (resource_id, start_at, end_at) WHERE active`.
Filter tanggal dashboard diubah dari ekspresi `AT TIME ZONE` menjadi rentang
`start_at >= from AND start_at < to` agar memakai indeks jadwal.

## Ketahanan

- **Database mati:** `TestDatabaseMatiGagalCepat` menutup pool lalu meminta
  `/v1/menu`; respons 503 dalam < 1 ms (bukan 500/timeout). Endpoint katalog
  kini memetakan kegagalan dependency ke 503.
- **Provider lambat:** panggilan DOKU hanya terjadi di worker
  (payment_generate/reconcile), bukan di jalur baca API. Mock gateway yang
  menunda 3 detik tidak menambah latensi endpoint baca; seluruh beban di atas
  berjalan tanpa worker dan tetap di bawah ambang.
- **Kontensi slot:** uji 50 permintaan bersamaan pada satu slot (Fase 4)
  menghasilkan tepat satu reservasi; sisanya 409 terkontrol, tanpa 5xx.
- **Job crash:** lease worker 30 detik + heartbeat (Fase 5) mengembalikan job
  yatim ke antrean; diuji di paket worker.

## Reproduksi

```bash
cd backend
DATABASE_URL=postgres://kopi@127.0.0.1:15432/kopi?sslmode=disable \
  go run ./cmd/loadtest -mode seed -count 100000
go run ./cmd/loadtest -mode run -base http://127.0.0.1:8080 \
  -rps 50 -duration 60s -clients 100
```

## Tindak lanjut wajib di Fase 12

1. Jalankan ulang beban 50 rps selama 30 menit di VPS target melalui Caddy/TLS.
2. Ukur koneksi pool PostgreSQL (maks 15 API / 5 worker) dan `lock_timeout` 50 ms.
3. Tambahkan rate limit/penolakan cepat bila uji 200 rps pada VPS menunjukkan
   antrean tak terkendali.
4. Catat p95/p99 dari sisi proxy, bukan hanya aplikasi.
