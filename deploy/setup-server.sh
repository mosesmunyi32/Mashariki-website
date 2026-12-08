#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 22.04/24.04 server for Mashariki Pavilion.
# Usage (as root):  bash setup-server.sh yourdomain.com you@email.com
set -euo pipefail
DOMAIN="${1:?usage: setup-server.sh DOMAIN EMAIL}"
EMAIL="${2:?usage: setup-server.sh DOMAIN EMAIL}"
REPO="${REPO:-https://github.com/mosesmunyi32/Mashariki-website.git}"
APP_DIR="${APP_DIR:-/home/moses/Mashariki-website}"
APP_USER="${APP_USER:-moses}"   # owns the checkout, runs backups (must be in the docker group)
APP_PORT="${APP_PORT:-3000}"   # change if another app already uses 3000

[ "$(id -u)" = 0 ] || { echo "Run as root (sudo -i)"; exit 1; }

echo "==> System packages"
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl git ufw nginx certbot python3-certbot-nginx unattended-upgrades fail2ban

echo "==> Docker Engine"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

echo "==> Swap (Next.js builds need memory on small servers)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Firewall: SSH, HTTP, HTTPS only"
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo "==> Code"
id "$APP_USER" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$APP_USER"
usermod -aG docker "$APP_USER"
if [ ! -d "$APP_DIR/.git" ]; then sudo -u "$APP_USER" git clone "$REPO" "$APP_DIR"; fi
if [ ! -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/deploy/.env.production.example" "$APP_DIR/.env"
  gen() { openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48; }
  sed -i "s|^PUBLIC_BASE_URL=.*|PUBLIC_BASE_URL=https://$DOMAIN|" "$APP_DIR/.env"
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(gen)|" "$APP_DIR/.env"
  sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$(gen)|" "$APP_DIR/.env"
  sed -i "s|CHANGE-yourdomain.com|$DOMAIN|g" "$APP_DIR/.env"
  sed -i "s|^APP_PORT=.*|APP_PORT=$APP_PORT|" "$APP_DIR/.env"
  chown "$APP_USER:$APP_USER" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
  echo "   Created $APP_DIR/.env with generated secrets. Add SMTP and Pesapal values later."
fi

echo "==> Nginx"
cp "$APP_DIR/deploy/mashariki-proxy.conf" /etc/nginx/snippets/mashariki-proxy.conf
sed -e "s/example\.com/$DOMAIN/g" -e "s/127\.0\.0\.1:3000/127.0.0.1:$APP_PORT/" "$APP_DIR/deploy/nginx.conf" > /etc/nginx/sites-available/mashariki
ln -sf /etc/nginx/sites-available/mashariki /etc/nginx/sites-enabled/mashariki
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "==> Build and start the app"
cd "$APP_DIR"
sudo -u "$APP_USER" docker compose -f deploy/docker-compose.prod.yml --env-file .env up -d --build

echo "==> HTTPS certificate (DNS for $DOMAIN and www.$DOMAIN must already point here)"
if certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" --redirect --agree-tos -m "$EMAIL" --non-interactive; then
  echo "   TLS enabled. Certbot renews automatically."
else
  echo "   !! Certbot failed — probably DNS has not propagated yet. Re-run later:"
  echo "      certbot --nginx -d $DOMAIN -d www.$DOMAIN --redirect -m $EMAIL --agree-tos"
fi

echo "==> Nightly backups at 02:30"
chmod +x "$APP_DIR/deploy/backup.sh"
BACKUP_DIR="${BACKUP_DIR:-/home/$APP_USER/backups/mashariki/nightly}"
echo "30 2 * * * $APP_USER BACKUP_DIR=$BACKUP_DIR $APP_DIR/deploy/backup.sh >> /home/$APP_USER/backups/mashariki/backup.log 2>&1" > /etc/cron.d/mashariki-backup
sudo -u "$APP_USER" mkdir -p "$BACKUP_DIR"

echo "Done. Visit https://$DOMAIN  —  health: https://$DOMAIN/api/health"
