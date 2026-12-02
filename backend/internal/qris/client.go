// Package qris adalah adapter DOKU untuk QRIS langsung (SNAP B2B).
//
// Paket ini hanya menerjemahkan protokol: tanda tangan, token, generate, query,
// dan verifikasi notifikasi. Ia tidak tahu apa pun soal reservasi atau harga.
//
// Kontrak yang dipakai (docs.doku.com, Oktober 2026):
//   - token   : POST /authorization/v1/access-token/b2b
//   - generate: POST /snap-adapter/b2b/v1.0/qr/qr-mpm-generate
//   - query   : POST /snap-adapter/b2b/v1.0/qr/qr-mpm-query
//
// Rilis ini hanya boleh memakai host sandbox; config menolak selain itu.
package qris

import (
	"bytes"
	"context"
	"crypto"
	"crypto/hmac"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/sha512"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Path endpoint DOKU.
const (
	TokenPath      = "/authorization/v1/access-token/b2b"
	GeneratePath   = "/snap-adapter/b2b/v1.0/qr/qr-mpm-generate"
	QueryPath      = "/snap-adapter/b2b/v1.0/qr/qr-mpm-query"
	SandboxBaseURL = "https://api-sandbox.doku.com"

	// ServiceCode QRIS untuk query.
	ServiceCode = "47"

	// ChannelID diisi H2H sesuai dokumentasi QRIS.
	ChannelID = "H2H"
)

// Error klasifikasi kegagalan adapter. Pemanggil memutuskan boleh-tidaknya
// percobaan ulang berdasarkan jenis ini, bukan berdasarkan teks pesan.
var (
	// ErrRejected: DOKU menolak secara definitif (4xx / responseCode non-sukses).
	ErrRejected = errors.New("doku menolak permintaan")

	// ErrAmbiguous: hasil tidak diketahui (timeout, koneksi putus, 5xx).
	// Untuk pembuatan QR, jangan pernah membuat invoice kedua.
	ErrAmbiguous = errors.New("hasil permintaan doku tidak diketahui")

	// ErrInvalidResponse: DOKU membalas 200 tetapi isinya tidak lengkap.
	ErrInvalidResponse = errors.New("respons doku tidak valid")

	// ErrToken: kegagalan pada langkah token, sebelum generate benar-benar
	// dikirim. Aman untuk dicoba ulang karena belum ada invoice dibuat.
	ErrToken = errors.New("gagal memperoleh token doku")
)

// Config adalah kredensial dan endpoint adapter.
type Config struct {
	ClientID         string
	SecretKey        string
	MerchantID       string
	TerminalID       string
	BaseURL          string
	NotificationPath string
	PostalCode       string
	PrivateKey       *rsa.PrivateKey
	HTTPClient       *http.Client
	Clock            func() time.Time
}

// Client memegang token dan melakukan panggilan bertanda tangan.
type Client struct {
	cfg  Config
	http *http.Client

	mu         sync.Mutex
	token      string
	tokenUntil time.Time
	refreshing chan struct{}
}

// New memvalidasi konfigurasi dan menyiapkan klien.
func New(cfg Config) (*Client, error) {
	if cfg.ClientID == "" || cfg.SecretKey == "" {
		return nil, errors.New("qris: ClientID dan SecretKey wajib")
	}
	if cfg.MerchantID == "" || cfg.TerminalID == "" {
		return nil, errors.New("qris: MerchantID dan TerminalID wajib")
	}
	if cfg.PrivateKey == nil {
		return nil, errors.New("qris: kunci privat RSA wajib untuk token B2B")
	}
	if err := validateBaseURL(cfg.BaseURL); err != nil {
		return nil, err
	}
	if cfg.Clock == nil {
		cfg.Clock = time.Now
	}
	if cfg.HTTPClient == nil {
		cfg.HTTPClient = &http.Client{Timeout: 10 * time.Second}
	}
	return &Client{cfg: cfg, http: cfg.HTTPClient}, nil
}

func (c *Client) now() time.Time { return c.cfg.Clock() }

// validateBaseURL mengizinkan sandbox DOKU dan loopback (mock pada test), dan
// menolak endpoint produksi secara eksplisit.
func validateBaseURL(raw string) error {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
		return fmt.Errorf("qris: BaseURL tidak valid: %q", raw)
	}
	if u.Scheme == "https" && u.Host == "api-sandbox.doku.com" && (u.Path == "" || u.Path == "/") {
		return nil
	}
	switch u.Hostname() {
	case "127.0.0.1", "localhost", "::1":
		return nil
	}
	return fmt.Errorf("qris: hanya sandbox DOKU yang diizinkan pada rilis ini (dapat %q)", raw)
}

// AccessToken mengembalikan token B2B yang masih berlaku.
//
// Refresh dikolapskan: banyak goroutine yang membutuhkan token bersamaan hanya
// memicu satu permintaan ke DOKU.
func (c *Client) AccessToken(ctx context.Context) (string, error) {
	for {
		c.mu.Lock()
		if c.token != "" && c.now().Before(c.tokenUntil) {
			tok := c.token
			c.mu.Unlock()
			return tok, nil
		}
		if c.refreshing != nil {
			wait := c.refreshing
			c.mu.Unlock()
			select {
			case <-wait:
				continue
			case <-ctx.Done():
				return "", ctx.Err()
			}
		}
		done := make(chan struct{})
		c.refreshing = done
		c.mu.Unlock()

		token, until, err := c.fetchToken(ctx)

		c.mu.Lock()
		if err == nil {
			c.token = token
			c.tokenUntil = until
		}
		c.refreshing = nil
		close(done)
		c.mu.Unlock()

		if err != nil {
			return "", err
		}
		return token, nil
	}
}

type tokenResponse struct {
	ResponseCode    string `json:"responseCode"`
	ResponseMessage string `json:"responseMessage"`
	AccessToken     string `json:"accessToken"`
	TokenType       string `json:"tokenType"`
	ExpiresIn       any    `json:"expiresIn"`
}

func (c *Client) fetchToken(ctx context.Context) (string, time.Time, error) {
	timestamp := c.now().UTC().Format(time.RFC3339)
	body := []byte("{\"grantType\":\"client_credentials\"}")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.cfg.BaseURL+TokenPath, bytes.NewReader(body))
	if err != nil {
		return "", time.Time{}, fmt.Errorf("token request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-CLIENT-KEY", c.cfg.ClientID)
	req.Header.Set("X-TIMESTAMP", timestamp)
	req.Header.Set("X-SIGNATURE", TokenSignature(c.cfg.PrivateKey, c.cfg.ClientID, timestamp))

	res, err := c.http.Do(req)
	if err != nil {
		return "", time.Time{}, fmt.Errorf("%w: %w: token: %v", ErrToken, ErrAmbiguous, err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 64<<10))
	if err != nil {
		return "", time.Time{}, fmt.Errorf("%w: %w: baca token: %v", ErrToken, ErrAmbiguous, err)
	}
	if res.StatusCode >= 500 {
		return "", time.Time{}, fmt.Errorf("%w: %w: token HTTP %d", ErrToken, ErrAmbiguous, res.StatusCode)
	}
	if res.StatusCode != http.StatusOK {
		return "", time.Time{}, fmt.Errorf("%w: %w: token HTTP %d: %s", ErrToken, ErrRejected, res.StatusCode, snippet(raw))
	}

	var tr tokenResponse
	if err := json.Unmarshal(raw, &tr); err != nil {
		return "", time.Time{}, fmt.Errorf("%w: %w: token bukan JSON: %v", ErrToken, ErrInvalidResponse, err)
	}
	if tr.AccessToken == "" {
		return "", time.Time{}, fmt.Errorf("%w: %w: accessToken kosong (code %s)", ErrToken, ErrInvalidResponse, tr.ResponseCode)
	}
	if !strings.HasPrefix(tr.ResponseCode, "200") {
		return "", time.Time{}, fmt.Errorf("%w: %w: token ditolak: %s %s", ErrToken, ErrRejected, tr.ResponseCode, tr.ResponseMessage)
	}

	ttl := parseTTL(tr.ExpiresIn)
	margin := 60 * time.Second
	if ttl < 2*margin {
		margin = ttl / 4
	}
	return tr.AccessToken, c.now().Add(ttl - margin), nil
}

func parseTTL(v any) time.Duration {
	const fallback = 15 * time.Minute
	switch t := v.(type) {
	case string:
		if secs, err := strconv.Atoi(strings.TrimSpace(t)); err == nil && secs > 0 {
			return time.Duration(secs) * time.Second
		}
	case float64:
		if t > 0 {
			return time.Duration(t) * time.Second
		}
	case json.Number:
		if secs, err := t.Int64(); err == nil && secs > 0 {
			return time.Duration(secs) * time.Second
		}
	}
	return fallback
}

// Amount adalah nominal rupiah yang dikirim dengan dua desimal.
type Amount struct {
	Value    int64
	Currency string
}

func (a Amount) wire() map[string]string {
	currency := a.Currency
	if currency == "" {
		currency = "IDR"
	}
	return map[string]string{"value": FormatAmount(a.Value), "currency": currency}
}

// GenerateRequest adalah body qr-mpm-generate.
type GenerateRequest struct {
	PartnerReferenceNo string
	ExternalRequestID  string
	Amount             Amount
	ValidityPeriod     time.Duration
	PostalCode         string
}

type generateResponse struct {
	ResponseCode       string `json:"responseCode"`
	ResponseMessage    string `json:"responseMessage"`
	ReferenceNo        string `json:"referenceNo"`
	PartnerReferenceNo string `json:"partnerReferenceNo"`
	QRContent          string `json:"qrContent"`
	TerminalID         string `json:"terminalId"`
	AdditionalInfo     struct {
		ValidityPeriod string `json:"validityPeriod"`
		PostalCode     string `json:"postalCode"`
		FeeType        string `json:"feeType"`
	} `json:"additionalInfo"`
}

// GenerateResult adalah hasil generate yang sudah divalidasi.
type GenerateResult struct {
	ProviderReference  string
	PartnerReferenceNo string
	QRContent          string
	ExpiresAt          time.Time
	ResponseCode       string
	RawBody            []byte
}

// BuildGenerateRequest menyusun body JSON yang akan dikirim dan ditandatangani.
//
// Dipisah dari Generate supaya pemanggil bisa menyimpan byte exact ini sebelum
// melakukan panggilan jaringan: DOKU mengikat request id ke body yang sama.
func (c *Client) BuildGenerateRequest(req GenerateRequest) ([]byte, error) {
	if req.PartnerReferenceNo == "" || req.ExternalRequestID == "" {
		return nil, errors.New("qris: partnerReferenceNo dan externalRequestID wajib")
	}
	if req.Amount.Value <= 0 {
		return nil, errors.New("qris: nominal harus positif")
	}
	postal := req.PostalCode
	if postal == "" {
		postal = c.cfg.PostalCode
	}
	if postal == "" {
		return nil, errors.New("qris: postalCode wajib diisi konfigurasi merchant")
	}
	validity := req.ValidityPeriod
	if validity <= 0 {
		validity = 15 * time.Minute
	}
	body := map[string]any{
		"partnerReferenceNo": req.PartnerReferenceNo,
		"amount":             req.Amount.wire(),
		"merchantId":         c.cfg.MerchantID,
		"terminalId":         c.cfg.TerminalID,
		"validityPeriod":     c.now().Add(validity).Format(time.RFC3339),
		"additionalInfo": map[string]any{
			"postalCode": postal,
			"feeType":    "1",
		},
	}
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, fmt.Errorf("encode body generate: %w", err)
	}
	return raw, nil
}

// Generate membuat QRIS baru (BuildGenerateRequest lalu GenerateWithBody).
func (c *Client) Generate(ctx context.Context, req GenerateRequest) (GenerateResult, []byte, error) {
	body, err := c.BuildGenerateRequest(req)
	if err != nil {
		return GenerateResult{}, nil, err
	}
	res, err := c.GenerateWithBody(ctx, body, req.ExternalRequestID)
	if err != nil {
		return GenerateResult{}, nil, err
	}
	return res, body, nil
}

// GenerateWithBody mengirim body yang sudah disusun (dan disimpan) sebelumnya.
func (c *Client) GenerateWithBody(ctx context.Context, body []byte, externalRequestID string) (GenerateResult, error) {
	if externalRequestID == "" {
		return GenerateResult{}, errors.New("qris: externalRequestID wajib")
	}
	var reqDoc map[string]any
	if err := json.Unmarshal(body, &reqDoc); err != nil {
		return GenerateResult{}, fmt.Errorf("body generate tidak valid: %w", err)
	}
	partnerRef, _ := reqDoc["partnerReferenceNo"].(string)
	validityRaw, _ := reqDoc["validityPeriod"].(string)

	rawResp, err := c.doRaw(ctx, GeneratePath, externalRequestID, body)
	if err != nil {
		return GenerateResult{}, err
	}
	var gr generateResponse
	if err := json.Unmarshal(rawResp, &gr); err != nil {
		return GenerateResult{}, fmt.Errorf("%w: generate bukan JSON: %v", ErrInvalidResponse, err)
	}
	if !strings.HasPrefix(gr.ResponseCode, "200") {
		return GenerateResult{}, fmt.Errorf("%w: generate %s %s", ErrRejected, gr.ResponseCode, gr.ResponseMessage)
	}
	if gr.ReferenceNo == "" || gr.QRContent == "" {
		return GenerateResult{}, fmt.Errorf("%w: referenceNo/qrContent kosong", ErrInvalidResponse)
	}
	if gr.PartnerReferenceNo != "" && gr.PartnerReferenceNo != partnerRef {
		return GenerateResult{}, fmt.Errorf("%w: partnerReferenceNo tidak cocok", ErrInvalidResponse)
	}
	if gr.TerminalID != "" && gr.TerminalID != c.cfg.TerminalID {
		return GenerateResult{}, fmt.Errorf("%w: terminalId tidak cocok", ErrInvalidResponse)
	}

	expires := c.now().Add(15 * time.Minute)
	if validityRaw != "" {
		if parsed, perr := time.Parse(time.RFC3339, validityRaw); perr == nil {
			expires = parsed
		}
	}
	if gr.AdditionalInfo.ValidityPeriod != "" {
		if parsed, perr := time.Parse(time.RFC3339, gr.AdditionalInfo.ValidityPeriod); perr == nil {
			expires = parsed
		}
	}
	return GenerateResult{
		ProviderReference:  gr.ReferenceNo,
		PartnerReferenceNo: gr.PartnerReferenceNo,
		QRContent:          gr.QRContent,
		ExpiresAt:          expires,
		ResponseCode:       gr.ResponseCode,
		RawBody:            rawResp,
	}, nil
}

// QueryRequest adalah body qr-mpm-query.
type QueryRequest struct {
	OriginalReferenceNo string
	PartnerReferenceNo  string
	ExternalRequestID   string
}

type queryResponse struct {
	ResponseCode               string `json:"responseCode"`
	ResponseMessage            string `json:"responseMessage"`
	OriginalReferenceNo        string `json:"originalReferenceNo"`
	OriginalPartnerReferenceNo string `json:"originalPartnerReferenceNo"`
	LatestTransactionStatus    string `json:"latestTransactionStatus"`
	TransactionStatusDesc      string `json:"transactionStatusDesc"`
	PaidTime                   string `json:"paidTime"`
	Amount                     struct {
		Value    string `json:"value"`
		Currency string `json:"currency"`
	} `json:"amount"`
	AdditionalInfo struct {
		ApprovalCode string `json:"approvalCode"`
	} `json:"additionalInfo"`
}

// QueryResult adalah status pembayaran menurut DOKU.
type QueryResult struct {
	Status            string
	StatusDescription string
	PaidTime          *time.Time
	Amount            int64
	ApprovalCode      string
	ProviderReference string
	RawBody           []byte
}

// Query menanyakan status QRIS berdasarkan referenceNo hasil generate.
func (c *Client) Query(ctx context.Context, req QueryRequest) (QueryResult, error) {
	if req.OriginalReferenceNo == "" || req.PartnerReferenceNo == "" || req.ExternalRequestID == "" {
		return QueryResult{}, errors.New("qris: referenceNo, partnerReferenceNo, dan externalRequestID wajib")
	}
	body := map[string]any{
		"originalReferenceNo":        req.OriginalReferenceNo,
		"originalPartnerReferenceNo": req.PartnerReferenceNo,
		"serviceCode":                ServiceCode,
		"merchantId":                 c.cfg.MerchantID,
	}
	rawResp, err := c.do(ctx, QueryPath, req.ExternalRequestID, body)
	if err != nil {
		return QueryResult{}, err
	}
	var qr queryResponse
	if err := json.Unmarshal(rawResp, &qr); err != nil {
		return QueryResult{}, fmt.Errorf("%w: query bukan JSON: %v", ErrInvalidResponse, err)
	}
	if !strings.HasPrefix(qr.ResponseCode, "200") {
		return QueryResult{}, fmt.Errorf("%w: query %s %s", ErrRejected, qr.ResponseCode, qr.ResponseMessage)
	}
	if qr.LatestTransactionStatus == "" {
		return QueryResult{}, fmt.Errorf("%w: status transaksi kosong", ErrInvalidResponse)
	}

	var paidAt *time.Time
	if qr.PaidTime != "" {
		if t, err := time.Parse(time.RFC3339, qr.PaidTime); err == nil {
			paidAt = &t
		}
	}
	var amount int64
	if qr.Amount.Value != "" {
		parsed, err := ParseAmount(qr.Amount.Value)
		if err != nil {
			return QueryResult{}, fmt.Errorf("%w: nominal query: %v", ErrInvalidResponse, err)
		}
		amount = parsed
	}
	return QueryResult{
		Status:            qr.LatestTransactionStatus,
		StatusDescription: qr.TransactionStatusDesc,
		PaidTime:          paidAt,
		Amount:            amount,
		ApprovalCode:      qr.AdditionalInfo.ApprovalCode,
		ProviderReference: qr.OriginalReferenceNo,
		RawBody:           rawResp,
	}, nil
}

// do menjalankan satu request SNAP bertanda tangan (body di-marshal dulu).
func (c *Client) do(ctx context.Context, path, externalID string, body any) ([]byte, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, fmt.Errorf("encode body: %w", err)
	}
	return c.doRaw(ctx, path, externalID, raw)
}

// doRaw menandatangani byte body apa adanya lalu mengirimnya.
func (c *Client) doRaw(ctx context.Context, path, externalID string, raw []byte) ([]byte, error) {
	token, err := c.AccessToken(ctx)
	if err != nil {
		return nil, err
	}
	timestamp := c.now().UTC().Format(time.RFC3339)
	signature := SnapSignature(c.cfg.SecretKey, http.MethodPost, path, token, raw, timestamp)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.cfg.BaseURL+path, bytes.NewReader(raw))
	if err != nil {
		return nil, fmt.Errorf("request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("X-PARTNER-ID", c.cfg.ClientID)
	req.Header.Set("X-EXTERNAL-ID", externalID)
	req.Header.Set("X-TIMESTAMP", timestamp)
	req.Header.Set("X-SIGNATURE", signature)
	req.Header.Set("CHANNEL-ID", ChannelID)

	res, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrAmbiguous, err)
	}
	defer res.Body.Close()
	rawResp, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("%w: baca respons: %v", ErrAmbiguous, err)
	}
	switch {
	case res.StatusCode >= 500:
		return nil, fmt.Errorf("%w: HTTP %d", ErrAmbiguous, res.StatusCode)
	case res.StatusCode >= 400:
		return nil, fmt.Errorf("%w: HTTP %d: %s", ErrRejected, res.StatusCode, snippet(rawResp))
	case res.StatusCode != http.StatusOK:
		return nil, fmt.Errorf("%w: HTTP tak terduga %d", ErrAmbiguous, res.StatusCode)
	}
	return rawResp, nil
}

// SnapSignature menghitung tanda tangan SNAP:
// base64(HMAC-SHA512(secret, method:path:token:lowerhex(sha256(body)):timestamp)).
func SnapSignature(secret, method, path, token string, body []byte, timestamp string) string {
	sum := sha256.Sum256(body)
	digest := strings.ToLower(hex.EncodeToString(sum[:]))
	stringToSign := method + ":" + path + ":" + token + ":" + digest + ":" + timestamp
	mac := hmac.New(sha512.New, []byte(secret))
	mac.Write([]byte(stringToSign))
	return base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

// TokenSignature menghitung tanda tangan permintaan token:
// base64(RSA-SHA256(privateKey, clientID + "|" + timestamp)).
func TokenSignature(key *rsa.PrivateKey, clientID, timestamp string) string {
	sum := sha256.Sum256([]byte(clientID + "|" + timestamp))
	sig, err := rsa.SignPKCS1v15(rand.Reader, key, crypto.SHA256, sum[:])
	if err != nil {
		return ""
	}
	return base64.StdEncoding.EncodeToString(sig)
}

func snippet(raw []byte) string {
	s := strings.TrimSpace(string(raw))
	if len(s) > 200 {
		return s[:200]
	}
	return s
}
