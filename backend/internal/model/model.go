// Package model berisi tipe domain dan kontrak API.
//
// Bentuk di sini adalah bentuk yang dikontrak dengan frontend
// (src/content/types.ts dan parser API frontend). Jangan ubah nama field
// tanpa memperbarui FEATURE.md dan handoff.
package model

// MenuItem adalah satu item menu. Harga dalam rupiah bulat, bukan teks.
type MenuItem struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Price       int64    `json:"price"`
	MaxPrice    *int64   `json:"maxPrice,omitempty"`
	Description string   `json:"description,omitempty"`
	Tags        []string `json:"tags,omitempty"`
	Photo       *Photo   `json:"photo,omitempty"`
	CategoryID  string   `json:"categoryId"`
}

// Photo menunjuk ke satu berkas gambar dan tile atlas opsional.
// Tile memakai grid tiga kolom, dihitung ulang di frontend.
type Photo struct {
	Src  string `json:"src"`
	Tile *int   `json:"tile,omitempty"`
}

// MenuCategory adalah satu kategori menu beserta itemnya.
type MenuCategory struct {
	ID          string     `json:"id"`
	Label       string     `json:"label"`
	Description string     `json:"description,omitempty"`
	Items       []MenuItem `json:"items"`
}

// OpeningHours adalah satu baris jam buka.
type OpeningHours struct {
	Day  string `json:"day"`
	Time string `json:"time"`
}

// Site adalah data bisnis untuk blok lokasi.
// WhatsApp dan Maps sengaja nullable sampai pemilik mengisinya.
type Site struct {
	Name      string         `json:"name"`
	Address   string         `json:"address"`
	Instagram string         `json:"instagram"`
	WhatsApp  *string        `json:"whatsapp"`
	Maps      *string        `json:"maps"`
	Hours     []OpeningHours `json:"hours"`
	Featured  []string       `json:"featuredIds"`
}

// MeetingRoom adalah paket sewa ruang yang tampil di /meeting-room.
type MeetingRoom struct {
	PriceIDR    int64    `json:"priceIdr"`
	DurationH   int      `json:"durationHours"`
	Benefits    []string `json:"benefits"`
	IndoorNote  string   `json:"indoorNote"`
	OutdoorNote string   `json:"outdoorNote"`
}

// ErrorBody adalah bentuk error yang dipakai untuk semua endpoint.
type ErrorBody struct {
	Error   string `json:"error"`
	Message string `json:"message"`
}
