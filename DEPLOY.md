# Deploying Mashariki Pavilion (Ubuntu 22.04 / 24.04)

The production stack is `deploy/docker-compose.prod.yml`:

| Service   | What it does |
|-----------|--------------|
| `db`      | PostgreSQL 16. No published port, so only the app and worker can reach it. |
| `migrate` | Runs `prisma migrate deploy` and exits. The app and worker wait for it, so every deploy migrates first. |
| `app`     | The Next.js server on `127.0.0.1:3000`. It is reachable only through Nginx. |
| `worker`  | Payment reconciliation, hold expiry and email delivery. It runs every 2 minutes. |

Nginx on the host handles HTTPS (Let's Encrypt via certbot) and proxies to the app. All money is in **USD**. Prices were converted from KES at **133 KES = 1 USD** on 2026-12-08. Staff can change prices in `/admin`.

> Commands that start with `sudo` need an account with admin rights. Lines starting with `#` are comments.

## 1. Server and DNS

- A VPS with at least 2 GB RAM, 2 vCPU and 20 GB disk.
- Point the domain's **A record** (and `www`, if used) at the server's public IP.
- Open ports 22, 80 and 443 only:

```sh
sudo ufw allow OpenSSH      # keep SSH reachable
sudo ufw allow 'Nginx Full' # ports 80 + 443 (available once nginx is installed)
sudo ufw enable
```

## 2. Install Docker, Nginx and certbot

```sh
sudo apt update && sudo apt install -y ca-certificates curl git nginx certbot python3-certbot-nginx
curl -fsSL https://get.docker.com | sudo sh   # Docker Engine + Compose plugin
sudo usermod -aG docker $USER                 # run docker without sudo (log out and back in)
```

## 3. Get the code and create `.env`

```sh
sudo mkdir -p /home/moses/Mashariki-website && sudo chown $USER: /home/moses/Mashariki-website
git clone <your repository URL> /home/moses/Mashariki-website
cd /home/moses/Mashariki-website
cp .env.example .env
chmod 600 .env          # only your user can read the secrets
nano .env
```

Set at least these values. Generate secrets with `openssl rand -base64 36`, and never reuse the development values.

```text
NODE_ENV=production
PUBLIC_BASE_URL=https://your-domain.example      # no trailing slash
POSTGRES_USER=mashariki
POSTGRES_PASSWORD=<long random value>
POSTGRES_DB=mashariki
SESSION_SECRET=<at least 32 random characters>
PESAPAL_ENV=sandbox                              # switch to live in step 9
PESAPAL_CONSUMER_KEY=...
PESAPAL_CONSUMER_SECRET=...
PAYMENT_PROVIDER=pesapal
SMTP_HOST=... SMTP_PORT=587 SMTP_USER=... SMTP_PASS=... SMTP_FROM="Mashariki Pavilion <bookings@your-domain.example>"
ADMIN_NOTIFY_EMAILS=frontdesk@your-domain.example
```

You don't need to set `DATABASE_URL`: the compose file builds it from the `POSTGRES_*` values. `PESAPAL_ENV=mock` is refused in production.

## 4. Build and start

```sh
cd /home/moses/Mashariki-website
docker compose -f deploy/docker-compose.prod.yml --env-file .env up -d --build
docker compose -f deploy/docker-compose.prod.yml --env-file .env ps     # app "healthy", worker "Up"
curl -s http://127.0.0.1:3000/api/health                                 # {"status":"ok",...}
```

Load the starting catalogue once: room types, rooms, venues, menu and settings. Re-running it never overwrites your edits.

```sh
docker compose -f deploy/docker-compose.prod.yml --env-file .env run --rm app npx tsx prisma/seed.ts
```

Create your admin login. It asks for email, name and a hidden password of at least 12 characters:

```sh
docker compose -f deploy/docker-compose.prod.yml --env-file .env run --rm app npx tsx scripts/create-admin.ts
```

Run the same command again to reset a forgotten admin password. Add other staff from **/admin → Staff users**.

> Tip: `alias dc='docker compose -f /home/moses/Mashariki-website/deploy/docker-compose.prod.yml --env-file /home/moses/Mashariki-website/.env'` shortens the commands below.

## 5. Nginx and HTTPS

```sh
sudo cp deploy/mashariki-proxy.conf /etc/nginx/snippets/mashariki-proxy.conf
sudo cp deploy/nginx.conf /etc/nginx/sites-available/mashariki
sudo sed -i 's/example.com/your-domain.example/g' /etc/nginx/sites-available/mashariki
sudo ln -s /etc/nginx/sites-available/mashariki /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx                    # -t checks the config first
sudo certbot --nginx -d your-domain.example -d www.your-domain.example --redirect
```

certbot adds the certificate and the http→https redirect, and installs a renewal timer. Test renewal with `sudo certbot renew --dry-run`.

The proxy snippet *overwrites* `X-Forwarded-For` with the visitor's real IP. Keep it that way: login and form rate limits rely on it.

**Cloudflare Tunnel instead of Nginx:** you can point `cloudflared` at `http://localhost:3000` and skip steps 5 and the ufw 80/443 rules. Set `PUBLIC_BASE_URL` to the tunnel's https hostname.

## 6. Pesapal IPN

Pesapal must be able to reach `https://your-domain.example/api/pesapal/ipn`. Register it once:

```sh
dc run --rm app npx tsx scripts/register-ipn.ts
```

The returned id is stored automatically. The first checkout also registers it if you skip this step. Check it in **/admin → Settings → Pesapal → Test connection**.

## 7. Nightly backups (14-day retention)

```sh
mkdir -p ~/backups/mashariki/nightly
# 02:30 every night, as moses (in the docker group, so no root needed):
echo '30 2 * * * moses BACKUP_DIR=/home/moses/backups/mashariki/nightly /home/moses/Mashariki-website/deploy/backup.sh >> /home/moses/backups/mashariki/backup.log 2>&1' | sudo tee /etc/cron.d/mashariki-backup
```

Each night `deploy/backup.sh` writes `db-<date>.dump` (pg_dump custom format) and `uploads-<date>.tar.gz` (staff-uploaded photos), and deletes copies older than 14 days. Run it once by hand to test: `BACKUP_DIR=~/backups/mashariki/nightly ./deploy/backup.sh`. Copy the backup folder off the server regularly, for example with `rclone` or `rsync` to another machine.

## 8. Restoring a backup

```sh
dc stop app worker
dc exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < /var/backups/mashariki/db-YYYY-MM-DD_HHMM.dump
dc run --rm --no-deps -T app sh -c 'tar -xzf - -C /app' < /var/backups/mashariki/uploads-YYYY-MM-DD_HHMM.tar.gz
dc up -d
```

## 9. Going live with Pesapal

1. Complete one paid sandbox booking on the real domain (`PESAPAL_ENV=sandbox`). Sandbox test cards that worked on 2026-12-08: Mastercard `5200 0000 0000 2235`, Visa `4000 0000 0000 1091`, any future expiry, CVV `123`.
2. In **/admin**, confirm room prices, menu prices, the delivery fee, business details and the cancellation policy.
3. Ask Pesapal to confirm the items below (see the message in HANDOFF.md):
   - USD settlement on your merchant account
   - non-3-D Secure ("2D") card acceptance, if you want it
   - your live keys
4. Edit `.env`:

   ```text
   PESAPAL_ENV=live
   PESAPAL_CONSUMER_KEY=<live key>
   PESAPAL_CONSUMER_SECRET=<live secret>
   PESAPAL_IPN_ID=                      # leave empty; it registers against the live URL
   PESAPAL_USD_ENABLED=true             # only after Pesapal confirms USD
   ROOM_BOOKING_LIVE_ENABLED=true
   DELIVERY_LIVE_ENABLED=true           # food delivery
   ```

5. Apply the change with `dc up -d`, which recreates the containers with the new `.env`. Register the live IPN (step 6), then **Test connection** in Settings.
6. Make one small real payment, refund it from the booking page in /admin, and watch it arrive.

Sandbox and live bookings are kept apart: each payment records its environment, and test bookings never become live ones.

## 10. Updating

```sh
cd /home/moses/Mashariki-website
sudo ./deploy/backup.sh                 # safety copy first
git pull
dc up -d --build                        # rebuilds, migrates, restarts
dc logs -f --tail=100 app worker        # Ctrl+C to stop following
docker image prune -f                   # remove old image layers
```

## Troubleshooting

- **App unhealthy:** check `dc logs app`. Usually `SESSION_SECRET` is missing or too short, or `PUBLIC_BASE_URL` is wrong.
- **Payments stay pending:** check `dc logs worker` and that `https://your-domain/api/pesapal/ipn` is reachable from outside. Staff can click **Check status** on the booking page.
- **Upload fails:** the photo limit is 5 MB. Nginx allows 8 MB (`client_max_body_size`).
- **Docker says "cannot stop container: permission denied":** some Ubuntu releases ship an AppArmor profile that blocks Docker from signalling containers. `sudo systemctl restart docker`, or `sudo aa-remove-unknown` followed by a Docker restart, usually clears it.
