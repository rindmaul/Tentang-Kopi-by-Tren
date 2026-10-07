# Kontrak API Backend

Status: kontrak ini sudah dipakai oleh kode di `backend/`. Frontend belum
terhubung ke sana — pekerjaan connecting ke Next.js belum dilakukan.

Semua respons JSON. Semua error memakai bentuk yang sama:

```json
{ "error": "kode_machine_readable", "message": "pesan untuk manusia" }
```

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
    "id": "ord_INV-20261007120000",
    "items": [
      { "menuId": "kopi-dingin-americana", "qty": 2, "unitPrice": 17500 }
    ],
    "total": 35000,
    "status": "pending",
    "channel": "va",
    "invoiceNumber": "INV-20261007120000",
    "expiresAt": "2026-10-08T12:00:00Z",
    "createdAt": "2026-10-07T12:00:00Z"
  },
  "paymentUrl": "https://app-sandbox.doku.com/...",
  "expiresAt": "2026-10-08T12:00:00Z",
  "channel": "va"
}
```

**Aturan yang tidak bisa ditawar**

- Client **tidak** mengirim harga. `unitPrice` dan `total` selalu dihitung server
  dari katalog. Ada test yang menjaga hal ini.
- `qty` minimal 1, maksimal 99 per item. Maksimal 50 item per pesanan.
- `menuId` tidak boleh duplikat dalam satu pesanan.
- `channel` harus salah satu dari `va`, `qris`, `ewallet`, `card`. Kosong berarti
  `va`.
- Body dengan field yang tidak dikenal ditolak dengan 400. Ini sengaja supaya
  salah kirim field ketahuan, bukan diam-diam diabaikan.
- Body maksimum 64 KB.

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

| Kode | `error`           | Kapan                                    |
| ---- | ----------------- | ---------------------------------------- |
| 400  | `invalid_order`   | Body tidak valid, `menuId` tidak dikenal |
| 400  | `invalid_body`    | JSON rusak atau ada field asing          |
| 502  | `payment_failed`  | DOKU tidak bisa dihubungi atau menolak   |
| 503  | `orders_disabled` | `DOKU_ENABLED=false`                     |

## 5. GET /v1/orders/{id}

```json
{ "order": { "...": "sama seperti di atas" }, "channel": "va" }
```

Backend mengecek status ke gateway untuk pesanan yang masih `pending`, lalu
menyimpan hasilnya. Status final tidak pernah ditimpa.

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
{ "responseCode": "2000700", "responseMessage": "notification diterima" }
```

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
- **Refund.** Endpoint refund DOKU belum diimplementasikan.
- **Reservasi meeting room.** Halaman `/meeting-room` hanya menampilkan info
  paket dan tombol kontak. Belum ada kalender atau slot.
- **Rate limit.** Belum ada. Endpoint pembayaran perlu dibatasi sebelum live.
- **Pagination.** `/v1/menu` mengembalikan seluruh katalog.
