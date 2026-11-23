#!/usr/bin/env bash
# exit on error
set -o errexit

echo "Installing npm dependencies (including build/dev dependencies)..."
npm ci --include=dev --no-audit --no-fund || npm install --include=dev --no-audit --no-fund

echo "Generating Prisma Client (v6.19.3)..."
npx prisma@6.19.3 generate --schema=packages/db/prisma/schema.prisma

echo "Building shared @repo/omr-core package..."
npm run build --workspace=@repo/omr-core

echo "Building Companion API TypeScript..."
npm run build --workspace=api

echo "Render build complete! (database sync handled at startup)"

