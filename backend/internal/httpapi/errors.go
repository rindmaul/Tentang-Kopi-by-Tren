package httpapi

import (
	"net/http"

	"github.com/tentang-kopi/backend/internal/apierr"
)

// writeError menulis satu-satunya bentuk error API: envelope dengan
// error.code, error.message, opsional error.fields, dan requestId.
func writeError(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	writeAPIError(w, r, apierr.New(status, code, message))
}

// writeAPIError menulis apierr.Error beserta field validasinya.
func writeAPIError(w http.ResponseWriter, r *http.Request, err *apierr.Error) {
	writeJSON(w, err.Status, apierr.EnvelopeFrom(err, RequestID(r.Context())))
}
