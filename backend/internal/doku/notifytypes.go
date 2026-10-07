package doku

// StatusResponse adalah respons Check Status SNAP.
type StatusResponse struct {
	ResponseCode    string      `json:"responseCode"`
	ResponseMessage string      `json:"responseMessage"`
	Data            *StatusData `json:"data"`
}

// StatusData adalah pembungkus data pada respons check status.
type StatusData struct {
	Order       *StatusOrder       `json:"order"`
	VA          *VirtualAccount    `json:"virtualAccountData"`
	Transaction *TransactionStatus `json:"transaction"`
}

// StatusOrder adalah order pada respons check status.
type StatusOrder struct {
	InvoiceNumber string `json:"invoice_number"`
	Amount        string `json:"amount"`
}

// VirtualAccount adalah data virtual account pada check status.
type VirtualAccount struct {
	PaymentFlagReason struct {
		English   string `json:"english"`
		Indonesia string `json:"indonesia"`
	} `json:"paymentFlagReason"`
	VirtualAccountNo string `json:"virtualAccountNo"`
	PaidAmount       Amount `json:"paidAmount"`
}

// TransactionStatus adalah status transaksi terakhir.
type TransactionStatus struct {
	Status       string `json:"status"`
	StatusDesc   string `json:"transactionStatusDesc"`
	OriginalCode string `json:"originalResponseCode"`
}

// Amount adalah nilai uang berformat dua desimal dari DOKU.
type Amount struct {
	Value    string `json:"value"`
	Currency string `json:"currency"`
}

// Notification adalah payload notifikasi pembayaran DOKU.
// Field tidak dimarshal ketat: DOKU boleh menambah field baru.
type Notification struct {
	Order struct {
		ID     string `json:"id"`
		Amount string `json:"amount"`
		Status string `json:"status"`
	} `json:"order"`
	Payment struct {
		Type    string `json:"type"`
		Status  string `json:"status"`
		Date    string `json:"date"`
		Channel string `json:"channel"`
	} `json:"payment"`
	AdditionalInfo struct {
		Channel   string `json:"channel"`
		PaymentID string `json:"payment_id"`
	} `json:"additional_info"`
}

// Ack adalah balasan notifikasi. DOKU hanya butuh HTTP 200, body opsional.
type Ack struct {
	ResponseCode    string `json:"responseCode"`
	ResponseMessage string `json:"responseMessage"`
}

// Kode status transaksi DOKU.
const (
	DokuStatusSuccess = "00"
	DokuStatusPending = "03"
	DokuStatusFailed  = "06"
)
