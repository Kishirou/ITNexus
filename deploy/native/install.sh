#!/usr/bin/env bash
# ITNexus (support site) — native install / upgrade for Ubuntu (no Docker).
# Run from the unpacked project folder:  sudo ./deploy/native/install.sh
# Re-running upgrades the app in place and keeps /etc/itnexus.env.
set -euo pipefail

APP_DIR=/opt/itnexus
ENV_FILE=/etc/itnexus.env
SRC_DIR="$(cd "$(dirname "$0")/../.." && pwd)"

[[ $EUID -eq 0 ]] || { echo "Please run with sudo."; exit 1; }
command -v node >/dev/null || { echo "Node.js 22 is not installed. See README (NodeSource)."; exit 1; }
[[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ]] || { echo "Node.js 22 or newer is needed (found $(node -v))."; exit 1; }
[[ -f "$SRC_DIR/server/public/index.html" ]] || { echo "server/public is missing: build the frontend first (in the project folder: npm ci && npm run build)."; exit 1; }

id itnexus >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin itnexus

echo "Copying files to $APP_DIR ..."
mkdir -p "$APP_DIR/data" "$APP_DIR/backups"
rm -rf "$APP_DIR/server.new"
cp -r "$SRC_DIR/server" "$APP_DIR/server.new"
rm -rf "$APP_DIR/server.new/node_modules" "$APP_DIR/server.new/tests"
(cd "$APP_DIR/server.new" && npm ci --omit=dev --no-audit --no-fund)
rm -rf "$APP_DIR/server.old"; [[ -d "$APP_DIR/server" ]] && mv "$APP_DIR/server" "$APP_DIR/server.old"
mv "$APP_DIR/server.new" "$APP_DIR/server"
chown -R itnexus:itnexus "$APP_DIR"
chmod 700 "$APP_DIR/backups"

if [[ ! -f "$ENV_FILE" ]]; then
  echo; echo "First install: a few questions for $ENV_FILE"
  read -rp "Address people will open (e.g. https://itnexus.kishirou-playground.duckdns.org): " PUBLIC_URL
  read -rp "Port [2002]: " PORT; PORT=${PORT:-2002}
  read -rp "MySQL host [127.0.0.1]: " DB_HOST; DB_HOST=${DB_HOST:-127.0.0.1}
  read -rp "MySQL database [itnexus]: " DB_NAME; DB_NAME=${DB_NAME:-itnexus}
  read -rp "MySQL user [itnexus]: " DB_USER; DB_USER=${DB_USER:-itnexus}
  read -rsp "MySQL password for $DB_USER: " DB_PASSWORD; echo
  while [[ "$DB_PASSWORD" == *"'"* ]]; do
    echo "The password may not contain a single quote ('). Use another one."
    read -rsp "MySQL password for $DB_USER: " DB_PASSWORD; echo
  done
  echo "Telegram alerts (optional, see README). Press Enter to skip; you can add them later in $ENV_FILE."
  read -rp "Telegram bot token: " TG_TOKEN
  TG_CHAT=""; [[ -n "$TG_TOKEN" ]] && read -rp "Telegram chat ID: " TG_CHAT
  TG_TOKEN=${TG_TOKEN//\'/}; TG_CHAT=${TG_CHAT//\'/}
  umask 077
  cat > "$ENV_FILE" <<ENV
PORT='$PORT'
PUBLIC_URL='$PUBLIC_URL'
APP_SECRET=$(head -c 36 /dev/urandom | base64 | tr -d '\n/+=')
APP_TZ=Asia/Jakarta
DB_HOST='$DB_HOST'
DB_PORT=3306
DB_USER='$DB_USER'
DB_PASSWORD='$DB_PASSWORD'
DB_NAME='$DB_NAME'
DB_SSL=on
TELEGRAM_BOT_TOKEN='$TG_TOKEN'
TELEGRAM_CHAT_ID='$TG_CHAT'
ENV
  chmod 600 "$ENV_FILE"
  read -rp "Create the MySQL database and user now (needs sudo mysql)? [y/N]: " MK
  if [[ "${MK,,}" == y ]]; then
    mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
FLUSH PRIVILEGES;
SQL
  fi
else
  echo "Keeping existing $ENV_FILE"
fi

echo "Updating the database ..."
(cd "$APP_DIR/server" && set -a && . "$ENV_FILE" && set +a && runuser -u itnexus -- node scripts/migrate.js)

install -m 644 "$SRC_DIR/deploy/native/itnexus.service" /etc/systemd/system/itnexus.service
install -o root -g root -m 755 "$SRC_DIR/deploy/native/backup.sh" /usr/local/sbin/itnexus-backup
install -m 644 "$SRC_DIR/deploy/native/itnexus-backup.service" /etc/systemd/system/itnexus-backup.service
install -m 644 "$SRC_DIR/deploy/native/itnexus-backup.timer" /etc/systemd/system/itnexus-backup.timer
systemctl daemon-reload
systemctl enable --now itnexus
systemctl restart itnexus
systemctl enable --now itnexus-backup.timer
sleep 2
systemctl is-active --quiet itnexus && echo "ITNexus is running." || { echo "The service did not start. See: journalctl -u itnexus -n 50"; exit 1; }
. "$ENV_FILE"
ADMINS=$(cd "$APP_DIR/server" && set -a && . "$ENV_FILE" && set +a && node -e "
import('./src/config.js').then(async ({loadConfig}) => { const {createPool} = await import('./src/db.js');
const p = createPool(loadConfig().db); const [[r]] = await p.query(\"SELECT COUNT(*) c FROM users WHERE role='admin'\"); console.log(r.c); await p.end(); })")
if [[ "$ADMINS" == "0" ]]; then
  echo; echo "No admin account yet. Creating one now."
  read -rp "Admin username [admin]: " AU; AU=${AU:-admin}
  (cd "$APP_DIR/server" && set -a && . "$ENV_FILE" && set +a && node scripts/create-admin.js --username "$AU" --name "Administrator")
fi
. "$ENV_FILE"
echo
echo "Open: $PUBLIC_URL   (staff login: $PUBLIC_URL/staff/login)"
echo "Nginx Proxy Manager: add a proxy host for that address, scheme http, forward to 172.30.0.1 port $PORT (the server as seen from the NPM container), with your SSL certificate."
echo "Backups: every night at 03:00 into $APP_DIR/backups (last 14 days). Run one now: sudo systemctl start itnexus-backup"
