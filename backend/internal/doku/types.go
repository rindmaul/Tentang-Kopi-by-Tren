package doku

// PaymentRequest adalah body create invoice SNAP.
type PaymentRequest struct {
	Order Order `json:"order"`
	// Payment opsional. Biarkan kosong agar DOKU menampilkan seluruh channel
	// yang diaktifkan di back office.
	Payment *PaymentSettings `json:"payment,omitempty"`
}

// Order adalah order pada body DOKU.
type Order struct {
	ID       string    `json:"id"`
	Amount   int64     `json:"amount"`
	Items    []Item    `json:"items,omitempty"`
	Customer *Customer `json:"customer,omitempty"`
}

// Item adalah satu baris item pada invoice.
type Item struct {
	ID       string `json:"id,omitempty"`
	Name     string `json:"name"`
	Price    int64  `json:"price,omitempty"`
	Quantity int    `json:"quantity"`
}

// Customer adalah data brief untuk halaman pembayaran DOKU.
type Customer struct {
	FirstName string `json:"first_name,omitempty"`
	Email     string `json:"email,omitempty"`
	Phone     string `json:"phone,omitempty"`
}

// PaymentSettings mengatur perilaku halaman pembayaran.
type PaymentSettings struct {
	PaymentDueDate     int      `json:"payment_due_date,omitempty"`
	PaymentMethodTypes []string `json:"payment_method_types,omitempty"`
}

// PaymentResponse adalah respons create invoice SNAP.
type PaymentResponse struct {
	RedirectURL string `json:"redirect_url"`
	Token       string `json:"token"`
	// ResponseCode dan ResponseMessage hanya terisi pada sebagian respons DOKU.
	ResponseCode    string `json:"response_code,omitempty"`
	ResponseMessage string `json:"response_message,omitempty"`
	AdditionalInfo  *struct {
		ExpireDate     string `json:"expire_date,omitempty"`
		ExpireDuration int    `json:"expire_duration,omitempty"`
	} `json:"additional_info,omitempty"`
}
