#!/bin/bash

set -Eeuo pipefail

APP_DIR="/var/www/autocare-pwa"
BRANCH="autocare-pwa"
LOG_FILE="$HOME/autocare-pwa-deploy.log"

mkdir -p "$(dirname "$LOG_FILE")"
exec > >(tee -a "$LOG_FILE") 2>&1

trap 'status=$?; echo "ERROR: PWA deployment failed at line $LINENO (exit code $status)."; exit "$status"' ERR

echo "Starting Autocare PWA deployment..."
echo "Date: $(date)"

for cmd in git npm node npx sudo nginx; do
    command -v "$cmd" >/dev/null 2>&1 || {
        echo "ERROR: Required command not found: $cmd"
        exit 1
    }
done

cd "$APP_DIR"

echo "Fetching latest changes..."
git fetch origin

echo "Checking out PWA branch..."
git switch "$BRANCH"

echo "Pulling latest code..."
git pull --ff-only origin "$BRANCH"

echo "Installing dependencies..."
npm install --include=optional

echo "Building PWA..."
npm run build:web

echo "Checking PWA output..."
test -f dist/index.html
test -f dist/manifest.webmanifest
test -f dist/pwa-icon-192.png
test -f dist/pwa-icon-512.png
test -f dist/apple-touch-icon.png
test -f dist/sw.js

grep -q '"name": "Autocare"' dist/manifest.webmanifest
grep -q '"short_name": "Autocare"' dist/manifest.webmanifest
grep -q "navigator.serviceWorker.register('/sw.js?v=6')" dist/index.html

echo "Configuring PWA MIME types..."
if ! grep -q 'application/manifest+json' /etc/nginx/mime.types; then
    sudo sed -i '/application\/javascript.*js;/a\\    application/manifest+json                   webmanifest;' /etc/nginx/mime.types
fi

echo "Testing Nginx..."
sudo nginx -t

echo "Reloading Nginx..."
sudo systemctl reload nginx

echo "PWA deployment completed successfully!"
