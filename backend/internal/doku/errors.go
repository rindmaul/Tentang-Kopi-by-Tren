package doku

import (
	"fmt"
	"time"
)

// Path endpoint DOKU. Nilai ini juga dipakai sebagai Request-Target saat
// menghitung signature, jadi tidak boleh diubah diam-diam.
const (
	pathCreateVA = "/snap/v1/va/payment-code"
	pathVAStatus = "/orders/v1.0/transfer-va/status"
)

// requestTimeout dibatasi supaya request menggantung tidak menahan goroutine.
const requestTimeout = 15 * time.Second

// maxErrorBody membatasi pembacaan body error.
const maxErrorBody = 4096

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
