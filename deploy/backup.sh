#!/bin/sh
# Nightly backup: database dump + uploaded photos, kept for 14 days.
# Install: /etc/cron.d/mashariki-backup (runs as moses, who is in the docker group):
#   30 2 * * * moses BACKUP_DIR=/home/moses/backups/mashariki/nightly /home/moses/Mashariki-website/deploy/backup.sh >> /home/moses/backups/mashariki/backup.log 2>&1
set -eu
APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/mashariki}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H%M)"
COMPOSE="docker compose -f $APP_DIR/deploy/docker-compose.prod.yml --env-file $APP_DIR/.env"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
umask 077
# Database (custom format: restore with pg_restore, see DEPLOY.md §8).
$COMPOSE exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  > "$BACKUP_DIR/db-$STAMP.dump.partial"
mv "$BACKUP_DIR/db-$STAMP.dump.partial" "$BACKUP_DIR/db-$STAMP.dump"
# Uploaded photos.
$COMPOSE exec -T app tar -czf - -C /app uploads > "$BACKUP_DIR/uploads-$STAMP.tar.gz.partial"
mv "$BACKUP_DIR/uploads-$STAMP.tar.gz.partial" "$BACKUP_DIR/uploads-$STAMP.tar.gz"
# Retention.
find "$BACKUP_DIR" -type f \( -name 'db-*.dump' -o -name 'uploads-*.tar.gz' -o -name '*.partial' \) \
  -mtime +"$KEEP_DAYS" -delete
echo "$(date -Is) backup ok: db-$STAMP.dump uploads-$STAMP.tar.gz"
