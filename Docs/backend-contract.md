# Kontrak API Backend

> **BERUBAH (3 November 2026):** kontrak yang berlaku sekarang ada di
> [`openapi/openapi.yaml`](../openapi/openapi.yaml). Tipe frontend dihasilkan
> dari file itu dengan `npm run api:types` menjadi `src/lib/api-types.ts`.
>
> Bentuk error berubah menjadi envelope:
>
> ```json
> { "error": { "code": "slot_unavailable", "message": "slot sudah diambil" }, "requestId": "cb1f..." }
> ```
>
> Dokumen ini dipertahankan sebagai referensi route lama (`/v1/orders`,
> route VA/wallet). Route itu dipensiunkan pada fase reservasi; lihat
> `Docs/PRD-reservasi-doku-postgres.md` bagian 3.1.
>
> Status: dokumen ini **mulai basi**. Jangan menambah endpoint baru di sini.

## Riwayat route lama


---

## 1. GET /healthz

Liveness check. Tidak menyentuh database atau DOKU.

```json
{ "status": "ok" }
```

## 2. GET /v1/menu

Sumber tunggal untuk data menu. Menggantikan `src/content/menu.json` dan
deskripsi editorial dari `src/content/menu-presentation.ts`.

**Query (opsional)**

| Parameter  | Contoh    | Arti                                                     |
| ---------- | --------- | -------------------------------------------------------- |
| `category` | `makanan` | Filter satu kategori. `semua` atau kosong berarti semua. |
| `q`        | `latte`   | Pencarian pada nama, id, dan tags.                       |

**Respons 200**

```json
{
  "count": 9,
  "categories": [
    {
      "id": "makanan",
      "label": "Makanan",
      "description": "Dari jeda singkat sampai waktu makan siang.",
      "items": [
        {
          "id": "makanan-indomie-varian-telur",
          "name": "Indomie varian + telur",
          "price": 15000,
          "description": "Pilihan Indomie dengan tambahan telur.",
          "tags": ["Makanan"],
          "photo": { "src": "/images/menu/food.webp", "tile": 0 },
          "categoryId": "makanan"
        }
      ]
    }
  ]
}
```

**Aturan data**

- `price` dan `maxPrice` adalah bilangan bulat rupiah, bukan string. `maxPrice`
  hanya muncul pada item varian.
- `photo` hanya ada pada 57 dari 72 item. Kategori "Additional Menu" sengaja
  tanpa foto.
- `photo.tile` adalah indeks atlas pada grid tiga kolom: kolom = `tile % 3`,
  baris = `floor(tile / 3)`. Frontend memotong gambar sendiri, backend hanya
  mengirim indeks.
- `tags` sudah dihitung server memakai aturan yang sama dengan frontend lama
  (`Iced`/`Hot`, `Coffee`/`Non Coffee`, `Sparkling` untuk squash,
  `Coffee`+`Ice Cream` untuk affogato). Frontend tidak perlu menghitung ulang.

**Status lain**

| Kode | `error`            | Kapan                    |
| ---- | ------------------ | ------------------------ |
| 500  | `menu_unavailable` | Sumber menu gagal dibaca |

## 3. GET /v1/site

Data untuk blok lokasi dan footer. Menggantikan `src/content/site.ts`.

```json
{
  "name": "Tentang Kopi by TREN",
  "address": "Ruko Allerton Lane Blok CCI No.02, ...",
  "instagram": "https://www.instagram.com/tentangkopibytren/",
  "whatsapp": null,
  "maps": null,
  "hours": [{ "day": "Senin–Kamis", "time": "10.00–21.00" }],
  "featuredIds": ["kopi-dingin-palm-sugar-coffee-latte", "..."]
}
```

`whatsapp` dan `maps` **null** adalah keadaan yang valid, bukan bug. Frontend
tidak boleh merender `href` kosong; ia harus menyembunyikan tautannya.
Jangan isi nilai tebakan tanpa konfirmasi pemilik.

## 4. POST /v1/orders

**Request 201**

```json
{
  "items": [{ "menuId": "kopi-dingin-americano", "qty": 2 }],
  "contact": {
    "name": "Rani",
    "email": "rani@example.com",
    "phone": "0812..."
  },
  "channel": "va"
}
```

**Respons 201**

```json
{
  "order": {
    "id": "ord_20261007120000-3a3919a01",
    "items": [
      { "menuId": "kopi-dingin-americano", "qty": 2, "unitPrice": 17500 }
    ],
    "total": 35000,
    "status": "pending",
    "channel": "va",
    "invoiceNumber": "20261007120000-3a3919a01",
    "expiresAt": "2026-10-08T12:00:00Z",
    "createdAt": "2026-10-07T12:00:00Z"
  },
  "paymentUrl": "https://app-sandbox.doku.com/...",
  "expiresAt": "2026-10-08T12:00:00Z",
  "channel": "va"
}
```

`id` adalah `ord_` + `invoiceNumber`. Client menyimpan keduanya, tapi hanya
`id` yang dipakai untuk `GET /v1/orders/{id}`.

**Aturan yang tidak bisa ditawar**

- Client **tidak** mengirim harga. `unitPrice` dan `total` selalu dihitung server
  dari katalog. Ada test yang menjaga hal ini.
- `qty` minimal 1, maksimal 99 per item. Maksimal 50 item per pesanan.
- `menuId` tidak boleh duplikat dalam satu pesanan.
- `channel` harus `"va"`. Kosong berarti `va`. `qris`, `ewallet`, dan `card`
  **ditolak dengan 400** sampai masing-masing punya adapter DOKU sendiri.
  Menerima channel yang tidak ada gateway-nya berarti customer diarahkan ke
  metode pembayaran yang salah.
- Body dengan field yang tidak dikenal ditolak dengan 400. Ini sengaja supaya
  salah kirim field ketahuan, bukan diam-diam diabaikan.
- Body harus berisi tepat satu objek JSON. Dua objek berurutan ditolak dengan
  400 — kalau tidak, decoder mengambil yang pertama dan mengabaikan sisanya.
- Body maksimum 64 KB.
- `invoiceNumber` berisi 14 digit timestamp UTC + 9 karakter acak, maksimal 24
  karakter sesuai batas DOKU. Suffix acak wajib: presisi detik saja membuat dua
  order dalam satu detik berbagi ID dan saling menimpa.

**Status `order.status`**

| Nilai      | Arti                          |
| ---------- | ----------------------------- |
| `pending`  | Invoice dibuat, belum dibayar |
| `paid`     | DOKU mengonfirmasi pembayaran |
| `expired`  | Lewat masa berlaku            |
| `failed`   | Pembayaran gagal              |
| `canceled` | Dibatalkan                    |
| `refunded` | Sudah dikembalikan            |

**Status HTTP**

| Kode | `error`           | Kapkan                                    |
| ---- | ----------------- | ---------------------------------------- |
| 400  | `invalid_order`   | Body tidak valid, `menuId` tidak dikenal, `channel` belum didukung |
| 400  | `invalid_body`    | JSON rusak, ada field asing, atau lebih dari satu objek JSON |
| 502  | `payment_failed`  | DOKU tidak bisa dihubungi atau menolak   |
| 503  | `orders_disabled` | `DOKU_ENABLED=false`                     |

Kalau DOKU menolak pembuatan pembayaran, order **tetap** tercatat dengan status
`pending` lalu expired sendiri. Ini disengaja: menghapus order saat gateway
gagal berarti pembayaran yang sebenarnya masuk belakangan tidak akan
menemukannya.

**Idempotency.** `POST /v1/orders` belum punya idempotency key. Retry dari
client membuat order baru dengan invoice baru. Tambahkan sebelum pembayaran
sungguhan dipakai.

## 5. GET /v1/orders/{id}

```json
{ "order": { "...": "sama seperti di atas" }, "channel": "va" }
```

Backend mengecek status ke gateway untuk pesanan yang masih `pending`, lalu
menyimpan hasilnya. Status final tidak pernah ditimpa. Kegagalan gateway tidak
menggagalkan request ini: pesanan tetap bisa dibaca.

| Kode | `error`           | Kapan        |
| ---- | ----------------- | ------------ |
| 404  | `order_not_found` | Id tidak ada |

## 6. POST /v1/payments/doku/notification

Endpoint yang dipanggil DOKU, bukan frontend. **Hanya terdaftar saat
`DOKU_ENABLED=true`.**

Signature diverifikasi sebelum payload dibaca. Signature salah mendapat 401 dan
status pesanan tidak berubah. Notifikasi berulang untuk pesanan yang sudah
`paid` diabaikan. Field tambahan dari DOKU diterima tanpa gagal.

Balasan sukses:

```json
{ "responseCode": "2000700", "responseMessage": "success" }
```

**Status balasan**

| Kode | `responseCode` | Arti | DOKU mengulang? |
| ---- | -------------- | ---- | -------------- |
| 200  | `2000700`      | Notifikasi diproses | tidak |
| 400  | `4000700`      | Body tidak terbaca | tidak |
| 401  | `4000701`      | Signature salah | tidak |
| 400  | `4000702`      | Payload tidak valid | tidak |
| 503  | `5000700`      | Order belum tersedia atau nominal tidak cocok | **ya** |

503 dipakai untuk order yang tidak ditemukan karena DOKU berhenti mencoba
ulang setelah menerima 2xx. Membalas 200 untuk order yang tidak ada membuang
pembayaran tanpa jejak.

Endpoint ini hanya untuk DOKU Direct API non-SNAP dengan field
`order.invoice_number` dan `transaction.status`. Ganti ke produk DOKU lain
membuat handler harus ditulis ulang — jangan hanya mengganti nama field.

Detail signature ada di [doku-integration.md](doku-integration.md).

---

## Pemetaan ke kode frontend

| Endpoint                              | Menggantikan                                                 |
| ------------------------------------- | ------------------------------------------------------------ |
| `GET /v1/menu`                        | `src/content/menu.json` + `src/content/menu-presentation.ts` |
| `GET /v1/site`                        | `src/content/site.ts`                                        |
| `POST /v1/orders`                     | Tidak ada. Fitur baru.                                       |
| `GET /v1/orders/{id}`                 | Tidak ada. Fitur baru.                                       |
| `POST /v1/payments/doku/notification` | Tidak ada. Dipanggil DOKU.                                   |

`scripts/import-menu.py` tetap dipakai untuk membuat seed
`backend/internal/catalog/data/menu.json`. Kalau DOKU atau database menjadi
sumber tunggal, importer itu bisa dihapus — jangan dihapus sebelum itu terjadi.

## Yang belum diputuskan

- **Poin untuk program loyalitas TREN.** Ada bagian "Reward & bonus" di
  halaman kemitraan, tapi belum ada mekanisme poin di kode mana pun.
- **Refund.** Endpoint refund DOKU belum diimplementasikan. Status `refunded`
  sudah bisa dibaca dari notifikasi dan polling, tapi refund belum bisa
  dipicu dari backend.
- **Reservasi meeting room.** Halaman `/meeting-room` hanya menampilkan info
  paket dan tombol kontak. Belum ada kalender atau slot.
- **Rate limit.** Belum ada. Endpoint pembayaran perlu dibatasi sebelum live.
- **Idempotency key.** `POST /v1/orders` belum punya. Retry client membuat
  order dan invoice baru.
- **Durability.** Order disimpan di RAM. Data hilang saat restart.
- **Pagination.** `/v1/menu` mengembalikan seluruh katalog.
