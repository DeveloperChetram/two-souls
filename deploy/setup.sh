#!/usr/bin/env bash
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR=/opt/two-souls
APP_USER=twosouls
PORT=8080
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

say()  { printf '\n\03[1;35m==> %s\03[0m\n' "$*"; }
fail() { printf '\n\03[1;31mERROR: %s\03[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "run with sudo: sudo bash $0 $DOMAIN"
command -v apt-get >/dev/null || fail "this script supports Ubuntu/Debian (apt) only"

NODE_MAJOR=0; command -v node >/dev/null && NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  say "Installing Node.js 22"
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

say "Installing built Two Souls app to $APP_DIR"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin "$APP_USER"
rm -rf "$APP_DIR"
install -d -m 755 "$APP_DIR"
cp -r "$SRC/server" "$SRC/application" "$SRC/shared" "$SRC/package.json" "$APP_DIR/"
[ -f "$APP_DIR/.env" ] || cp "$SRC/.env.example" "$APP_DIR/.env"
npm --prefix "$APP_DIR/server" ci --omit=dev
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

if [ -n "$DOMAIN" ]; then BIND=127.0.0.1; else BIND=0.0.0.0; fi
say "Writing systemd service (listening on $BIND:$PORT)"
cat > /etc/systemd/system/two-souls.service <<EOF
[Unit]
Description=Two Souls NestJS + React server
After=network.target mongod.service

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR/server
Environment=NODE_ENV=production
Environment=PORT=$PORT
Environment=HOST=$BIND
Environment=SERVE_STATIC=true
EnvironmentFile=-$APP_DIR/.env
ExecStart=$(command -v node) $APP_DIR/server/dist/server/src/main.js
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable two-souls >/dev/null 2>&1
systemctl restart two-souls
sleep 2
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/api/health" || fail "service is not responding on /api/health"

if [ -n "$DOMAIN" ]; then
  say "Configuring Caddy for $DOMAIN"
  CF=/etc/caddy/Caddyfile
  cat > "$CF" <<EOF
$DOMAIN {
	encode gzip
	reverse_proxy 127.0.0.1:$PORT
}
EOF
  systemctl enable caddy >/dev/null 2>&1
  systemctl reload caddy || systemctl restart caddy
  say "Done! Open https://$DOMAIN"
else
  say "Done! Open http://$(hostname -I | awk '{print $1}'):$PORT"
fi
