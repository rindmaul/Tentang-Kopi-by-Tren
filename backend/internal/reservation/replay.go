package reservation

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

// Replay mengembalikan reservasi yang sudah dibuat untuk kunci idempotency
// yang sama.
//
// found=false berarti belum ada reservasi untuk kunci ini, sehingga permintaan
// boleh dilanjutkan ke jalur pembuatan biasa.
func (s *PostgresStore) Replay(ctx context.Context, sessionID, key string, requestHash []byte, now time.Time) (Reservation, bool, error) {
	var (
		storedHash []byte
		resourceID *string
	)
	err := s.pool.QueryRow(ctx, `SELECT request_hash, resource_id::text FROM idempotency_keys
		WHERE owner_id = $1::uuid AND operation = 'create_reservation' AND key = $2`,
		sessionID, key).Scan(&storedHash, &resourceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Reservation{}, false, nil
	}
	if err != nil {
		return Reservation{}, false, fmt.Errorf("baca idempotency: %w", err)
	}
	if !bytes.Equal(storedHash, requestHash) {
		return Reservation{}, false, ErrIdempotencyMismatch
	}
	if resourceID == nil {
		// Transaksi pertama belum selesai; biarkan jalur normal menanganinya.
		return Reservation{}, false, nil
	}
	res, err := s.getReservationTx(ctx, s.pool, *resourceID, &sessionID, now)
	if err != nil {
		return Reservation{}, false, err
	}
	return res, true, nil
}
