#!/usr/bin/env bash
# Back up, pull the latest code and redeploy. Migrations run (the `migrate`
# service) before the app and worker start.
set -euo pipefail
APP_DIR="${APP_DIR:-/home/moses/Mashariki-website}"
cd "$APP_DIR"
COMPOSE=(docker compose -f deploy/docker-compose.prod.yml --env-file .env)
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/mashariki/nightly}" ./deploy/backup.sh
git pull --ff-only
"${COMPOSE[@]}" up -d --build --remove-orphans
docker image prune -f
"${COMPOSE[@]}" ps
