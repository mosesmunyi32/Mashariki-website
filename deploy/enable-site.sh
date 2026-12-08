#!/usr/bin/env bash
# Root step for this server: install/refresh the Nginx site for masharikipavillion.online.
# Run: sudo bash deploy/enable-site.sh
# The site file already contains the Certbot TLS lines, so the certificate must exist.
set -euo pipefail
DOMAIN=masharikipavillion.online
DIR="$(cd "$(dirname "$0")" && pwd)"
SITE=/etc/nginx/sites-available/$DOMAIN.conf

if [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
  echo "No certificate for $DOMAIN yet. Get one first:"
  echo "  certbot certonly --nginx -d $DOMAIN -d www.$DOMAIN --agree-tos -m YOU@EMAIL"
  exit 1
fi

[ -f "$SITE" ] && cp "$SITE" "$SITE.bak.$(date +%Y%m%d-%H%M%S)"
cp "$DIR/nginx/$DOMAIN.conf" "$SITE"
ln -sf "$SITE" /etc/nginx/sites-enabled/$DOMAIN.conf
if nginx -t; then
  systemctl reload nginx
  echo "Done: https://$DOMAIN"
else
  echo "nginx -t failed; restoring previous site file"
  latest=$(ls -t "$SITE".bak.* 2>/dev/null | head -1)
  [ -n "$latest" ] && cp "$latest" "$SITE"
  exit 1
fi
