#!/usr/bin/env bash
# Render startup script — fast path: only migrations + server start
set -o errexit

echo "[startup] Running database migrations..."
cd /opt/render/project/src
npx prisma db push --schema=packages/db/prisma/schema.prisma --accept-data-loss || npx prisma migrate deploy --schema=packages/db/prisma/schema.prisma
echo "[startup] Migrations complete."

echo "[startup] Starting OMR API server..."
node apps/api/dist/server.js

