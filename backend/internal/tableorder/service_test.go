package tableorder_test

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/tentang-kopi/backend/internal/seed"
	"github.com/tentang-kopi/backend/internal/staticqris"
	"github.com/tentang-kopi/backend/internal/tableorder"
	"github.com/tentang-kopi/backend/internal/testsupport"
)

// Sabtu 28 November 2026 pukul 14.00 WIB: kedai buka 08.00-22.00.
var siang = time.Date(2026, 11, 28, 14, 0, 0, 0, time.FixedZone("WIB", 7*3600))

// devQRIS adalah QRIS statis contoh untuk dev; tidak bisa dibayar sungguhan.
const devQRIS = "00020101021126390016ID.CO.CONTOH.DEV01159360000000000005204581253033605802ID5916TENTANG KOPI DEV6007JAKARTA6304CB49"

const staf = "staf@uji.id"

type uji struct {
	pool  *pgxpool.Pool
	svc   *tableorder.Service
	now   time.Time
	meja  tableorder.Table
	sesi  string
	nomor int
}

func baru(t *testing.T) *uji {
	t.Helper()
	pool := testsupport.New(t)
	ctx := context.Background()
	if _, err := seed.Apply(ctx, pool); err != nil {
		t.Fatalf("seed: %v", err)
	}
	u := &uji{pool: pool, now: siang}
	svc, err := tableorder.New(pool, func() time.Time { return u.now })
	if err != nil {
		t.Fatalf("service: %v", err)
	}
	static, err := staticqris.Parse(devQRIS)
	if err != nil {
		t.Fatalf("qris: %v", err)
	}
	svc.QRIS = &static
	u.svc = svc
	tables, err := svc.CreateTables(ctx, "staf@uji.id", 1, 3, "")
	if err != nil {
		t.Fatalf("meja: %v", err)
	}
	u.meja = tables[0]
	u.sesi = u.sesiBaru(t)
	return u
}

func (u *uji) sesiBaru(t *testing.T) string {
	t.Helper()
	token := make([]byte, 32)
	_, _ = rand.Read(token)
	var id string
	if err := u.pool.QueryRow(context.Background(), `
		INSERT INTO guest_sessions (token_hash, csrf_hash, expires_at)
		VALUES ($1, $2, now() + interval '1 day') RETURNING id::text`, token, token).Scan(&id); err != nil {
		t.Fatalf("sesi: %v", err)
	}
	return id
}

func (u *uji) kunci() string {
	u.nomor++
	return fmt.Sprintf("kunci-%d", u.nomor)
}

// pesanan standar: 2 Cafe Latte dingin + extra shot = 55.000.
func (u *uji) input(method string) tableorder.CreateInput {
	return tableorder.CreateInput{
		TableToken: u.meja.Token, CustomerName: "Rina", PaymentMethod: method,
		ExpectedTotal: 55_000,
		Lines: []tableorder.LineInput{{
			ItemID: "kopi-dingin-cafe-latte", Quantity: 2,
			AddOns: []string{"tambahan-extra-shoot-espresso"}, Note: "es sedikit",
		}},
	}
}

func (u *uji) pesan(t *testing.T, method string) tableorder.Order {
	t.Helper()
	order, err := u.svc.Create(context.Background(), u.sesi, u.kunci(), u.input(method))
	if err != nil {
		t.Fatalf("pesan %s: %v", method, err)
	}
	return order
}

func (u *uji) hitung(t *testing.T, sql string, args ...any) int {
	t.Helper()
	var n int
	if err := u.pool.QueryRow(context.Background(), sql, args...).Scan(&n); err != nil {
		t.Fatalf("hitung: %v", err)
	}
	return n
}

func TestPesananKasirMasukSebagaiBelumBayar(t *testing.T) {
	u := baru(t)
	order := u.pesan(t, tableorder.MethodCashier)

	if order.Status != tableorder.StatusAwaitingCashier || order.Payment != nil || order.PaidAt != nil {
		t.Fatalf("pesanan kasir salah: %+v", order)
	}
	if order.DisplayNo() != "001" || order.Label() != "Meja 01" || order.BusinessDate != "2026-11-28" {
		t.Fatalf("identitas pesanan salah: %s %s %s", order.DisplayNo(), order.Label(), order.BusinessDate)
	}
	if order.Total != 55_000 || len(order.Lines) != 1 {
		t.Fatalf("isi pesanan salah: %+v", order)
	}
	line := order.Lines[0]
	if line.Name != "Cafe Latte" || line.Serving != "iced" || line.UnitPrice != 27_500 || line.Note != "es sedikit" ||
		len(line.AddOns) != 1 || line.AddOns[0].Price != 7_000 {
		t.Fatalf("baris salah: %+v", line)
	}
	if n := u.hitung(t, "SELECT count(*) FROM jobs"); n != 0 {
		t.Fatalf("pesanan kasir tidak boleh membuat job pembayaran, dapat %d", n)
	}
}

// TestSajianTersimpanPadaBaris menjaga tiket barista: Cafe Latte dingin dan
// hangat bernama sama di katalog, jadi sajian harus ikut tersimpan.
func TestSajianTersimpanPadaBaris(t *testing.T) {
	u := baru(t)
	input := u.input(tableorder.MethodCashier)
	input.Lines = []tableorder.LineInput{
		{ItemID: "kopi-dingin-cafe-latte", Quantity: 1},
		{ItemID: "minuman-panas-cafe-latte", Quantity: 1},
		{ItemID: "kopi-dingin-affogato", Quantity: 1},
		{ItemID: "makanan-chiken-katsu", Quantity: 1},
	}
	input.ExpectedTotal = 20_500 + 19_000 + 24_500 + 28_000
	order, err := u.svc.Create(context.Background(), u.sesi, u.kunci(), input)
	if err != nil {
		t.Fatalf("pesan: %v", err)
	}
	for i, want := range []string{"iced", "hot", "", ""} {
		if order.Lines[i].Serving != want {
			t.Errorf("%s: sajian %q, mau %q", order.Lines[i].ItemID, order.Lines[i].Serving, want)
		}
	}
	if order.Lines[0].Name != order.Lines[1].Name {
		t.Error("uji ini hanya berarti selama kedua nama katalog sama")
	}
}

func TestPesananQRISMembawaQRISStatis(t *testing.T) {
	u := baru(t)
	order := u.pesan(t, tableorder.MethodQRIS)

	p := order.Payment
	if order.Status != tableorder.StatusAwaitingPayment || p == nil || p.State != tableorder.QRISUnpaid {
		t.Fatalf("pesanan QRIS salah: %+v", order)
	}
	if p.QRContent != devQRIS || p.MerchantName != "TENTANG KOPI DEV" || p.ClaimedAt != nil || p.PaidAt != nil {
		t.Fatalf("data QRIS salah: %+v", p)
	}
	if want := siang.Add(30 * time.Minute); p.ExpiresAt == nil || !p.ExpiresAt.Equal(want) {
		t.Fatalf("batas bayar %v, mau %s", p.ExpiresAt, want)
	}
	if n := u.hitung(t, "SELECT count(*) FROM jobs"); n != 0 {
		t.Fatalf("QRIS statis tidak butuh job pembayaran, dapat %d", n)
	}
	// Kasir perlu melihatnya di jalur Cek QRIS walau pelanggan belum mengklaim.
	board, err := u.svc.Board(context.Background())
	if err != nil {
		t.Fatalf("board: %v", err)
	}
	if len(board) != 1 || board[0].ID != order.ID || board[0].Payment.QRContent != devQRIS {
		t.Fatalf("QRIS belum lunas harus terbaca layar kasir: %+v", board)
	}
}

func TestKlaimBayarDanCekKasir(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	order := u.pesan(t, tableorder.MethodQRIS)

	if _, err := u.svc.ClaimPayment(ctx, order.ID, u.sesiBaru(t)); !errors.Is(err, tableorder.ErrOrderNotFound) {
		t.Fatalf("sesi lain tidak boleh mengklaim: %v", err)
	}
	claimed, err := u.svc.ClaimPayment(ctx, order.ID, u.sesi)
	if err != nil {
		t.Fatalf("klaim: %v", err)
	}
	p := claimed.Payment
	if claimed.Status != tableorder.StatusPaymentReview || p.State != tableorder.QRISClaimed || p.ClaimedAt == nil {
		t.Fatalf("setelah klaim salah: %+v %+v", claimed, p)
	}
	if p.QRContent != "" || p.ExpiresAt != nil || claimed.PaidAt != nil {
		t.Fatalf("klaim tidak boleh melunasi atau tetap memajang QR: %+v", p)
	}
	// Ketukan ganda tidak mengubah apa pun.
	again, err := u.svc.ClaimPayment(ctx, order.ID, u.sesi)
	if err != nil || again.Version != claimed.Version {
		t.Fatalf("klaim ulang harus diam: %v %d vs %d", err, again.Version, claimed.Version)
	}
	if _, err := u.svc.Cancel(ctx, order.ID, u.sesi); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("pesanan yang sudah diklaim tidak boleh dibatalkan pelanggan: %v", err)
	}
	if _, err := u.svc.Advance(ctx, staf, order.ID, tableorder.StatusPreparing, claimed.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("klaim saja tidak boleh masuk barista: %v", err)
	}

	// Kasir tidak menemukan uangnya.
	if _, err := u.svc.MarkPaymentMissing(ctx, staf, order.ID, claimed.Version-1); !errors.Is(err, tableorder.ErrStaleVersion) {
		t.Fatalf("versi basi: %v", err)
	}
	missing, err := u.svc.MarkPaymentMissing(ctx, staf, order.ID, claimed.Version)
	if err != nil {
		t.Fatalf("tandai belum masuk: %v", err)
	}
	p = missing.Payment
	if missing.Status != tableorder.StatusAwaitingPayment || p.State != tableorder.QRISMissing || p.MissingAt == nil {
		t.Fatalf("setelah belum masuk salah: %+v %+v", missing, p)
	}
	if p.QRContent != devQRIS || p.ExpiresAt != nil || p.ClaimedAt == nil {
		t.Fatalf("pelanggan harus bisa bayar lagi tanpa batas waktu: %+v", p)
	}
	if _, err := u.svc.MarkPaymentMissing(ctx, staf, order.ID, missing.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("belum masuk dua kali: %v", err)
	}
	if _, err := u.svc.Cancel(ctx, order.ID, u.sesi); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("pesanan yang pernah diklaim hanya boleh dibatalkan staf: %v", err)
	}
	if _, err := u.svc.Create(ctx, u.sesi, u.kunci(), u.input(tableorder.MethodQRIS)); !errors.Is(err, tableorder.ErrPendingPaymentExists) {
		t.Fatalf("QRIS kedua selama yang pertama belum lunas: %v", err)
	}

	// Pelanggan mengklaim lagi, lalu kasir menemukan uangnya.
	reclaimed, err := u.svc.ClaimPayment(ctx, order.ID, u.sesi)
	if err != nil || reclaimed.Status != tableorder.StatusPaymentReview || reclaimed.Payment.MissingAt == nil {
		t.Fatalf("klaim ulang setelah belum masuk: %v %+v", err, reclaimed)
	}
	paid, err := u.svc.ConfirmPayment(ctx, staf, order.ID, reclaimed.Version)
	if err != nil {
		t.Fatalf("terima QRIS: %v", err)
	}
	if paid.Status != tableorder.StatusQueued || paid.PaidBy != staf || paid.Payment.State != tableorder.QRISPaid ||
		paid.Payment.QRContent != "" {
		t.Fatalf("setelah diterima salah: %+v %+v", paid, paid.Payment)
	}
	if after, err := u.svc.ClaimPayment(ctx, order.ID, u.sesi); err != nil || after.Status != tableorder.StatusQueued {
		t.Fatalf("klaim setelah lunas harus diam: %v %s", err, after.Status)
	}

	for action, want := range map[string]int{
		"table_order_payment_claimed": 2,
		"table_order_qris_missing":    1,
		"table_order_qris_confirmed":  1,
	} {
		if n := u.hitung(t, "SELECT count(*) FROM audit_log WHERE entity_id = $1 AND action = $2", order.ID, action); n != want {
			t.Errorf("audit %s: %d, mau %d", action, n, want)
		}
	}

	cashier := u.pesan(t, tableorder.MethodCashier)
	if _, err := u.svc.ClaimPayment(ctx, cashier.ID, u.sesi); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("pesanan kasir tidak bisa diklaim lewat QRIS: %v", err)
	}
}

// TestQRISBelumDiklaimBisaDiterima: uang bisa masuk sebelum pelanggan menekan
// "Saya sudah bayar", jadi kasir boleh menerimanya langsung.
func TestQRISBelumDiklaimBisaDiterima(t *testing.T) {
	u := baru(t)
	order := u.pesan(t, tableorder.MethodQRIS)
	paid, err := u.svc.ConfirmPayment(context.Background(), staf, order.ID, order.Version)
	if err != nil || paid.Status != tableorder.StatusQueued || paid.Payment.State != tableorder.QRISPaid {
		t.Fatalf("terima QRIS yang belum diklaim: %v %+v", err, paid)
	}
	if _, err := u.svc.MarkPaymentMissing(context.Background(), staf, order.ID, paid.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("pesanan lunas tidak bisa ditandai belum masuk: %v", err)
	}
}

func TestIdempotensiMengembalikanPesananLama(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	first, err := u.svc.Create(ctx, u.sesi, "kunci-tetap", u.input(tableorder.MethodCashier))
	if err != nil {
		t.Fatalf("pertama: %v", err)
	}
	// Retry tetap sah walau kedai sudah tutup setelah percobaan pertama.
	u.now = siang.Add(12 * time.Hour)
	again, err := u.svc.Create(ctx, u.sesi, "kunci-tetap", u.input(tableorder.MethodCashier))
	if err != nil {
		t.Fatalf("retry: %v", err)
	}
	if again.ID != first.ID || u.hitung(t, "SELECT count(*) FROM table_orders") != 1 {
		t.Fatalf("retry membuat pesanan baru: %s vs %s", again.ID, first.ID)
	}
	u.now = siang
	beda := u.input(tableorder.MethodCashier)
	beda.CustomerName = "Sari"
	if _, err := u.svc.Create(ctx, u.sesi, "kunci-tetap", beda); !errors.Is(err, tableorder.ErrIdempotencyMismatch) {
		t.Fatalf("isi berbeda harus ditolak, dapat %v", err)
	}
}

func TestRetryParalelKunciSamaSatuPesanan(t *testing.T) {
	u := baru(t)
	var wg sync.WaitGroup
	ids := make([]string, 8)
	errs := make([]error, 8)
	for i := range ids {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			order, err := u.svc.Create(context.Background(), u.sesi, "kunci-paralel", u.input(tableorder.MethodCashier))
			ids[i], errs[i] = order.ID, err
		}(i)
	}
	wg.Wait()
	for i := range ids {
		if errs[i] != nil || ids[i] != ids[0] {
			t.Fatalf("retry %d: id=%s err=%v", i, ids[i], errs[i])
		}
	}
	if n := u.hitung(t, "SELECT count(*) FROM table_orders"); n != 1 {
		t.Fatalf("harus satu pesanan, dapat %d", n)
	}
}

func TestNomorHarianUnikSaatRamai(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	tables, err := u.svc.CreateTables(ctx, "staf@uji.id", 4, 23, "")
	if err != nil {
		t.Fatalf("meja: %v", err)
	}
	type hasil struct {
		no  int
		err error
	}
	out := make(chan hasil, 20)
	for i := 0; i < 20; i++ {
		input := u.input(tableorder.MethodCashier)
		input.TableToken = tables[i].Token
		sesi := u.sesiBaru(t)
		go func() {
			order, err := u.svc.Create(ctx, sesi, "k", input)
			out <- hasil{order.OrderNo, err}
		}()
	}
	seen := map[int]bool{}
	for i := 0; i < 20; i++ {
		h := <-out
		if h.err != nil {
			t.Fatalf("pesanan paralel gagal: %v", h.err)
		}
		if seen[h.no] {
			t.Fatalf("nomor %d dipakai dua kali", h.no)
		}
		seen[h.no] = true
	}

	// Hari berikutnya nomor mulai dari satu lagi.
	u.now = siang.AddDate(0, 0, 1)
	order := u.pesan(t, tableorder.MethodCashier)
	if order.OrderNo != 1 || order.BusinessDate != "2026-11-29" {
		t.Fatalf("nomor hari baru salah: %d %s", order.OrderNo, order.BusinessDate)
	}
}

func TestPesananDitolak(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	coba := func(mutate func(*tableorder.CreateInput)) error {
		input := u.input(tableorder.MethodCashier)
		mutate(&input)
		_, err := u.svc.Create(ctx, u.sesi, u.kunci(), input)
		return err
	}

	var priced *tableorder.PriceChangedError
	if err := coba(func(in *tableorder.CreateInput) { in.ExpectedTotal = 50_000 }); !errors.As(err, &priced) || priced.Total != 55_000 {
		t.Errorf("total klien yang salah harus ditolak dengan total baru, dapat %v", err)
	}
	if err := coba(func(in *tableorder.CreateInput) { in.TableToken = "tokenTidakDikenal0000" }); !errors.Is(err, tableorder.ErrTableNotFound) {
		t.Errorf("token asing: %v", err)
	}
	var verr *tableorder.ValidationError
	if err := coba(func(in *tableorder.CreateInput) { in.Lines[0].ItemID = "tidak-ada" }); !errors.As(err, &verr) {
		t.Errorf("item asing: %v", err)
	}

	u.now = siang.Add(-8 * time.Hour) // 06.00, belum buka
	var closed *tableorder.ClosedError
	if err := coba(func(*tableorder.CreateInput) {}); !errors.As(err, &closed) || closed.Open != "08:00" {
		t.Errorf("kedai tutup: %v", err)
	}
	u.now = siang

	u.svc.Enabled = false
	if err := coba(func(*tableorder.CreateInput) {}); !errors.Is(err, tableorder.ErrOrderingDisabled) {
		t.Errorf("pemesanan dimatikan: %v", err)
	}
	u.svc.Enabled = true

	static := u.svc.QRIS
	u.svc.QRIS = nil
	if err := coba(func(in *tableorder.CreateInput) { in.PaymentMethod = tableorder.MethodQRIS }); !errors.Is(err, tableorder.ErrPaymentUnavailable) {
		t.Errorf("QRIS belum dipasang: %v", err)
	}
	if info, err := u.svc.Info(ctx, u.meja.Token); err != nil || info.QRISEnabled {
		t.Errorf("info harus menandai QRIS mati: %+v %v", info, err)
	}
	u.svc.QRIS = static

	inactive := false
	if _, err := u.svc.UpdateTable(ctx, "staf@uji.id", u.meja.ID, tableorder.TableUpdate{Active: &inactive}); err != nil {
		t.Fatalf("nonaktifkan meja: %v", err)
	}
	if err := coba(func(*tableorder.CreateInput) {}); !errors.Is(err, tableorder.ErrTableNotFound) {
		t.Errorf("meja nonaktif: %v", err)
	}
	if n := u.hitung(t, "SELECT count(*) FROM table_orders"); n != 0 {
		t.Fatalf("tidak boleh ada pesanan, dapat %d", n)
	}
	if n := u.hitung(t, "SELECT count(*) FROM idempotency_keys"); n != 0 {
		t.Fatalf("penolakan tidak boleh memakai kunci idempotency, dapat %d", n)
	}
}

func TestBatasPesananTerbuka(t *testing.T) {
	u := baru(t)
	ctx := context.Background()

	first := u.pesan(t, tableorder.MethodQRIS)
	if _, err := u.svc.Create(ctx, u.sesi, u.kunci(), u.input(tableorder.MethodQRIS)); !errors.Is(err, tableorder.ErrPendingPaymentExists) {
		t.Fatalf("dua QRIS belum bayar dalam satu sesi harus ditolak, dapat %v", err)
	}
	// Yang sedang dicek kasir juga belum lunas.
	if _, err := u.svc.ClaimPayment(ctx, first.ID, u.sesi); err != nil {
		t.Fatalf("klaim: %v", err)
	}
	if _, err := u.svc.Create(ctx, u.sesi, u.kunci(), u.input(tableorder.MethodQRIS)); !errors.Is(err, tableorder.ErrPendingPaymentExists) {
		t.Fatalf("QRIS baru selama yang lama dicek kasir harus ditolak, dapat %v", err)
	}
	u.pesan(t, tableorder.MethodCashier)
	u.pesan(t, tableorder.MethodCashier)
	if _, err := u.svc.Create(ctx, u.sesi, u.kunci(), u.input(tableorder.MethodCashier)); !errors.Is(err, tableorder.ErrRateLimited) {
		t.Fatalf("melewati batas sesi harus ditolak, dapat %v", err)
	}

	// Batas per meja berlaku lintas sesi.
	for u.hitung(t, "SELECT count(*) FROM table_orders") < tableorder.MaxPerTable {
		if _, err := u.svc.Create(ctx, u.sesiBaru(t), u.kunci(), u.input(tableorder.MethodCashier)); err != nil {
			t.Fatalf("mengisi meja: %v", err)
		}
	}
	if _, err := u.svc.Create(ctx, u.sesiBaru(t), u.kunci(), u.input(tableorder.MethodCashier)); !errors.Is(err, tableorder.ErrRateLimited) {
		t.Fatalf("melewati batas meja harus ditolak, dapat %v", err)
	}
}

func TestPesananSesiLainTidakTerlihat(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	order := u.pesan(t, tableorder.MethodCashier)
	lain := u.sesiBaru(t)

	if _, err := u.svc.Get(ctx, order.ID, lain); !errors.Is(err, tableorder.ErrOrderNotFound) {
		t.Fatalf("sesi lain membaca pesanan: %v", err)
	}
	if _, err := u.svc.Cancel(ctx, order.ID, lain); !errors.Is(err, tableorder.ErrOrderNotFound) {
		t.Fatalf("sesi lain membatalkan pesanan: %v", err)
	}
	if list, err := u.svc.ListForSession(ctx, lain, u.meja.Token); err != nil || len(list) != 0 {
		t.Fatalf("daftar sesi lain: %v %v", list, err)
	}
	list, err := u.svc.ListForSession(ctx, u.sesi, u.meja.Token)
	if err != nil || len(list) != 1 || list[0].ID != order.ID || len(list[0].Lines) != 1 {
		t.Fatalf("daftar sendiri: %+v %v", list, err)
	}
}

func TestPelangganMembatalkanSebelumBayar(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	order := u.pesan(t, tableorder.MethodQRIS)

	cancelled, err := u.svc.Cancel(ctx, order.ID, u.sesi)
	if err != nil {
		t.Fatalf("batal: %v", err)
	}
	if cancelled.Status != tableorder.StatusCancelled || cancelled.Payment.State != tableorder.QRISClosed ||
		cancelled.Payment.QRContent != "" || cancelled.RefundRequired {
		t.Fatalf("hasil batal salah: %+v", cancelled)
	}
	// Setelah batal, sesi boleh membuat pesanan QRIS baru.
	u.pesan(t, tableorder.MethodQRIS)

	paid := u.pesan(t, tableorder.MethodCashier)
	if _, err := u.svc.ConfirmPayment(ctx, "staf@uji.id", paid.ID, paid.Version); err != nil {
		t.Fatalf("konfirmasi: %v", err)
	}
	if _, err := u.svc.Cancel(ctx, paid.ID, u.sesi); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("pesanan lunas tidak boleh dibatalkan pelanggan: %v", err)
	}
}

func TestAlurStafSampaiSelesai(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	order := u.pesan(t, tableorder.MethodCashier)

	if _, err := u.svc.Advance(ctx, "staf@uji.id", order.ID, tableorder.StatusPreparing, order.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("pesanan belum bayar tidak boleh dibuat: %v", err)
	}
	order, err := u.svc.ConfirmPayment(ctx, "staf@uji.id", order.ID, order.Version)
	if err != nil {
		t.Fatalf("terima bayar: %v", err)
	}
	if order.Status != tableorder.StatusQueued || order.PaidAt == nil || order.PaidBy != "staf@uji.id" || order.QueuedAt == nil {
		t.Fatalf("setelah bayar salah: %+v", order)
	}
	if _, err := u.svc.ConfirmPayment(ctx, "staf@uji.id", order.ID, order.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("bayar dua kali harus ditolak: %v", err)
	}
	for _, to := range []string{tableorder.StatusPreparing, tableorder.StatusDelivering, tableorder.StatusCompleted} {
		if order, err = u.svc.Advance(ctx, "staf@uji.id", order.ID, to, order.Version); err != nil || order.Status != to {
			t.Fatalf("pindah ke %s: %v %+v", to, err, order.Status)
		}
	}
	if order.PreparingAt == nil || order.DeliveringAt == nil || order.CompletedAt == nil {
		t.Fatalf("waktu langkah tidak lengkap: %+v", order)
	}
	if board, _ := u.svc.Board(ctx); len(board) != 0 {
		t.Fatalf("pesanan selesai harus hilang dari layar: %+v", board)
	}
	if history, _ := u.svc.History(ctx, ""); len(history) != 1 {
		t.Fatalf("riwayat hari ini: %d", len(history))
	}

	// Salah tekan bisa dibatalkan satu langkah.
	order, err = u.svc.Advance(ctx, "staf@uji.id", order.ID, tableorder.StatusDelivering, order.Version)
	if err != nil || order.CompletedAt != nil {
		t.Fatalf("mundur satu langkah: %v %+v", err, order.CompletedAt)
	}
	if _, err := u.svc.Advance(ctx, "staf@uji.id", order.ID, tableorder.StatusQueued, order.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("melompat mundur harus ditolak: %v", err)
	}
	if _, err := u.svc.Advance(ctx, "staf@uji.id", order.ID, tableorder.StatusCompleted, order.Version-1); !errors.Is(err, tableorder.ErrStaleVersion) {
		t.Fatalf("versi basi harus ditolak: %v", err)
	}
	if n := u.hitung(t, "SELECT count(*) FROM audit_log WHERE entity_type = 'table_order' AND entity_id = $1 AND actor = 'staf@uji.id'", order.ID); n != 5 {
		t.Fatalf("setiap aksi staf harus tercatat, dapat %d", n)
	}
}

func TestBatalSetelahBayarMenandaiPengembalian(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	order := u.pesan(t, tableorder.MethodCashier)
	order, err := u.svc.ConfirmPayment(ctx, "staf@uji.id", order.ID, order.Version)
	if err != nil {
		t.Fatalf("bayar: %v", err)
	}
	if _, err := u.svc.CancelByStaff(ctx, "staf@uji.id", order.ID, "  ", order.Version); !errors.Is(err, tableorder.ErrBadInput) {
		t.Fatalf("alasan wajib diisi: %v", err)
	}
	order, err = u.svc.CancelByStaff(ctx, "staf@uji.id", order.ID, "bahan habis", order.Version)
	if err != nil || !order.RefundRequired || order.CancelReason != "bahan habis" {
		t.Fatalf("batal lunas: %v %+v", err, order)
	}
	if board, _ := u.svc.Board(ctx); len(board) != 1 {
		t.Fatalf("pesanan yang harus dikembalikan uangnya tetap tampil, dapat %d", len(board))
	}
	order, err = u.svc.MarkRefunded(ctx, "staf@uji.id", order.ID, "tunai laci 1", order.Version)
	if err != nil || order.RefundedAt == nil || order.RefundReference != "tunai laci 1" {
		t.Fatalf("catat pengembalian: %v %+v", err, order)
	}
	if _, err := u.svc.MarkRefunded(ctx, "staf@uji.id", order.ID, "lagi", order.Version); !errors.Is(err, tableorder.ErrInvalidState) {
		t.Fatalf("pengembalian dua kali harus ditolak: %v", err)
	}
	if board, _ := u.svc.Board(ctx); len(board) != 0 {
		t.Fatalf("setelah dikembalikan harus hilang dari layar")
	}
}

func TestPesananBelumDibayarKedaluwarsa(t *testing.T) {
	u := baru(t)
	ctx := context.Background()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := u.pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	lewat := func(id string) {
		exec("UPDATE table_orders SET payment_deadline = now() - interval '1 minute' WHERE id = $1::uuid", id)
	}

	sesiAwal := u.sesi
	lama := u.pesan(t, tableorder.MethodCashier)
	exec("UPDATE table_orders SET created_at = now() - interval '4 hours' WHERE id = $1::uuid", lama.ID)
	segar := u.pesan(t, tableorder.MethodCashier)

	// QRIS yang tidak pernah diklaim berakhir setelah batas bayar.
	terlambat := u.pesan(t, tableorder.MethodQRIS)
	lewat(terlambat.ID)

	// QRIS yang pernah diklaim tidak pernah berakhir sendiri, baik yang sedang
	// dicek maupun yang ditandai belum masuk.
	u.sesi = u.sesiBaru(t)
	dicek := u.pesan(t, tableorder.MethodQRIS)
	if _, err := u.svc.ClaimPayment(ctx, dicek.ID, u.sesi); err != nil {
		t.Fatalf("klaim: %v", err)
	}
	lewat(dicek.ID)
	sesiDicek := u.sesi

	u.sesi = u.sesiBaru(t)
	hilang := u.pesan(t, tableorder.MethodQRIS)
	claimed, err := u.svc.ClaimPayment(ctx, hilang.ID, u.sesi)
	if err != nil {
		t.Fatalf("klaim: %v", err)
	}
	if _, err := u.svc.MarkPaymentMissing(ctx, staf, hilang.ID, claimed.Version); err != nil {
		t.Fatalf("belum masuk: %v", err)
	}
	lewat(hilang.ID)

	n, err := u.svc.ExpireUnpaid(ctx, 10)
	if err != nil || n != 2 {
		t.Fatalf("kedaluwarsa: %d %v", n, err)
	}
	status := func(id string) string {
		t.Helper()
		got, err := u.svc.GetForStaff(ctx, id)
		if err != nil {
			t.Fatalf("baca %s: %v", id, err)
		}
		return got.Status
	}
	for id, want := range map[string]string{
		lama.ID:      tableorder.StatusExpired,
		segar.ID:     tableorder.StatusAwaitingCashier,
		terlambat.ID: tableorder.StatusExpired,
		dicek.ID:     tableorder.StatusPaymentReview,
		hilang.ID:    tableorder.StatusAwaitingPayment,
	} {
		if got := status(id); got != want {
			t.Errorf("pesanan %s: %s, mau %s", id, got, want)
		}
	}
	// Sesi yang QRIS-nya berakhir boleh membuat QRIS baru; sesi yang QRIS-nya
	// masih dicek kasir belum boleh.
	u.sesi = sesiAwal
	u.pesan(t, tableorder.MethodQRIS)
	if _, err := u.svc.Create(ctx, sesiDicek, u.kunci(), u.input(tableorder.MethodQRIS)); !errors.Is(err, tableorder.ErrPendingPaymentExists) {
		t.Fatalf("sesi yang QRIS-nya masih dicek tetap tidak boleh membuat QRIS baru: %v", err)
	}
}

func TestKelolaMeja(t *testing.T) {
	u := baru(t)
	ctx := context.Background()

	if _, err := u.svc.CreateTables(ctx, "staf@uji.id", 1, 3, ""); !errors.Is(err, tableorder.ErrTableNumberTaken) {
		t.Fatalf("semua nomor terpakai: %v", err)
	}
	tables, err := u.svc.CreateTables(ctx, "staf@uji.id", 3, 5, "Outdoor")
	if err != nil || len(tables) != 5 {
		t.Fatalf("menambah meja: %d %v", len(tables), err)
	}
	if tables[2].Area != "" || tables[4].Area != "Outdoor" {
		t.Fatalf("meja lama tidak boleh berubah: %+v", tables)
	}
	for _, bad := range [][2]int{{0, 3}, {5, 4}, {1, 1000}, {1, 200}} {
		if _, err := u.svc.CreateTables(ctx, "staf@uji.id", bad[0], bad[1], ""); !errors.Is(err, tableorder.ErrBadInput) {
			t.Errorf("rentang %v harus ditolak: %v", bad, err)
		}
	}

	lama := u.meja.Token
	rotated, err := u.svc.RotateToken(ctx, "staf@uji.id", u.meja.ID)
	if err != nil || rotated.Token == lama {
		t.Fatalf("ganti token: %v", err)
	}
	if _, err := u.svc.Info(ctx, lama); !errors.Is(err, tableorder.ErrTableNotFound) {
		t.Fatalf("QR lama harus mati: %v", err)
	}
	info, err := u.svc.Info(ctx, rotated.Token)
	if err != nil || info.Table.Number != 1 || !info.State.Open || len(info.AddOns) == 0 || !info.QRISEnabled ||
		info.PaymentMinutes != 30 {
		t.Fatalf("info meja: %+v %v", info, err)
	}
	// Token tidak boleh bocor lewat jejak audit.
	if n := u.hitung(t, "SELECT count(*) FROM audit_log WHERE after::text LIKE '%' || $1 || '%'", rotated.Token); n != 0 {
		t.Fatal("token meja tercatat di audit")
	}
}
