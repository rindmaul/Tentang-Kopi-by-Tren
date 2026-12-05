#!/bin/sh
# Backup terenkripsi ke penyimpanan off-server. Dijalankan tiap jam.
set -eu

: "${PGHOST:?PGHOST wajib}"
: "${PGDATABASE:?PGDATABASE wajib}"
: "${PGUSER:?PGUSER wajib}"
: "${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE wajib}"
BACKUP_DIR="${BACKUP_DIR:-/backup}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DAY="$(date -u +%Y-%m-%d)"
HOUR_DIR="$BACKUP_DIR/hourly"
DAILY_DIR="$BACKUP_DIR/daily"
mkdir -p "$HOUR_DIR" "$DAILY_DIR"

TMP="$HOUR_DIR/.kopi-$STAMP.dump"
ENC="$HOUR_DIR/kopi-$STAMP.dump.enc"

cleanup() { rm -f "$TMP"; }
trap cleanup EXIT

echo "[$(date -u +%FT%TZ)] dump $PGDATABASE"
pg_dump --format=custom --no-owner --no-privileges > "$TMP"
openssl enc -aes-256-cbc -salt -pbkdf2 -pass "file:$BACKUP_PASSPHRASE_FILE" \
	-in "$TMP" -out "$ENC"
sha256sum "$ENC" > "$ENC.sha256"
rm -f "$TMP"

# Promosi harian: satu salinan per hari, retensi 30 hari.
DAILY="$DAILY_DIR/kopi-$DAY.dump.enc"
if [ ! -f "$DAILY" ]; then
	cp "$ENC" "$DAILY"
	sha256sum "$DAILY" > "$DAILY.sha256"
fi

# Off-server wajib. OFFSITE_DIR hanya untuk drill lokal.
if [ -n "${RCLONE_REMOTE:-}" ]; then
	rclone copy "$ENC" "$RCLONE_REMOTE/hourly/" --config "${RCLONE_CONFIG:-/etc/rclone/rclone.conf}"
	rclone copy "$ENC.sha256" "$RCLONE_REMOTE/hourly/" --config "${RCLONE_CONFIG:-/etc/rclone/rclone.conf}"
	rclone copy "$DAILY" "$RCLONE_REMOTE/daily/" --config "${RCLONE_CONFIG:-/etc/rclone/rclone.conf}"
elif [ -n "${OFFSITE_DIR:-}" ]; then
	mkdir -p "$OFFSITE_DIR/hourly" "$OFFSITE_DIR/daily"
	cp "$ENC" "$ENC.sha256" "$OFFSITE_DIR/hourly/"
	cp "$DAILY" "$DAILY.sha256" "$OFFSITE_DIR/daily/"
else
	echo "RCLONE_REMOTE belum diisi: backup tidak boleh hanya lokal" >&2
	exit 1
fi

find "$HOUR_DIR" -type f -name '*.enc*' -mtime +7 -delete
find "$DAILY_DIR" -type f -name '*.enc*' -mtime +30 -delete
echo "[$(date -u +%FT%TZ)] backup selesai: $ENC"

# Catat backup sukses agar umur backup dapat dipantau.
SIZE="$(wc -c < "$ENC" | tr -d ' ')"
psql -v ON_ERROR_STOP=1 -c "INSERT INTO backup_runs (finished_at, size_bytes, status) VALUES (now(), $SIZE, 'success')"
