# Perintah pengembangan backend. Semua target memakai toolchain 1.25.7 yang
# terpasang di mesin ini; jangan memakai Go sistem (1.24.1) yang gagal build.

GO ?= GOTOOLCHAIN=go1.25.7 go
DB_URL ?= postgres://kopi@127.0.0.1:55432/kopi?sslmode=disable
TEST_DB_URL ?= postgres://kopi@127.0.0.1:55432/kopi_test?sslmode=disable

.PHONY: build test test-db vet fmt db-start db-stop migrate seed

build:
	$(GO) build ./...

test:
	$(GO) test ./...

# Test PostgreSQL memakai database terpisah per test. Paket boleh paralel
# karena setiap test membuat database sendiri.
test-db:
	TEST_DATABASE_URL='$(TEST_DB_URL)' $(GO) test -count=1 ./...

vet:
	$(GO) vet ./...

fmt:
	$(GO) fmt ./...

db-start:
	scripts/dev-db.sh start

db-stop:
	scripts/dev-db.sh stop

migrate:
	DATABASE_URL='$(DB_URL)' $(GO) run ./cmd/migrate up

seed:
	DATABASE_URL='$(DB_URL)' $(GO) run ./cmd/seed

# Menjalankan worker (job pembayaran/email) secara lokal.
worker:
	DATABASE_URL='$(DB_URL)' $(GO) run ./cmd/worker
