package httpapi

import (
	"net/http"

	"github.com/tentang-kopi/backend/internal/apierr"
	"github.com/tentang-kopi/backend/internal/catalog"
)

// Health dipakai load balancer dan uptime check. Tidak menyentuh database.
func (h *Handler) Health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Menu melayani GET /v1/menu dengan filter category dan q.
//
// Query tidak wajib. Frontend yang memutuskan filter, backend hanya menyediakan sumber.
func (h *Handler) Menu(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	menu, err := h.Catalog.Menu(r.Context())
	if err != nil {
		h.log().Error("baca menu", "error", err)
		writeError(w, r, http.StatusServiceUnavailable, apierr.CodeUnavailable, "menu sedang tidak tersedia")
		return
	}
	result := catalog.Search(menu, q.Get("category"), q.Get("q"))
	count := 0
	for _, c := range result {
		count += len(c.Items)
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"categories": result,
		"count":      count,
	})
}

// Site melayani GET /v1/site untuk blok lokasi di frontend.
func (h *Handler) Site(w http.ResponseWriter, r *http.Request) {
	site, err := h.Catalog.Site(r.Context())
	if err != nil {
		h.log().Error("baca site", "error", err)
		writeError(w, r, http.StatusInternalServerError, "site_unavailable", "data lokasi tidak dapat dibaca")
		return
	}
	writeJSON(w, http.StatusOK, site)
}
