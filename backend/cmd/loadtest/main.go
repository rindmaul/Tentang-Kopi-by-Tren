// Command loadtest menyiapkan data historis dan menjalankan uji beban.
//
// Pemakaian:
//
//	DATABASE_URL=... go run ./cmd/loadtest -mode seed -count 100000
//	go run ./cmd/loadtest -mode run -base http://127.0.0.1:8080 -rps 50 -duration 2m
//
// Mode run mengukur hanya request yang direncanakan (bukan setup), lalu
// mengevaluasi ambang plan: p99 <= 350 ms, max <= 500 ms, error 5xx <= 0,1%.
package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	mode := flag.String("mode", "run", "seed atau run")
	base := flag.String("base", "http://127.0.0.1:8080", "base URL API")
	rps := flag.Int("rps", 50, "request per detik")
	duration := flag.Duration("duration", 2*time.Minute, "durasi uji")
	clients := flag.Int("clients", 100, "jumlah klien aktif")
	count := flag.Int("count", 100000, "jumlah reservasi historis untuk seed")
	dbURL := flag.String("db", os.Getenv("DATABASE_URL"), "URL PostgreSQL untuk seed")
	flag.Parse()

	if *mode == "seed" {
		if *dbURL == "" {
			fmt.Fprintln(os.Stderr, "DATABASE_URL atau -db wajib untuk seed")
			os.Exit(1)
		}
		ctx := context.Background()
		pool, err := pgxpool.New(ctx, *dbURL)
		if err != nil {
			fmt.Fprintln(os.Stderr, "koneksi:", err)
			os.Exit(1)
		}
		defer pool.Close()
		if err := seedData(ctx, pool, *count); err != nil {
			fmt.Fprintln(os.Stderr, "seed:", err)
			os.Exit(1)
		}
		return
	}

	summary, err := runLoad(*base, *rps, *duration, *clients)
	if err != nil {
		fmt.Fprintln(os.Stderr, "uji beban:", err)
		os.Exit(1)
	}
	printSummary(summary)
	if !summary.passesGate() {
		fmt.Fprintln(os.Stderr, "GATE GAGAL: p99/max/5xx melewati ambang plan")
		os.Exit(2)
	}
	fmt.Println("GATE LULUS")
}
