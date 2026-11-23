#!/usr/bin/env bash
# Render startup script — schema sync & Companion API launch
set -o errexit

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "[startup] Synchronizing database schema (Prisma 6.19.3)..."
if [ -d "packages/db/prisma/migrations" ] && [ "$(ls -A packages/db/prisma/migrations 2>/dev/null)" ]; then
  npx prisma@6.19.3 migrate deploy --schema=packages/db/prisma/schema.prisma
else
  npx prisma@6.19.3 db push --schema=packages/db/prisma/schema.prisma
fi
echo "[startup] Database schema synchronized."

echo "[startup] Starting GenAlpha OMR Companion API..."
node --import tsx apps/api/dist/server.js

