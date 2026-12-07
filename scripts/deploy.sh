#!/usr/bin/env bash
# Build and publish dist/ to the gh-pages branch (GitHub Pages: Deploy from a branch → gh-pages / root).
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
tmp=$(mktemp -d); cp -r dist/. "$tmp"; touch "$tmp/.nojekyll"
cd "$tmp" && git init -q -b gh-pages && git add -A && git commit -qm "Deploy $(date -u +%F)" && git push -f "$(git -C "$OLDPWD" remote get-url origin)" gh-pages
