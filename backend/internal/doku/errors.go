package doku

import (
	"fmt"
	"time"
)

// Path endpoint DOKU Direct API non-SNAP.
//
// Nilai ini juga dipakai sebagai Request-Target saat menghitung signature, jadi
// tidak boleh diubah diam-diam. Path SNAP (/snap/v1/...) memakai skema signature
// dan header yang berbeda dan tidak boleh bercampur dengan yang di sini.
const (
	pathCreateVA = "/doku-virtual-account/v2/payment-code"
	pathVAStatus = "/orders/v1/status/"
)

// requestTimeout dibatasi supaya request menggantung tidak menahan goroutine.
const requestTimeout = 15 * time.Second

// maxErrorBody membatasi pembacaan body error.
const maxErrorBody = 4096

// maxResponseBody membatasi pembacaan body sukses supaya respons DOKU
// yang tidak wajar tidak menahan goroutine.
const maxResponseBody = 1 << 20

// Error adalah kegagalan yang dikembalikan DOKU, diringkas untuk log server.
type Error struct {
	StatusCode int
	Message    string
}

func (e *Error) Error() string {
	return fmt.Sprintf("doku %d: %s", e.StatusCode, e.Message)
}

// errorResponse adalah bentuk error minimal dari DOKU.
type errorResponse struct {
	Message  []string `json:"message"`
	Response struct {
		ErrorCode string `json:"error_code"`
	} `json:"response"`
}
