#!/bin/sh
# LOCAL ONLY. Runs inside the dev container.
set -e
node scripts/local-proxy.mjs 55321 &
# Refresh dependencies only when the lockfile changed since the image was built.
sum=$(md5sum package-lock.json | cut -d' ' -f1)
if [ "$(cat node_modules/.lock-sum 2>/dev/null)" != "$sum" ]; then
  npm install --no-audit --no-fund
  echo "$sum" > node_modules/.lock-sum
fi
node scripts/copy-ocr-assets.mjs
exec node_modules/.bin/next dev -H 0.0.0.0 -p 3000
