#!/usr/bin/env bash
set -e

# GenAlpha OMR database seeder script.
# This script wraps the `cargo run --bin seed` command and ensures it only runs in development.

echo "Running GenAlpha OMR database seed..."

# Ensure we're running from the project root or backend dir
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" &> /dev/null && pwd)
cd "$SCRIPT_DIR/.."

export APP_ENV=development

# Run the seed binary
cargo run --bin seed

echo "Done."
