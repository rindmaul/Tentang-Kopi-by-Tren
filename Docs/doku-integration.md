# Integrasi DOKU

Status: template siap pakai, belum diuji terhadap sandbox DOKU sungguhan.
Kode ada di `backend/internal/doku/`.

Dokumen ini dirangkum dari dokumentasi resmi DOKU:

- [Signature component from request header](https://developers.doku.com/get-started-with-doku-api/signature-component/non-snap/signature-component-from-request-header)
- [Symmetric signature (SNAP)](https://developers.doku.com/get-started-with-doku-api/signature-component/snap/symmetric-signature)
- [Check status API — SNAP](https://developers.doku.com/get-started-with-doku-api/check-status-api/snap)
- [Notification](https://developers.doku.com/get-started-with-doku-api/notification)
- [SNAP integration guide](https://developers.doku.com/accept-payments/direct-api/snap)

---

## 1. Dua skema signature, jangan dicampur

DOKU punya lebih dari satu skema signature. Template ini memakai skema berbasis
header:

```text
Client-Id + Request-Id + Request-Timestamp + Request-Target + Digest
```

Skema lain yang memakai access token B2B punya bentuk berbeda
(`HTTPMethod:EndpointUrl:AccessToken:HexSHA256(Timestamp)`) dan **tidak boleh
dicampur**. Kalau pembayaran ditolak dengan alasan signature, periksa dulu
skema mana yang akun DOKU kamu pakai.

## 2. Komponen signature

| Komponen            | Nilai                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `Client-Id`         | Client ID dari DOKU Dashboard                                                                      |
| `Request-Id`        | UUID baru untuk tiap request, maksimal 128 karakter                                                |
| `Request-Timestamp` | Waktu UTC format RFC3339, sama dengan header `X-Timestamp`                                         |
| `Request-Target`    | Path endpoint. Saat notifikasi: path milik **merchant**, bukan path DOKU                           |
| `Digest`            | base64 dari SHA-256 atas body JSON yang sudah diminifikasi. Body kosong menghasilkan string kosong |

String yang ditandatangani, satu komponen per baris, **tanpa baris baru di
akhir**:

```text
Client-Id:MCH-0001-10791114622547
Request-Id:cc682442-6c22-493e-8121-b9ef6b3fa728
Request-Timestamp:2020-08-11T08:45:42Z
Request-Target:/snap/v1/va/payment-code
Digest:5WIYK2TJg6iiZ0d5v4IXSR0EkYEkYOezJIma3Ufli5s=
```

Signature:

```text
HMACSHA256=<base64(HMAC-SHA256(secretKey, stringToSign))>
```

Implementasi: `internal/doku/tosign.go` dan `internal/doku/signature.go`.

`DOKU_SIGNATURE_SEPARATOR=concat` menyatukan komponen tanpa baris baru. Mode ini
hanya untuk klien lama yang memakai format tersebut; default `newline`.

## 3. Create invoice

```text
POST https://api-sandbox.doku.com/snap/v1/va/payment-code
```

Request:

```json
{
  "order": {
    "id": "INV-20261007120000",
    "amount": 35000,
    "items": [{ "name": "Americano", "quantity": 2 }],
    "customer": { "first_name": "Rani", "email": "rani@example.com" }
  }
}
```

Response yang dipakai: `redirect_url` dan `additional_info.expire_date`.

Nominal dikirim sebagai **bilangan bulat rupiah**. DOKU menambahkan desimal
sendiri di respons (`"35000.00"`), jadi jangan mengirim string.

Production: `https://api.doku.com`.

## 4. Check status

```text
POST https://api-sandbox.doku.com/orders/v1.0/transfer-va/status
```

```json
{ "order": { "invoice_number": "INV-20261007120000" } }
```

DOKU_bank sarankannya memanggil endpoint ini sekitar 60 detik setelah
pembayaran selesai. Implementasi saat ini memanggilnya sinkron saat
`GET /v1/orders/{id}`. Kalau volume tinggi, ganti dengan job terjadwal.

Kode status transaksi:

| Kode | Arti      |
| ---- | --------- |
| `00` | sukses    |
| `01` | initiate  |
| `02` | paying    |
| `03` | pending   |
| `04` | refunded  |
| `05` | canceled  |
| `06` | failed    |
| `07` | not found |

Pemetaan ke status internal ada di `internal/doku/gateway.go` (`FromDokuStatus`)
dan punya test.

## 5. Notification URL

Daftarkan di DOKU Dashboard:

```text
https://<backend-anda>/v1/payments/doku/notification
```

Payload notifikasi (VA, e-wallet, paylater):

```json
{
  "order": { "id": "INV-...", "amount": "35000.00", "status": "Paid" },
  "payment": { "type": "Bank Transfer", "status": "Settled", "date": "..." }
}
```

Aturan yang sudah diterapkan di `internal/dokunotify/`:

1. **Baca body sekali.** Digest dihitung atas byte persis yang dikirim DOKU. Kalau
   body di-unmarshal dulu lalu di-marshal ulang, signature tidak akan cocok.
2. **Verifikasi signature dulu**, baru parse. Urutan dibalik berarti notifikasi
   palsu bisa mengubah status order.
3. **Parsing tidak ketat.** DOKU menyatakan field baru bisa ditambahkan kapan
   saja, jadi pakai `json.Unmarshal` biasa.
4. **Idempoten.** Notifikasi ulang untuk pesanan yang sudah `paid` diabaikan.
5. **Balas 200 cepat.** Pemrosesan berat sebaiknya dilakukan setelah membalas.

## 6. Environment

```bash
DOKU_ENABLED=true
DOKU_CLIENT_ID=...
DOKU_SECRET_KEY=...
DOKU_BASE_URL=https://api-sandbox.doku.com
DOKU_SIGNATURE_SEPARATOR=newline
```

`DOKU_ENABLED=true` tanpa kredensial akan membuat proses berhenti saat start,
bukan saat request pertama. Itu disengaja.

Secret key **tidak boleh** masuk ke repo, frontend, atau log. Kalau bocor,
segera rotasi di DOKU Dashboard.

## 7. ListaPeriksa sebelum produksi

- [ ] Kredensial sandbox dicoba dan pembayaran berhasil
- [ ] Notification diterima dan signature cocok
- [ ] Notifikasi dengan signature salah ditolak
- [ ] Nominal tidak bisa dimanipulasi dari sisi client
- [ ] `X-Request-Id` selalu unik
- [ ] Timeout dan retry dibahas
- [ ] Rate limit pada `POST /v1/orders`
- [ ] Secret key tidak ada di log dan tidak ada di bundle frontend
- [ ] Beralih ke `DOKU_BASE_URL=https://api.doku.com`

DOKU menyediakan Postman collection resmi untuk mencoba endpoint secara manual:
[Postman Collection](https://developers.doku.com/developer-kit/postman-collection).

Ada juga plugin generator klien resmi untuk Claude Code dan Cursor:
[AI Agent Toolkit](https://developers.doku.com/developer-kit/ai-agent-toolkit).
Berguna kalau nanti mereka menambah endpoint yang belum ada di template ini.

## 8. TODO sebelum dianggap selesai

- [ ] Uji nyata ke sandbox DOKU. Template ini belum pernah dipanggil ke API
      sungguhan, jadi bentuk field respons bisa berbeda.
- [ ] Konfirmasi channel mana yang akan dipakai: virtual account, QRIS, atau
      e-wallet. Saat ini kodenya baru terisi penuh untuk virtual account;
      QRIS dan e-wallet baru punya konstanta path yang sama.
- [ ] Endpoint refund DOKU belum ada.
- [ ] Verifikasi `DOKU_SIGNATURE_SEPARATOR` dengan akun yang sebenarnya. Kalau
      signature ditolak padahal semua komponen sudah benar, coba mode `concat`.
