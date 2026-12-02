#!/bin/sh
# Restore satu file backup terenkripsi ke database target.
# Pemakaian: PGHOST=... PGUSER=... restore.sh FILE TARGET_DB
set -eu

FILE="${1:?pemakaian: restore.sh FILE TARGET_DB}"
TARGET="${2:?database target wajib}"
: "${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE wajib}"

echo "restore $FILE -> $TARGET"
openssl enc -d -aes-256-cbc -pbkdf2 -pass "file:$BACKUP_PASSPHRASE_FILE" \
	-in "$FILE" | pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET"

echo "verifikasi:"
psql -d "$TARGET" -tAc "select 'reservations=' || count(*) from reservations"
psql -d "$TARGET" -tAc "select 'payment_attempts=' || count(*) from payment_attempts"
psql -d "$TARGET" -tAc "select 'schema_version=' || version from schema_migrations"
