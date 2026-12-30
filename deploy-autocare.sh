
#!/bin/bash

# ==========================================
# AutoCare - Full Deployment Script
# Backend + Frontend + PM2 + Nginx
# ==========================================

set -Eeuo pipefail

APP_DIR="/var/www/autocare"
BACKEND_DIR="$APP_DIR/backend"
FRONTEND_DIR="$APP_DIR/web"
BRANCH="autocare-app"
PM2_APP="autocare-api"
LOG_FILE="$HOME/autocare-deploy.log"

# Logging
mkdir -p "$(dirname "$LOG_FILE")"
exec > >(tee -a "$LOG_FILE") 2>&1

trap 'status=$?; echo "ERROR: Deployment failed at line $LINENO (exit code $status)."; echo "Check log: $LOG_FILE"; exit "$status"' ERR

echo ""
echo "=========================================="
echo "       AUTOCARE DEPLOYMENT STARTED"
echo "=========================================="
echo "Date: $(date)"
echo ""

# Check required commands
for cmd in git npm node npx pm2 sudo; do
    command -v "$cmd" >/dev/null 2>&1 || {
        echo "ERROR: $cmd is not installed or not in PATH."
        exit 1
    }
done

# Check application directory
cd "$APP_DIR"

# Check Git branch
CURRENT_BRANCH=$(git branch --show-current)

if [ "$CURRENT_BRANCH" != "$BRANCH" ]; then
    echo "ERROR: Expected branch $BRANCH, found $CURRENT_BRANCH"
    exit 1
fi

# Pull latest code
echo ""
echo "[1/9] Pulling latest code..."

git pull --ff-only origin "$BRANCH"

# Backend deployment
echo ""
echo "[2/9] Installing backend dependencies..."

cd "$BACKEND_DIR"
npm install

echo ""
echo "[3/9] Checking Prisma migrations..."

npx prisma migrate status

echo ""
echo "[4/9] Applying Prisma migrations..."

npx prisma migrate deploy

echo ""
echo "[5/9] Generating Prisma Client..."

npx prisma generate

echo ""
echo "[6/9] Building backend..."

npm run build

# Build the installable Expo PWA and publish it to the PWA document root.
cd "$APP_DIR"
npm install --include=optional
npm run build:web

# Frontend deployment
echo ""
echo "[7/9] Installing frontend dependencies..."

cd "$FRONTEND_DIR"
npm install --include=optional

echo ""
echo "[8/9] Building frontend..."

npm run build

# Restart services
echo ""
echo "[9/9] Restarting application services..."

# Restart existing PM2 process
pm2 restart "$PM2_APP"

# Reload Nginx
sudo systemctl reload nginx

# Verify services
echo ""
echo "=========================================="
echo "       DEPLOYMENT VERIFICATION"
echo "=========================================="

echo ""
echo "PM2 STATUS:"
pm2 status "$PM2_APP"

echo ""
echo "NGINX STATUS:"
sudo systemctl is-active nginx

echo ""
echo "=========================================="
echo "       DEPLOYMENT SUCCESSFUL!"
echo "=========================================="

echo "Date: $(date)"
echo "Application: AutoCare"
echo "Branch: $BRANCH"
echo "Backend: Built and restarted"
echo "Frontend: Built"
echo "Nginx: Reloaded"
echo ""
echo "Deployment log: $LOG_FILE"