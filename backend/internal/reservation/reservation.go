package reservation

import (
	"context"
	"errors"
	"fmt"
	"time"
)

// Status reservasi, terpisah dari status pembayaran.
const (
	StatusAwaitingPayment = "awaiting_payment"
	StatusConfirmed       = "confirmed"
	StatusExpired         = "expired"
	StatusPaymentFailed   = "payment_failed"
	StatusPaymentReview   = "payment_review"
	StatusCancelled       = "cancelled"
)

// Status pembayaran yang dikenal klien.
const (
	PaymentQueued   = "queued"
	PaymentCreating = "creating"
	PaymentPending  = "pending"
	PaymentUnknown  = "unknown"
	PaymentPaid     = "paid"
	PaymentFailed   = "failed"
	PaymentExpired  = "expired"
)

// Error domain yang dipetakan handler ke status HTTP.
var (
	ErrQuoteUnavailable    = errors.New("quote tidak ditemukan atau sudah kedaluwarsa")
	ErrQuoteChanged        = errors.New("harga atau konfigurasi berubah sejak quote dibuat")
	ErrSlotUnavailable     = errors.New("slot sudah diambil reservasi lain")
	ErrIdempotencyMismatch = errors.New("idempotency key dipakai untuk payload berbeda")
	ErrNotFound            = errors.New("reservasi tidak ditemukan")
	ErrIdempotencyKey      = errors.New("idempotency key tidak valid")
)

// PaymentState adalah status pembayaran yang boleh dilihat tamu.
type PaymentState struct {
	Status      string
	CheckoutURL string
	ExpiresAt   time.Time
	PaidAt      *time.Time
	AttemptID   string
}

// Reservation adalah reservasi lengkap seperti yang dibaca klien.
type Reservation struct {
	ID             string
	Code           string
	Status         string
	Start          time.Time
	End            time.Time
	RoomPreference string
	GuestCount     int
	TableLayout    string
	Purpose        string
	Customer       Customer
	Notes          string
	Items          []Line
	Package        Package
	Total          int64
	Currency       string
	Payment        PaymentState
	EmailStatus    string
	ServerTime     time.Time
	Version        int
}

// ReservationSummary dipakai daftar reservasi milik tamu.
type ReservationSummary struct {
	ID            string
	Code          string
	Status        string
	Start         time.Time
	End           time.Time
	Total         int64
	Currency      string
	PaymentStatus string
}

// SlotAvailability adalah satu jam mulai yang bisa dipilih.
type SlotAvailability struct {
	StartHour int
	Start     time.Time
	End       time.Time
	Available bool
}

// StoredQuote adalah quote yang sudah tersimpan dan dipakai membuat reservasi.
type StoredQuote struct {
	ID             string
	SessionID      string
	Request        Request
	Lines          []Line
	Package        Package
	Total          int64
	Currency       string
	Start          time.Time
	End            time.Time
	ExpiresAt      time.Time
	ConfigRevision int64
	ResourceID     string
	Consumed       bool
}

// CreateParams adalah data yang sudah divalidasi service untuk satu transaksi
// pembuatan reservasi.
type CreateParams struct {
	SessionID       string
	Quote           StoredQuote
	IdempotencyKey  string
	RequestHash     []byte
	Code            string
	Now             time.Time
	PaymentDeadline time.Time
	ResourceLabel   string
}

// Availability menghitung slot satu hari dan menandai yang sudah terpakai.
// packageID kosong berarti paket default; durasi slot mengikuti paket.
// Slot ditawarkan dalam blok durasi paket (mis. 10.00–12.00, 12.00–14.00)
// supaya pilihan tidak saling bertabrakan.
func (s *Service) Availability(ctx context.Context, dateValue, packageID string) (time.Time, []SlotAvailability, error) {
	cfg, err := s.Config(ctx)
	if err != nil {
		return time.Time{}, nil, err
	}
	pkg, ok := cfg.PackageByID(packageID)
	if !ok {
		return time.Time{}, nil, fmt.Errorf("paket reservasi tidak dikenal")
	}
	day, err := ParseDate(dateValue, cfg.Location)
	if err != nil {
		return time.Time{}, nil, err
	}
	now := s.Clock()
	if err := ValidateBookingDate(day, now, cfg.Location); err != nil {
		return time.Time{}, nil, err
	}
	hours, ok := cfg.HoursFor(ISOWeekday(day))
	if !ok {
		return time.Time{}, nil, fmt.Errorf("jam buka hari itu belum diatur")
	}
	openHour, _, err := ParseClock(hours.Open)
	if err != nil {
		return time.Time{}, nil, err
	}
	closeHour, closeMinute, err := ParseClock(hours.Close)
	if err != nil {
		return time.Time{}, nil, err
	}

	duration := time.Duration(pkg.DurationMinutes) * time.Minute
	stepHours := (pkg.DurationMinutes + 59) / 60
	if stepHours < 1 {
		stepHours = 1
	}
	dayStart := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, cfg.Location)
	dayEnd := dayStart.AddDate(0, 0, 1)
	busy, err := s.Store.BusyIntervals(ctx, cfg.ResourceID, dayStart, dayEnd)
	if err != nil {
		return time.Time{}, nil, err
	}

	slots := make([]SlotAvailability, 0, (closeHour-openHour)/stepHours+1)
	for hour := openHour; hour <= closeHour; hour += stepHours {
		start := time.Date(day.Year(), day.Month(), day.Day(), hour, 0, 0, 0, cfg.Location)
		end := start.Add(duration)
		closing := time.Date(day.Year(), day.Month(), day.Day(), closeHour, closeMinute, 0, 0, cfg.Location)
		if end.After(closing) {
			break
		}
		available := true
		for _, b := range busy {
			if start.Before(b.End) && end.After(b.Start) {
				available = false
				break
			}
		}
		slots = append(slots, SlotAvailability{StartHour: hour, Start: start, End: end, Available: available})
	}
	return day, slots, nil
}

// CreateReservation memakai quote dan mengklaim slot secara atomik.
//
// Semua keputusan harga diulang terhadap konfigurasi saat ini: kalau revisi
// atau total berubah, klien diminta membuat quote baru.
func (s *Service) CreateReservation(ctx context.Context, sessionID, quoteID, idempotencyKey string) (Reservation, error) {
	if idempotencyKey == "" || len(idempotencyKey) > 128 {
		return Reservation{}, ErrIdempotencyKey
	}
	now := s.Clock()
	cfg, err := s.Config(ctx)
	if err != nil {
		return Reservation{}, err
	}
	stored, err := s.Store.LoadQuote(ctx, quoteID, sessionID)
	if err != nil {
		return Reservation{}, err
	}
	requestHash := RequestHash(stored.Request)

	// Retry dengan kunci yang sama harus mengembalikan reservasi lama, bahkan
	// ketika quote-nya sudah ditandai terpakai oleh percobaan pertama.
	if replay, found, err := s.Store.Replay(ctx, sessionID, idempotencyKey, requestHash, now); err != nil {
		return Reservation{}, err
	} else if found {
		return replay, nil
	}

	if stored.Consumed || !stored.ExpiresAt.After(now) {
		return Reservation{}, ErrQuoteUnavailable
	}

	q, err := Build(cfg, stored.Request, now)
	if err != nil {
		return Reservation{}, err
	}
	if q.Total != stored.Total || q.ConfigRevision != stored.ConfigRevision {
		return Reservation{}, ErrQuoteChanged
	}

	deadline := now.Add(time.Duration(s.PaymentMinutes) * time.Minute)

	// Kode dibuat acak; tabrakan sangat jarang tetapi tetap dicoba ulang
	// beberapa kali sebelum menyerah.
	var lastErr error
	for attempt := 0; attempt < 5; attempt++ {
		code, err := newBookingCode(now, cfg.Location)
		if err != nil {
			return Reservation{}, err
		}
		res, err := s.Store.CreateReservation(ctx, CreateParams{
			SessionID:       sessionID,
			Quote:           stored,
			IdempotencyKey:  idempotencyKey,
			RequestHash:     requestHash,
			Code:            code,
			Now:             now,
			PaymentDeadline: deadline,
			ResourceLabel:   cfg.ResourceLabel,
		})
		if errors.Is(err, ErrCodeTaken) {
			lastErr = err
			continue
		}
		return res, err
	}
	return Reservation{}, lastErr
}

// GetReservation membaca reservasi milik sesi tamu.
func (s *Service) GetReservation(ctx context.Context, id, sessionID string) (Reservation, error) {
	return s.Store.GetReservation(ctx, id, sessionID, s.Clock())
}

// ListReservations mengembalikan reservasi milik sesi tamu.
func (s *Service) ListReservations(ctx context.Context, sessionID string) ([]ReservationSummary, error) {
	return s.Store.ListReservations(ctx, sessionID)
}

// Interval adalah rentang waktu yang sudah terpakai.
type Interval struct {
	Start time.Time
	End   time.Time
}
