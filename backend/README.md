# Backend API

API untuk Tentang Kopi by TREN. Go, standar saja: `net/http` tanpa framework dan
tanpa dependensi eksternal.

Kontrak endpoint ada di [../Docs/backend-contract.md](../Docs/backend-contract.md).
Arahan untuk agent ada di [../Docs/backend-handoff.md](../Docs/backend-handoff.md).

## Menjalankan

```bash
cd backend
cp .env.example .env      # isi seperlunya
go run ./cmd/api
```

Default: `DOKU_ENABLED=false`. Dalam mode itu endpoint pembayaran mengembalikan
502 dengan pesan jelas, dan endpoint notifikasi **tidak dipasang sama sekali**.

## Endpoint

| Method | Path                             | Fungsi                                  |
| ------ | -------------------------------- | --------------------------------------- |
| GET    | `/healthz`                       | Liveness check, tidak menyentuh data    |
| GET    | `/v1/menu`                       | Menu dengan filter `category` dan `q`   |
| GET    | `/v1/site`                       | Data bisnis untuk blok lokasi           |
| POST   | `/v1/orders`                     | Buat pesanan dan invoice pembayaran     |
| GET    | `/v1/orders/{id}`                | Status pesanan, di-refresh dari gateway |
| POST   | `/v1/payments/doku/notification` | Notifikasi DOKU (hanya saat DOKU aktif) |

## Batas ukuran file

Aturan dari pemilik:

- **Maksimal 50 baris** untuk file biasa: handler, adapter, helper, wiring.
- **Maksimal 100 baris** untuk logika bisnis.
- Melebihi 100 baris boleh, tapi isi alasannya di handoff.

Status saat ini: **tidak ada file di atas 100 baris.** File terbesar 94 baris.

## Struktur

```text
cmd/api/          entrypoint dan wiring
internal/config/  baca environment, validasi kredensial
internal/model/   tipe domain dan kontrak JSON
internal/catalog/ repository menu/site (in-memory + seed JSON)
internal/order/   logika bisnis pesanan
internal/payments/ kontrak payment gateway
internal/doku/    klien DOKU, signature, tipe respons
internal/dokunotify/ handler notifikasi DOKU
internal/httpapi/ router, middleware, handler HTTP
```

Aturan ketergantungan: `httpapi` boleh tahu semua package. `doku` tidak boleh tahu
tentang `httpapi`. `payments` tidak boleh tahu tentang HTTP maupun DOKU.

## Test

```bash
go test ./...
go vet ./...
gofmt -l .
```

Yang sudah diuji:

- Signature DOKU: digest, string to sign, bentuk signature, verifikasi notifikasi.
- Pemetaan kode status DOKU ke status internal.
- Validasi pesanan: item kosong, qty di luar rentang, id duplikat, channel asing.
- Harga dihitung dari katalog, bukan dari nilai yang dikirim client.
- Notifikasi: signature salah ditolak sebelum payload diproses, notifikasi ulang
  tidak menimpa status paid, field tambahan DOKU tidak menggagalkan parsing.
- Endpoint katalog: jumlah item, filter kategori, pencarian, nullable tetap null.

## Batas yang diketahui

- **Data hilang saat restart.** `catalog.Memory` dan `order.memoryStore` menyimpan
  data di memori proses. Ganti dengan database sebelum pembayaran sungguhan dipakai.
- **Tidak ada auth pada endpoint baca.** `/v1/menu` dan `/v1/site` terbuka untuk publik.
  Jika tidak diinginkan, tambahkan API key di sisi server, jangan di frontend.
- **Tidak ada idempotency key di `POST /v1/orders`.** Dua request identik membuat dua
  pesanan. DOKU punya proteksinya sendiri lewat `X-Request-Id`, tapi itu belum
  mencegah duplikasi order di sisi kita.
- **Tanpa paginasi.** `/v1/menu` selalu mengembalikan seluruh katalog. Saat ini
  72 item masih aman; kalau bertambah banyak, tambahkan paginasi.
- **Tidak ada refund.** Endpoint refund DOKU belum diimplementasikan.
