package reservation

import (
	"context"
	"time"
)

// Store adalah penyimpanan konfigurasi, quote, dan reservasi.
type Store interface {
	LoadConfig(ctx context.Context) (Config, error)
	SaveQuote(ctx context.Context, sessionID string, q *Quote) (string, error)

	LoadQuote(ctx context.Context, id, sessionID string) (StoredQuote, error)
	Replay(ctx context.Context, sessionID, key string, requestHash []byte, now time.Time) (Reservation, bool, error)
	CreateReservation(ctx context.Context, params CreateParams) (Reservation, error)
	GetReservation(ctx context.Context, id, sessionID string, now time.Time) (Reservation, error)
	ListReservations(ctx context.Context, sessionID string) ([]ReservationSummary, error)
	BusyIntervals(ctx context.Context, resourceID string, from, to time.Time) ([]Interval, error)
}

// Service menyatukan konfigurasi, jam bisnis, dan penyimpanan.
type Service struct {
	Store          Store
	Clock          func() time.Time
	Location       *time.Location
	PaymentMinutes int
	GraceMinutes   int
}

// New membuat service dengan zona bisnis dan jam yang bisa diganti di test.
func New(store Store, clock func() time.Time) (*Service, error) {
	loc, err := LoadLocation()
	if err != nil {
		return nil, err
	}
	if clock == nil {
		clock = time.Now
	}
	return &Service{Store: store, Clock: clock, Location: loc}, nil
}

// Config memuat konfigurasi dan mengisi zona bisnis.
func (s *Service) Config(ctx context.Context) (Config, error) {
	cfg, err := s.Store.LoadConfig(ctx)
	if err != nil {
		return Config{}, err
	}
	cfg.Location = s.Location
	cfg.PaymentMinutes = s.PaymentMinutes
	cfg.GraceMinutes = s.GraceMinutes
	return cfg, nil
}

// Quote memvalidasi request dan menyimpan quote yang dihasilkan.
//
// ID quote dibuat database, bukan aplikasi, supaya penyimpanan dan
// identitasnya satu langkah atomik.
func (s *Service) Quote(ctx context.Context, sessionID string, req Request) (Quote, error) {
	cfg, err := s.Config(ctx)
	if err != nil {
		return Quote{}, err
	}
	q, err := Build(cfg, req, s.Clock())
	if err != nil {
		return Quote{}, err
	}
	id, err := s.Store.SaveQuote(ctx, sessionID, &q)
	if err != nil {
		return Quote{}, err
	}
	q.ID = id
	return q, nil
}
