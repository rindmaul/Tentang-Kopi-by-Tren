package dokunotify

import (
	"encoding/json"
	"net/http"

	"github.com/tentang-kopi/backend/internal/doku"
)

// writeAck mengirim respons notifikasi dalam format DOKU.
//
// DOKU hanya membutuhkan HTTP 200, tapi body berisi response code membantu
// saat menelusuri kegagalan di log kedua pihak.
func writeAck(w http.ResponseWriter, status int, code, message, text string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(doku.Ack{ResponseCode: code, ResponseMessage: message})
}

// decode membaca payload notifikasi tanpa Unmarshal ketat.
//
// DOKU boleh menambah field baru, jadi json.Unmarshal biasa dipakai agar
// field tambahan tidak menggagalkan parsing.
func decode(body []byte, dst any) error {
	return json.Unmarshal(body, dst)
}
