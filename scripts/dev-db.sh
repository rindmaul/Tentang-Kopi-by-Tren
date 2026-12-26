#!/usr/bin/env bash
# Kluster PostgreSQL lokal untuk development dan test TANPA root.
#
# Produksi memakai PostgreSQL 18 lewat deploy/docker-compose.yml. Di mesin ini
# hanya ada server PostgreSQL 14, jadi test lokal berjalan di 14 pada port
# terpisah. SQL migrasi dijaga kompatibel dengan 14 dan 18.
#
# Pemakaian: scripts/dev-db.sh start|stop|status|psql|reset|url
set -euo pipefail

PGBIN="${PGBIN:-/usr/lib/postgresql/14/bin}"
DATA="${KOPI_PGDATA:-$HOME/.local/share/kopi-pg}"
SOCK="${KOPI_PGSOCKET:-/tmp/kopi-pg}"
PORT="${KOPI_PGPORT:-15432}"
DBUSER="kopi"
DBNAME="${KOPI_DBNAME:-kopi}"
TESTDB="${KOPI_TEST_DBNAME:-kopi_test}"
LOG="$DATA/server.log"

url() { printf "postgres://%s@127.0.0.1:%s/%s?sslmode=disable" "$DBUSER" "$PORT" "$DBNAME"; }
init_cluster() {
  if [ ! -s "$DATA/PG_VERSION" ]; then
    mkdir -p "$DATA" "$SOCK"
    "$PGBIN/initdb" -D "$DATA" -U "$DBUSER" --auth=trust --encoding=UTF8 --locale=C >/dev/null
    {
      echo "listen_addresses = '127.0.0.1'"
      echo "port = $PORT"
      echo "unix_socket_directories = '$SOCK'"
    } >> "$DATA/postgresql.conf"
  fi
}
running() { "$PGBIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; }

sub="${1:-status}"
case "$sub" in
  start)
    init_cluster
    if ! running; then
      mkdir -p "$SOCK"
      "$PGBIN/pg_ctl" -D "$DATA" -l "$LOG" -w start >/dev/null
    fi
    "$PGBIN/createdb" -h 127.0.0.1 -p "$PORT" -U "$DBUSER" "$DBNAME" 2>/dev/null || true
    "$PGBIN/createdb" -h 127.0.0.1 -p "$PORT" -U "$DBUSER" "$TESTDB" 2>/dev/null || true
    echo "PostgreSQL lokal siap: $(url)"
    echo "Database test: postgres://$DBUSER@127.0.0.1:$PORT/$TESTDB?sslmode=disable"
    ;;
  stop)
    if running; then "$PGBIN/pg_ctl" -D "$DATA" -m fast -w stop >/dev/null; fi
    echo "berhenti"
    ;;
  status)
    if running; then echo "jalan: $(url)"; else echo "mati"; fi
    ;;
  psql)
    shift
    exec "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U "$DBUSER" "$@"
    ;;
  url)
    url; echo
    ;;
  reset)
    "$PGBIN/dropdb" -h 127.0.0.1 -p "$PORT" -U "$DBUSER" --if-exists "$DBNAME"
    "$PGBIN/createdb" -h 127.0.0.1 -p "$PORT" -U "$DBUSER" "$DBNAME"
    echo "database $DBNAME dibuat ulang"
    ;;
  *)
    echo "pemakaian: $0 start|stop|status|psql|reset|url" >&2
    exit 2
    ;;
esac
