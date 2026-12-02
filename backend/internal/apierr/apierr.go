// Package apierr mendefinisikan satu bentuk error untuk seluruh API.
//
// Kontrak (lihat openapi/openapi.yaml, ErrorEnvelope):
//
//	{ "error": { "code": "...", "message": "...", "fields": [...] }, "requestId": "..." }
//
// Pesan Error() dipakai untuk log; pesan yang dikirim ke klien selalu
// e.Message supaya detail internal tidak bocor.
package apierr

import "net/http"

// Kode error yang stabil dan machine-readable.
const (
	CodeInvalidBody         = "invalid_body"
	CodeUnknownField        = "unknown_field"
	CodeUnauthorized        = "unauthorized"
	CodeCSRFFailed          = "csrf_failed"
	CodeForbidden           = "forbidden"
	CodeNotFound            = "not_found"
	CodeSlotUnavailable     = "slot_unavailable"
	CodeQuoteChanged        = "quote_changed"
	CodeIdempotencyMismatch = "idempotency_mismatch"
	CodeStaleVersion        = "stale_version"
	CodeValidation          = "validation_failed"
	CodeRateLimited         = "rate_limited"
	CodeUnavailable         = "database_unavailable"
	CodePaymentDisabled     = "payment_disabled"
	CodeRetired             = "endpoint_retired"
	CodeInternal            = "internal_error"
)

// Field adalah satu kesalahan validasi pada field request.
type Field struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

// Body adalah isi objek "error".
type Body struct {
	Code    string  `json:"code"`
	Message string  `json:"message"`
	Fields  []Field `json:"fields,omitempty"`
}

// Envelope adalah bentuk respons error lengkap.
type Envelope struct {
	Error     Body   `json:"error"`
	RequestID string `json:"requestId"`
}

// Error membawa status HTTP, kode stabil, dan pesan untuk manusia.
type Error struct {
	Status  int
	Code    string
	Message string
	Fields  []Field
	Cause   error
}

// New membuat error API.
func New(status int, code, message string) *Error {
	return &Error{Status: status, Code: code, Message: message}
}

// WithField menambahkan kesalahan field dan mengembalikan error yang sama
// supaya bisa dirantai.
func (e *Error) WithField(field, message string) *Error {
	e.Fields = append(e.Fields, Field{Field: field, Message: message})
	return e
}

// WithCause menyimpan error asli untuk log tanpa mengirimkannya ke klien.
func (e *Error) WithCause(err error) *Error {
	e.Cause = err
	return e
}

func (e *Error) Error() string { return e.Code + ": " + e.Message }

// Unwrap membuat errors.Is/As bisa mencapai error asli.
func (e *Error) Unwrap() error { return e.Cause }

// EnvelopeFrom mengubah error menjadi envelope siap kirim.
func EnvelopeFrom(err *Error, requestID string) Envelope {
	return Envelope{Error: Body{Code: err.Code, Message: err.Message, Fields: err.Fields}, RequestID: requestID}
}

// Konstruktor umum supaya handler tidak menulis status HTTP berulang.

func BadRequest(code, message string) *Error {
	return New(http.StatusBadRequest, code, message)
}

func Unauthorized(message string) *Error {
	return New(http.StatusUnauthorized, CodeUnauthorized, message)
}

func Forbidden(code, message string) *Error {
	return New(http.StatusForbidden, code, message)
}

func NotFound(message string) *Error {
	return New(http.StatusNotFound, CodeNotFound, message)
}

func Conflict(code, message string) *Error {
	return New(http.StatusConflict, code, message)
}

func Invalid(message string) *Error {
	return New(http.StatusUnprocessableEntity, CodeValidation, message)
}

func RateLimited(message string) *Error {
	return New(http.StatusTooManyRequests, CodeRateLimited, message)
}

func Unavailable(message string) *Error {
	return New(http.StatusServiceUnavailable, CodeUnavailable, message)
}

func Internal(message string) *Error {
	return New(http.StatusInternalServerError, CodeInternal, message)
}

func Gone(code, message string) *Error {
	return New(http.StatusGone, code, message)
}
