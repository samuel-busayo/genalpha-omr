#!/usr/bin/env bash
# exit on error
set -o errexit

echo "Installing npm dependencies..."
npm install --no-audit --no-fund

echo "Generating Prisma Client..."
npx prisma generate --schema=packages/db/prisma/schema.prisma || true

# ── Build API TypeScript ──────────────────────────────────────────────────────
echo "Building API TypeScript..."
cd apps/api && npm run build

echo "Build complete! (migrations handled at startup)"

