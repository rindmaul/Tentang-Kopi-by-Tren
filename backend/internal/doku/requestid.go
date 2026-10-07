package doku

import (
	"crypto/rand"
	"fmt"
)

// NewRequestId menghasilkan id unik untuk header X-Request-Id.
//
// DOKU memakai nilai ini untuk protections against duplicate request, jadi
// harus全新 setiap panggilan. Panjang maksimal 128 karakter.
func NewRequestId() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		// crypto/rand praktis tidak pernah gagal di platform modern, tapi
		// kegagalan tidak boleh membuat proses mati tanpa jejak.
		return fmt.Sprintf("fallback-%d", nowNano())
	}
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}
