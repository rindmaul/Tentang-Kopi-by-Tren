package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"net/http/cookiejar"
	"sort"
	"sync"
	"time"
)

var jakarta = time.FixedZone("WIB", 7*3600)

type client struct {
	base          string
	http          *http.Client
	csrf          string
	reservationID string
	quoteID       string
	idem          string
	customer      map[string]any
}

type sample struct {
	op  string
	dur time.Duration
}

type summary struct {
	Base               string
	RPS                int
	Duration           time.Duration
	Clients            int
	Sent               int
	Dropped            int
	Errors             int
	ServerErrors       int
	P50, P95, P99, Max time.Duration
	Ops                map[string]opStat
}

type opStat struct {
	Count  int
	Errors int
	P50    time.Duration
	P95    time.Duration
	P99    time.Duration
	Max    time.Duration
}

func (s summary) passesGate() bool {
	if s.Sent == 0 || s.Errors > 0 {
		return false
	}
	if s.P99 > 350*time.Millisecond || s.Max > 500*time.Millisecond {
		return false
	}
	// Unexpected 5xx harus di bawah 0,1%.
	return s.ServerErrors*1000 <= s.Sent
}

func printSummary(s summary) {
	fmt.Printf("base=%s rps=%d durasi=%s klien=%d\n", s.Base, s.RPS, s.Duration, s.Clients)
	fmt.Printf("terukur=%d drop=%d error=%d (5xx=%d)\n", s.Sent, s.Dropped, s.Errors, s.ServerErrors)
	fmt.Printf("latensi p50=%s p95=%s p99=%s max=%s\n", s.P50, s.P95, s.P99, s.Max)
	fmt.Println("per operasi:")
	for _, name := range []string{"menu", "site", "config", "availability", "quote", "reservation", "replay", "health"} {
		if st, ok := s.Ops[name]; ok {
			fmt.Printf("  %-12s n=%-5d err=%-3d p95=%s p99=%s max=%s\n",
				name, st.Count, st.Errors, st.P95, st.P99, st.Max)
		}
	}
}

func runLoad(base string, rps int, duration time.Duration, clients int) (summary, error) {
	if rps <= 0 || clients <= 0 {
		return summary{}, fmt.Errorf("rps dan clients harus > 0")
	}
	setupCtx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	pool := make([]*client, 0, clients)
	for i := 0; i < clients; i++ {
		c, err := setupClient(setupCtx, base, i)
		if err != nil {
			return summary{}, fmt.Errorf("setup klien %d: %w", i, err)
		}
		pool = append(pool, c)
	}

	var (
		mu        sync.Mutex
		samples   []sample
		errors    int
		server5xx int
		perOp     = map[string][]time.Duration{}
		perOpErr  = map[string]int{}
	)

	jobs := make(chan *client, clients*2)
	var wg sync.WaitGroup
	for i := 0; i < clients; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for c := range jobs {
				name, status, dur, err := exercise(c)
				mu.Lock()
				samples = append(samples, sample{op: name, dur: dur})
				perOp[name] = append(perOp[name], dur)
				bad := err != nil || status < 200 || status >= 400
				if bad {
					errors++
					perOpErr[name]++
				}
				if status >= 500 {
					server5xx++
				}
				mu.Unlock()
			}
		}()
	}

	interval := time.Second / time.Duration(rps)
	if interval < time.Millisecond {
		interval = time.Millisecond
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	deadline := time.Now().Add(duration)
	dropped := 0
	next := 0
	for time.Now().Before(deadline) {
		select {
		case jobs <- pool[next%len(pool)]:
			next++
		default:
			dropped++
		}
		<-ticker.C
	}
	close(jobs)
	wg.Wait()

	if len(samples) == 0 {
		return summary{}, fmt.Errorf("tidak ada request terukur")
	}
	all := make([]time.Duration, 0, len(samples))
	for _, s := range samples {
		all = append(all, s.dur)
	}
	s := summary{
		Base: base, RPS: rps, Duration: duration, Clients: clients,
		Sent: len(samples), Dropped: dropped, Errors: errors, ServerErrors: server5xx,
		P50: percentile(all, 50), P95: percentile(all, 95), P99: percentile(all, 99),
		Max: maxDur(all), Ops: map[string]opStat{},
	}
	for name, durs := range perOp {
		s.Ops[name] = opStat{
			Count: len(durs), Errors: perOpErr[name],
			P50: percentile(durs, 50), P95: percentile(durs, 95),
			P99: percentile(durs, 99), Max: maxDur(durs),
		}
	}
	return s, nil
}

// setupClient membuat sesi tamu dan satu reservasi milik klien untuk polling
// dan idempotent replay. Setup tidak diukur.
func setupClient(ctx context.Context, base string, index int) (*client, error) {
	jar, err := cookiejar.New(nil)
	if err != nil {
		return nil, err
	}
	c := &client{
		base: base,
		http: &http.Client{Jar: jar, Timeout: 10 * time.Second},
		customer: map[string]any{
			"name": fmt.Sprintf("Beban %d", index), "email": fmt.Sprintf("beban%d@example.com", index),
			"phone": "+6281234567890",
		},
		idem: "",
	}

	status, body, _, err := c.do(ctx, http.MethodPost, "/v1/guest-session", nil, "", "")
	if err != nil || status != 200 {
		return nil, fmt.Errorf("guest-session status %d err %v", status, err)
	}
	var session struct {
		CSRF string `json:"csrfToken"`
	}
	if err := json.Unmarshal(body, &session); err != nil {
		return nil, err
	}
	c.csrf = session.CSRF

	// Cari slot yang benar-benar kosong; data uji lama bisa menempati sebagian
	// jam, jadi coba beberapa tanggal sebelum menyerah.
	// Slot unik: jam berbeda per kelompok, hari berbeda per anggota kelompok.
	// Retry menggeser hari sehingga tidak merebut slot klien lain.
	hour := 10 + 2*(index%4)
	for attempt := 0; attempt < 12; attempt++ {
		day := 31 + index/4 + attempt
		if day > 60 {
			day = 31 + (day-31)%30
		}
		date := time.Now().In(jakarta).AddDate(0, 0, day).Format("2006-01-02")
		quoteBody := map[string]any{
			"date": date, "startHour": hour, "roomPreference": "indoor", "guestCount": 6,
			"tableLayout": "Boardroom", "purpose": "Rapat / meeting",
			"customer": c.customer, "platterQuantity": 0,
			"drinks": []map[string]any{{"itemId": "kopi-dingin-americano", "quantity": 5}},
			"extras": []map[string]any{},
		}
		raw, _ := json.Marshal(quoteBody)
		status, body, _, err = c.do(ctx, http.MethodPost, "/v1/reservation-quotes", raw, c.csrf, "")
		if err != nil || status != 200 {
			return nil, fmt.Errorf("quote status %d err %v body %s", status, err, snippet(body))
		}
		var quote struct {
			QuoteID string `json:"quoteId"`
		}
		if err := json.Unmarshal(body, &quote); err != nil {
			return nil, err
		}

		raw, _ = json.Marshal(map[string]any{"quoteId": quote.QuoteID})
		idem := fmt.Sprintf("%08x-0000-4000-8000-%012x",
			rand.Uint32(), uint32(index+1)*1000+uint32(attempt))
		status, body, _, err = c.do(ctx, http.MethodPost, "/v1/reservations", raw, c.csrf, idem)
		if status == http.StatusConflict {
			continue
		}
		if err != nil || status != 202 {
			return nil, fmt.Errorf("reservasi status %d err %v body %s", status, err, snippet(body))
		}
		var created struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(body, &created); err != nil {
			return nil, err
		}
		c.quoteID = quote.QuoteID
		c.reservationID = created.ID
		c.idem = idem
		return c, nil
	}
	return nil, fmt.Errorf("tidak menemukan slot kosong untuk klien %d", index)
}

// exercise menjalankan satu operasi terukur sesuai bobot rencana beban.
func exercise(c *client) (string, int, time.Duration, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	roll := rand.Intn(100)
	switch {
	case roll < 20:
		status, _, dur, err := c.do(ctx, http.MethodGet, "/v1/menu", nil, "", "")
		return "menu", status, dur, err
	case roll < 25:
		status, _, dur, err := c.do(ctx, http.MethodGet, "/v1/site", nil, "", "")
		return "site", status, dur, err
	case roll < 35:
		status, _, dur, err := c.do(ctx, http.MethodGet, "/v1/reservation-config", nil, "", "")
		return "config", status, dur, err
	case roll < 55:
		date := time.Now().In(jakarta).AddDate(0, 0, 1+rand.Intn(60)).Format("2006-01-02")
		status, _, dur, err := c.do(ctx, http.MethodGet, "/v1/availability?date="+date, nil, "", "")
		return "availability", status, dur, err
	case roll < 70:
		date := time.Now().In(jakarta).AddDate(0, 0, 1+rand.Intn(60)).Format("2006-01-02")
		body := map[string]any{
			"date": date, "startHour": 10 + rand.Intn(8), "roomPreference": "indoor",
			"guestCount": 6, "tableLayout": "Boardroom", "purpose": "Rapat / meeting",
			"customer": c.customer, "platterQuantity": 0,
			"drinks": []map[string]any{{"itemId": "kopi-dingin-americano", "quantity": 5}},
			"extras": []map[string]any{},
		}
		raw, _ := json.Marshal(body)
		status, _, dur, err := c.do(ctx, http.MethodPost, "/v1/reservation-quotes", raw, c.csrf, "")
		return "quote", status, dur, err
	case roll < 85:
		status, _, dur, err := c.do(ctx, http.MethodGet, "/v1/reservations/"+c.reservationID, nil, "", "")
		return "reservation", status, dur, err
	case roll < 90:
		raw, _ := json.Marshal(map[string]any{"quoteId": c.quoteID})
		status, _, dur, err := c.do(ctx, http.MethodPost, "/v1/reservations", raw, c.csrf, c.idem)
		return "replay", status, dur, err
	default:
		status, _, dur, err := c.do(ctx, http.MethodGet, "/healthz", nil, "", "")
		return "health", status, dur, err
	}
}

func (c *client) do(ctx context.Context, method, path string, body []byte, csrf, idem string) (int, []byte, time.Duration, error) {
	start := time.Now()
	var reader io.Reader
	if body != nil {
		reader = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.base+path, reader)
	if err != nil {
		return 0, nil, time.Since(start), err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if csrf != "" {
		req.Header.Set("X-CSRF-Token", csrf)
	}
	if idem != "" {
		req.Header.Set("Idempotency-Key", idem)
	}
	res, err := c.http.Do(req)
	dur := time.Since(start)
	if err != nil {
		return 0, nil, dur, err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	return res.StatusCode, raw, dur, nil
}

func percentile(values []time.Duration, p int) time.Duration {
	if len(values) == 0 {
		return 0
	}
	cp := append([]time.Duration(nil), values...)
	sort.Slice(cp, func(i, j int) bool { return cp[i] < cp[j] })
	return cp[(len(cp)-1)*p/100]
}

func maxDur(values []time.Duration) time.Duration {
	var out time.Duration
	for _, v := range values {
		if v > out {
			out = v
		}
	}
	return out
}

func snippet(raw []byte) string {
	if len(raw) > 200 {
		return string(raw[:200])
	}
	return string(raw)
}
