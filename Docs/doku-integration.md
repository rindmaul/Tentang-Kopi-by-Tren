# Integrasi DOKU

> **Catatan 24 Desember 2026:** dokumen ini menjelaskan integrasi legacy `/v1/orders` (VA/DOKU Wallet). Pembayaran reservasi kini memakai **DOKU Checkout QRIS-only**; lihat `Docs/doku-checkout.md` dan `Docs/adr/0001-doku-checkout-qris.md`.

Status: memakai **DOKU Direct API non-SNAP** untuk channel **virtual account** (legacy).
Kode ada di `backend/internal/doku/`.

Dokumen ini dirangkum dari dokumentasi resmi DOKU:

- [Signature component from request header (non-SNAP)](https://developers.doku.com/get-started-with-doku-api/signature-component/non-snap/signature-component-from-request-header)
- [Check status API — non-SNAP](https://developers.doku.com/get-started-with-doku-api/check-status-api/non-snap)
- [Notification](https://developers.doku.com/get-started-with-doku-api/notification)

---

## 1. Produk mana yang dipakai, dan kenapa

DOKU punya beberapa produk dengan kontrak berbeda. Kode di sini hanya untuk
satu kombinasi:

|Dimensi | Yang dipakai |
| --- | --- |
| API | Direct API non-SNAP |
| Channel | Virtual Account (DOKU VA) |
| Auth | `Client-Id` + `Secret-Key` lewat header + HMAC |

**SNAP tidak dipakai.** SNAP memakai access token B2B, header
`X-TIMESTAMP`/`X-SIGNATURE`/`X-PARTNER-ID`, signature HMAC-SHA512, dan path
`/snap/v1/...`. Signature, header, dan path di dokumen ini **tidak boleh
ditukar** dengan SNAP. Kalau nanti produk DOKU diganti ke SNAP, seluruh
`internal/doku/` harus ditulis ulang, bukan ditambal.

Kanal lain (QRIS, e-wallet, card, convenience store) juga punya endpoint dan
payload sendiri. Backend saat ini **menolak** channel selain `va` daripada
mengirim semua ke endpoint VA.

## 2. Komponen signature

| Komponen            | Nilai                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `Client-Id`         | Client ID dari DOKU Dashboard                                                                      |
| `Request-Id`        | UUID baru untuk tiap request, maksimal 128 karakter                                                |
| `Request-Timestamp` | Waktu UTC format RFC3339, sama dengan header `Request-Timestamp`                                    |
| `Request-Target`    | Path endpoint. Saat notifikasi: path milik **merchant**, bukan path DOKU                           |
| `Digest`            | base64 dari SHA-256 atas body JSON yang sudah diminifikasi. Body kosong menghasilkan string kosong |

String yang ditandatangani, satu komponen per baris, **tanpa baris baru di
akhir**:

```text
Client-Id:MCH-0001-10791114622547
Request-Id:cc682442-6c22-493e-8121-b9ef6b3fa728
Request-Timestamp:2020-08-11T08:45:42Z
Request-Target:/doku-virtual-account/v2/payment-code
Digest:5WIYK2TJg6iiZ0d5v4IXSR0EkYEKYOezJIma3Ufli5s=
```

Signature:

```text
HMACSHA256=<base64(HMAC-SHA256(secretKey, stringToSign))>
```

Header yang dikirim ke DOKU: `Client-Id`, `Request-Id`, `Request-Timestamp`,
`Signature`, dan `Digest` (khusus POST). Header tidak berawalan `X-`. Header
SNAP seperti `X-SIGNATURE` **tidak boleh** ikut terkirim.

Implementasi: `internal/doku/tosign.go` dan `internal/doku/signature.go`.
Contract test: `internal/doku/contract_test.go`.

`DOKU_SIGNATURE_SEPARATOR=concat` menyatukan komponen tanpa baris baru. Mode ini
hanya untuk klien lama; default `newline`.

## 3. Create payment code

```text
POST https://api-sandbox.doku.com/doku-virtual-account/v2/payment-code
```

Request:

```json
{
  "order": {
    "invoice_number": "20261007-3a3919a01",
    "amount": 35000
  },
  "virtual_account_info": {
    "expired_time": 1440,
    "reusable_status": false,
    "info1": "Tentang Kopi by TREN"
  },
  "customer": { "name": "Rani", "email": "rani@example.com" }
}
```

Dua hal yang mudah salah dan sudah dijaga test:

- **`expired_time` dalam menit, bukan jam.** 24 jam = 1440. Salah satuan membuat
  VA berlaku 60x lebih lama atau lebih singkat.
- **Body tidak boleh punya `id`, `items`, atau `payment`.** Field itu milik
  halaman pembayaran dan tidak diterima DOKU VA.

Response yang dipakai: `redirect_url`. Respons tanpa `redirect_url` dianggap
gagal: tidak ada halaman pembayaran untuk diarahkan.

Nominal dikirim sebagai **bilangan bulat rupiah**. DOKU menambahkan desimal
sendiri di respons (`35000.00`), jadi jangan mengirim string.

Production: `https://api.doku.com`.

## 4. Check status

```text
GET https://api-sandbox.doku.com/orders/v1/status/{invoice_number}
```

Endpoint ini **GET** dengan invoice di path. Bukan POST dengan body, dan bukan
`/orders/v1.0/transfer-va/status` yang ada di adaptor lama. GET tidak mengirim
`Digest`; signature tetap dihitung tanpa komponen Digest.

Respons memakai skema yang sama dengan notifikasi:

```json
{
  "service": { "id": "VIRTUAL_ACCOUNT" },
  "acquirer": { "id": "BCA" },
  "channel": { "id": "VIRTUAL_ACCOUNT_BCA" },
  "transaction": {
    "status": "SUCCESS",
    "date": "2021-01-27T03:24:23Z",
    "original_request_id": "15022aab-444f-4b04-afa8-ddfce89432ec"
  },
  "order": { "invoice_number": "INV-20210124-0001", "amount": 150000 },
  "virtual_account_info": { "virtual_account_number": "1900600000000046" }
}
```

DOKU sarankannya memanggil endpoint ini sekitar 60 detik setelah pembayaran
selesai. Implementasi memanggilnya sinkron saat `GET /v1/orders/{id}`. Kalau
volume tinggi, ganti dengan job terjadwal.

### Status transaksi

`transaction.status` berisi **kata**, bukan kode numerik:

| Nilai      | Final | Dipetakan ke |
| ---------- | ----- | ------------ |
| `PENDING`  | tidak | `pending`  |
| `SUCCESS`  | ya    | `paid`     |
| `FAILED`   | tidak | `failed`   |
| `EXPIRED`  | ya    | `expired`  |
| `REFUNDED` | ya    | `refunded` |
| `TIMEOUT`  | tidak | `pending`  |
| `REDIRECT` | tidak | `pending`  |

Kode numerik `00`–`07` milik skema lain dan **tidak** dipakai di sini.
`TIMEOUT` dan `REDIRECT` belum final, jadi dipetakan ke `pending` supaya
polling berikutnya masih punya jalan ke status akhir.

Pemetaan: `FromDokuStatus` di `internal/doku/gateway.go`, dipakai juga oleh
webhook supaya polling dan notifikasi tidak bisa menghasilkan status berbeda.

## 5. Notification URL

Daftarkan di DOKU Dashboard:

```text
https://<backend-anda>/v1/payments/doku/notification
```

Header dari DOKU: `Request-Id`, `Request-Timestamp`, `Signature`.

Payload (VA, bentuk sama dengan check status):

```json
{
  "order": { "invoice_number": "20261007-3a3919a01", "amount": 35000 },
  "transaction": {
    "status": "SUCCESS",
    "date": "2021-01-27T03:24:23Z",
    "original_request_id": "..."
  },
  "service": { "id": "VIRTUAL_ACCOUNT" },
  "acquirer": { "id": "BCA" },
  "channel": { "id": "VIRTUAL_ACCOUNT_BCA" }
}
```

Field identitasnya `order.invoice_number`, **bukan** `order.id`. Notifikasi tidak
membawa id internal yang kita buat sendiri, jadi pencarian order memakai
`Store.GetByInvoice`.

### Aturan yang sudah diterapkan di `internal/dokunotify/`

1. **Baca body sekali.** Digest dihitung atas byte persis yang dikirim DOKU.
2. **Verifikasi signature dulu**, baru parse. Urutan dibalik berarti notifikasi
   palsu bisa mengubah status order.
3. **Parsing tidak ketat.** DOKU menyatakan field baru bisa ditambahkan kapan
   saja, jadi `json.Unmarshal` biasa dipakai.
4. **Idempoten.** Notifikasi ulang untuk pesanan yang sudah `paid` diabaikan.
5. **Tidak membalas 200 kalau order tidak ditemukan.** DOKU berhenti mencoba
   ulang setelah menerima 2xx, jadi membalas sukses untuk order yang tidak ada
   membuang pembayaran tanpa jejak. Jawaban 503 + `5000700` supaya DOKU retry.
6. **Nominal diperiksa sebelum status jadi paid.** DOKU mengirim `order.amount`
   dan nilainya harus sama dengan total pesanan. Tidak sama → pesanan tetap
   `pending` dan dilaporkan lewat `OnError` untuk ditangani manusia.
7. **Nominal diterima dalam dua format.** DOKU mengirim angka (`150000`) di
   sebagian channel dan string dengan desimal (`"150000.00"`) di channel lain.
   Keduanya harus diterima, kalau tidak satu payload yang sah gagal parse dan
   order menggantung selamanya.

## 6. Masa berlaku

`ORDER_EXPIRY_HOUR` (default 24) diteruskan ke service order dan ke gateway.
Gateway mengirimkannya sebagai `virtual_account_info.expired_time` dalam menit.

DOKU mengembalikan masa berlaku yang benar-benar dipakai lewat
`virtual_account_info.expired_date` dengan format `yyyyMMddHHmmss` dalam zona
**WIB (UTC+7)**, bukan UTC. `VirtualAccountStatus.ExpiresAt()` mengonversinya
ke RFC3339 UTC. Ada test yang mengunci konversi ini: salah zona membuat masa
berlaku bergeser tujuh jam.

## 7. Environment

```bash
DOKU_ENABLED=true
DOKU_CLIENT_ID=...
DOKU_SECRET_KEY=...
DOKU_BASE_URL=https://api-sandbox.doku.com
DOKU_SIGNATURE_SEPARATOR=newline
ORDER_EXPIRY_HOUR=24
```

`DOKU_ENABLED=true` tanpa kredensial akan membuat proses berhenti saat start,
bukan saat request pertama. Itu disengaja.

Secret key **tidak boleh** masuk ke repo, frontend, atau log. Kalau bocor,
segera rotasi di DOKU Dashboard.

## 8. Lista periksa sebelum produksi

- [ ] Kredensial sandbox dicoba dan pembayaran berhasil
- [ ] Notification diterima dan signature cocok
- [ ] Notifikasi dengan signature salah ditolak
- [ ] Nominal tidak bisa dimanipulasi dari sisi client
- [ ] `Request-Id` selalu unik
- [ ] Timeout dan retry dibahas
- [ ] Rate limit pada `POST /v1/orders`
- [ ] Secret key tidak ada di log dan tidak ada di bundle frontend
- [ ] Beralih ke `DOKU_BASE_URL=https://api.doku.com`

DOKU menyediakan Postman collection resmi untuk mencoba endpoint secara manual:
[Postman Collection](https://developers.doku.com/developer-kit/postman-collection).

## 9. TODO sebelum dianggap selesai

- [ ] **Uji nyata ke sandbox DOKU.** Semua contract test memakai server tiruan
      dan fixture yang disalin dari dokumentasi. Bentuk field respons dari
      server sungguhan harus diverifikasi minimal satu kali: create → bayar →
      notifikasi → status `paid`.
- [ ] **Order disimpan di RAM.** Data hilang saat restart dan tidak dibagi antar
      instance. Ganti dengan database plus unique constraint pada `id` dan
      `invoice_number`, plus idempotency key.
- [ ] **Rate limit** pada `POST /v1/orders` dan endpoint notifikasi.
- [ ] **Timeout refresh status.** Sekarang polling DOKU berjalan sinkron di
      `GET /v1/orders/{id}`; DOKU menyarankan jeda 60 detik sebelum memanggil.
- [ ] Endpoint refund DOKU belum ada.
- [ ] Channel selain `va` (QRIS, e-wallet, card) belum ada adapternya.