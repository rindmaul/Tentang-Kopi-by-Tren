package dokunotify

import (
	"encoding/json"
	"net/http"
)

// writeAck mengirim respons notifikasi dalam format DOKU.
//
// DOKU hanya membutuhkan HTTP 200, tapi body berisi response code membantu saat
// menelusuri kegagalan di log kedua pihak.
//
// Parameter text dihapus: field responseMessage DOKU hanya berisi kode, dan
// pesan untuk manusia tidak boleh bocor ke respons. Detailnya masuk lewat
// OnError.
func writeAck(w http.ResponseWriter, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(ackBody{ResponseCode: code, ResponseMessage: message})
}

// ackBody adalah respons notifikasi yang dibaca DOKU.
type ackBody struct {
	ResponseCode    string `json:"responseCode"`
	ResponseMessage string `json:"responseMessage"`
}

// decode membaca payload notifikasi tanpa Unmarshal ketat.
//
// DOKU boleh menambah field baru, jadi json.Unmarshal biasa dipakai agar field
// tambahan tidak menggagalkan parsing.
func decode(body []byte, dst any) error {
	return json.Unmarshal(body, dst)
}
