package reservation_test

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/reservation"
	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

var waktuUji = time.Date(2026, 11, 3, 16, 30, 0, 0, time.FixedZone("WIB", 7*3600))

type fixture struct {
	pool *pgxpool.Pool
	svc  *reservation.Service
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	pool := testsupport.New(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}
	svc, err := reservation.New(reservation.NewPostgresStore(pool), func() time.Time { return waktuUji })
	if err != nil {
		t.Fatalf("service: %v", err)
	}
	svc.PaymentMinutes = 15
	svc.GraceMinutes = 2
	return fixture{pool: pool, svc: svc}
}

func (f fixture) session(t *testing.T) string {
	t.Helper()
	token := make([]byte, 32)
	if _, err := rand.Read(token); err != nil {
		t.Fatalf("rand: %v", err)
	}
	var id string
	if err := f.pool.QueryRow(context.Background(),
		"INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at) VALUES ($1, $2, now() + interval '1 day') RETURNING id::text",
		token, token).Scan(&id); err != nil {
		t.Fatalf("sesi: %v", err)
	}
	return id
}

func permintaan(startHour int) reservation.Request {
	return reservation.Request{
		Date:           "2026-11-10",
		StartHour:      startHour,
		RoomPreference: "indoor",
		GuestCount:     8,
		TableLayout:    "Boardroom",
		Purpose:        "Rapat / meeting",
		Customer: reservation.Customer{
			Name: "Rani Putri", Email: "rani@example.com", Phone: "+6281234567890",
		},
		PlatterQuantity: 1,
		Drinks: []reservation.Selection{
			{ItemID: "kopi-dingin-americano", Quantity: 3},
			{ItemID: "kopi-dingin-cafe-latte", Quantity: 2},
		},
	}
}

func (f fixture) quote(t *testing.T, sessionID string, startHour int) reservation.Quote {
	t.Helper()
	q, err := f.svc.Quote(context.Background(), sessionID, permintaan(startHour))
	if err != nil {
		t.Fatalf("quote: %v", err)
	}
	return q
}

func count(t *testing.T, pool *pgxpool.Pool, query string) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(context.Background(), query).Scan(&n); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return n
}

func TestReservasiIdempoten(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	session := f.session(t)
	q := f.quote(t, session, 10)
	key := "6f1d6c1e-0000-4000-8000-000000000001"

	first, err := f.svc.CreateReservation(ctx, session, q.ID, key)
	if err != nil {
		t.Fatalf("buat reservasi: %v", err)
	}
	if first.Status != reservation.StatusAwaitingPayment {
		t.Errorf("status: %s", first.Status)
	}
	if first.Payment.Status != reservation.PaymentQueued {
		t.Errorf("status pembayaran harus queued, dapat %s", first.Payment.Status)
	}
	if !first.Payment.ExpiresAt.Equal(waktuUji.Add(15 * time.Minute)) {
		t.Errorf("deadline pembayaran: %v", first.Payment.ExpiresAt)
	}
	if first.Total != q.Total {
		t.Errorf("total reservasi %d berbeda dari quote %d", first.Total, q.Total)
	}

	// Retry dengan kunci dan quote yang sama harus mengembalikan reservasi sama.
	again, err := f.svc.CreateReservation(ctx, session, q.ID, key)
	if err != nil {
		t.Fatalf("retry: %v", err)
	}
	if again.ID != first.ID {
		t.Fatalf("retry membuat reservasi baru: %s vs %s", again.ID, first.ID)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM reservations"); got != 1 {
		t.Errorf("reservasi: %d, mau 1", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM jobs WHERE kind = 'payment_generate'"); got != 1 {
		t.Errorf("job QR: %d, mau 1", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM resource_claims WHERE active"); got != 1 {
		t.Errorf("klaim: %d, mau 1", got)
	}
}

// TestGetReservasiMembawaSnapshotPaket menjaga regresi: package_snapshot
// adalah objek datar, bukan dokumen quote.
func TestGetReservasiMembawaSnapshotPaket(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	session := f.session(t)
	q := f.quote(t, session, 10)

	created, err := f.svc.CreateReservation(ctx, session, q.ID, "key-paket")
	if err != nil {
		t.Fatalf("buat: %v", err)
	}
	fetched, err := f.svc.GetReservation(ctx, created.ID, session)
	if err != nil {
		t.Fatalf("baca: %v", err)
	}
	if fetched.Package.Price != 500_000 || fetched.Package.IncludedDrinks != 5 ||
		fetched.Package.IncludedPlatters != 3 || fetched.Package.MaxGuests != 25 {
		t.Fatalf("snapshot paket salah: %+v", fetched.Package)
	}
	if len(fetched.Items) == 0 {
		t.Fatal("item reservasi harus terbaca")
	}
}

func TestIdempotencyKeyBedaPayloadDitolak(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	session := f.session(t)
	key := "6f1d6c1e-0000-4000-8000-000000000002"

	first := f.quote(t, session, 10)
	if _, err := f.svc.CreateReservation(ctx, session, first.ID, key); err != nil {
		t.Fatalf("reservasi pertama: %v", err)
	}

	// Quote berbeda (jam lain) dengan kunci yang sama harus ditolak.
	second := f.quote(t, session, 14)
	_, err := f.svc.CreateReservation(ctx, session, second.ID, key)
	if !errors.Is(err, reservation.ErrIdempotencyMismatch) {
		t.Fatalf("harus idempotency_mismatch, dapat %v", err)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM reservations"); got != 1 {
		t.Errorf("reservasi tidak boleh bertambah: %d", got)
	}
}

func TestQuoteTerpakaiTidakBisaDipakaiLagi(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	session := f.session(t)
	q := f.quote(t, session, 10)

	if _, err := f.svc.CreateReservation(ctx, session, q.ID, "key-pertama"); err != nil {
		t.Fatalf("reservasi: %v", err)
	}
	_, err := f.svc.CreateReservation(ctx, session, q.ID, "key-kedua")
	if !errors.Is(err, reservation.ErrQuoteUnavailable) {
		t.Fatalf("quote yang sudah dipakai harus ditolak, dapat %v", err)
	}
}

// TestLimaPuluhPermintaanSatuSlot adalah uji inti fase 4: database harus
// memilih tepat satu pemenang, bukan aplikasi.
func TestLimaPuluhPermintaanSatuSlot(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()

	const n = 50
	sessions := make([]string, n)
	quotes := make([]reservation.Quote, n)
	for i := 0; i < n; i++ {
		sessions[i] = f.session(t)
		quotes[i] = f.quote(t, sessions[i], 10)
	}

	var (
		wg       sync.WaitGroup
		mu       sync.Mutex
		success  int
		conflict int
		other    []error
	)
	start := make(chan struct{})
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			_, err := f.svc.CreateReservation(ctx, sessions[i], quotes[i].ID, fmt.Sprintf("key-%d", i))
			mu.Lock()
			defer mu.Unlock()
			switch {
			case err == nil:
				success++
			case errors.Is(err, reservation.ErrSlotUnavailable):
				conflict++
			default:
				other = append(other, err)
			}
		}(i)
	}
	close(start)
	wg.Wait()

	if len(other) > 0 {
		t.Fatalf("error tak terduga: %v", other)
	}
	if success != 1 {
		t.Fatalf("pemenang harus tepat 1, dapat %d", success)
	}
	if conflict != n-1 {
		t.Fatalf("kalah harus %d, dapat %d", n-1, conflict)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM reservations"); got != 1 {
		t.Errorf("baris reservasi: %d, mau 1", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM resource_claims WHERE active"); got != 1 {
		t.Errorf("klaim aktif: %d, mau 1", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM payment_attempts"); got != 1 {
		t.Errorf("payment attempt: %d, mau 1", got)
	}
}

// TestRetryParalelKunciSama memastikan sepuluh request kembar tidak
// menghasilkan sepuluh reservasi.
func TestRetryParalelKunciSama(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	session := f.session(t)
	q := f.quote(t, session, 10)
	key := "retry-paralel"

	var (
		wg   sync.WaitGroup
		mu   sync.Mutex
		ids  []string
		errs []error
	)
	start := make(chan struct{})
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			res, err := f.svc.CreateReservation(ctx, session, q.ID, key)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				errs = append(errs, err)
				return
			}
			ids = append(ids, res.ID)
		}()
	}
	close(start)
	wg.Wait()

	if len(errs) > 0 {
		t.Fatalf("error: %v", errs)
	}
	for _, id := range ids {
		if id != ids[0] {
			t.Fatalf("id berbeda antar retry: %v", ids)
		}
	}
	if got := count(t, f.pool, "SELECT count(*) FROM reservations"); got != 1 {
		t.Errorf("reservasi: %d, mau 1", got)
	}
	if got := count(t, f.pool, "SELECT count(*) FROM jobs"); got != 1 {
		t.Errorf("job: %d, mau 1", got)
	}
}

func TestKetersediaanMenandaiSlotTerpakai(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	session := f.session(t)

	day, slots, err := f.svc.Availability(ctx, "2026-11-10", "")
	if err != nil {
		t.Fatalf("availability: %v", err)
	}
	if day.Format("2006-01-02") != "2026-11-10" {
		t.Errorf("tanggal: %v", day)
	}
	if len(slots) == 0 {
		t.Fatal("slot tidak boleh kosong")
	}
	for _, s := range slots {
		if !s.Available {
			t.Fatalf("slot %d harus tersedia sebelum ada reservasi", s.StartHour)
		}
	}

	q := f.quote(t, session, 10)
	if _, err := f.svc.CreateReservation(ctx, session, q.ID, "key-ketersediaan"); err != nil {
		t.Fatalf("reservasi: %v", err)
	}

	_, after, err := f.svc.Availability(ctx, "2026-11-10", "")
	if err != nil {
		t.Fatalf("availability kedua: %v", err)
	}
	for _, s := range after {
		if s.StartHour == 10 && s.Available {
			t.Fatal("slot 10:00 harus sudah terpakai")
		}
	}
}

func TestKetersediaanPaketPaidDanFnbSalingBlokir(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	session := f.session(t)

	_, paidSlots, err := f.svc.Availability(ctx, "2026-11-10", reservation.PackageID)
	if err != nil {
		t.Fatalf("availability paket paid: %v", err)
	}
	_, fnbSlots, err := f.svc.Availability(ctx, "2026-11-10", reservation.FNBPackageID)
	if err != nil {
		t.Fatalf("availability paket F&B: %v", err)
	}
	if len(paidSlots) != len(fnbSlots) {
		t.Fatalf("slot paket paid dan F&B harus sama, dapat %d vs %d", len(paidSlots), len(fnbSlots))
	}
	for i := range paidSlots {
		if paidSlots[i].StartHour != fnbSlots[i].StartHour ||
			!paidSlots[i].Start.Equal(fnbSlots[i].Start) ||
			!paidSlots[i].End.Equal(fnbSlots[i].End) ||
			paidSlots[i].Available != fnbSlots[i].Available {
			t.Fatalf("slot %d berbeda antara paket paid dan F&B: paid=%+v fnb=%+v", i, paidSlots[i], fnbSlots[i])
		}
	}

	q := f.quote(t, session, 10)
	if _, err := f.svc.CreateReservation(ctx, session, q.ID, "key-cross-package"); err != nil {
		t.Fatalf("reservasi paket paid: %v", err)
	}

	_, after, err := f.svc.Availability(ctx, "2026-11-10", reservation.FNBPackageID)
	if err != nil {
		t.Fatalf("availability kedua: %v", err)
	}
	for _, s := range after {
		if s.StartHour == 10 && s.Available {
			t.Fatal("slot 10:00 paket paid harus terkunci dan tidak boleh tersedia untuk paket F&B")
		}
	}
}
