#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:?usage: $0 user@host [domain]}"
DOMAIN="${2:-}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> Building server and application locally"
npm --prefix "$HERE" run build

echo "==> Uploading to $TARGET:~/two-souls-application"
ssh "$TARGET" 'mkdir -p ~/two-souls-application/deploy'
rsync -az --delete \
  --exclude 'node_modules' \
  --exclude '.git' \
  "$HERE/server" "$HERE/application" "$HERE/shared" "$HERE/package.json" "$HERE/.env.example" "$TARGET:~/two-souls-application/"
scp -q "$HERE/deploy/setup.sh" "$TARGET:~/two-souls-application/deploy/"

echo "==> Running setup on server"
ssh -t "$TARGET" "sudo bash ~/two-souls-application/deploy/setup.sh $DOMAIN"
