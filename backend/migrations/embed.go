// Package migrations menyimpan SQL versi yang dijalankan golang-migrate.
//
// File .sql di-embed supaya image cukup membawa satu binary dan migrasi tidak
// bisa berbeda antara environment.
package migrations

import "embed"

// FS berisi semua pasangan *.up.sql / *.down.sql.
//
//go:embed *.sql
var FS embed.FS
