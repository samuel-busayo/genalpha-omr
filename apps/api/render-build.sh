#!/usr/bin/env bash
# exit on error
set -o errexit

echo "Installing npm dependencies..."
npm install

echo "Installing Playwright browsers inside node_modules so Render persists it..."
export PLAYWRIGHT_BROWSERS_PATH=0
npx playwright install chromium

npm run build
