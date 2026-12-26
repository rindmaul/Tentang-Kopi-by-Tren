#!/bin/sh
# Deploy stack production Tentang Kopi (project Compose terpisah).
#
#   sh deploy/deploy-prod.sh [--skip-smoke]
#
# Memakai .env.production, project tentang-kopi-prod, dan override
# docker-compose.prod.yml (Caddy host-guard + env_file production).
# Stack sandbox (deploy/.env, project tentang-kopi) tidak disentuh.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$SCRIPT_DIR" || exit 1

ENV_FILE=${ENV_FILE:-.env.production}
COMPOSE_PROJECT=${COMPOSE_PROJECT:-tentang-kopi-prod}
COMPOSE_OVERRIDE=${COMPOSE_OVERRIDE:-docker-compose.prod.yml}
export ENV_FILE COMPOSE_PROJECT COMPOSE_OVERRIDE

exec sh ./deploy.sh --mode tunnel "$@"
