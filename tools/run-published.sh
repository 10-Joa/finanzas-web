#!/usr/bin/env bash
# Compila la versión que se publica con una dirección de API inventada y prueba la espera al servidor dormido.
# Uso: npm run test:published. Al terminar deja la dirección como estaba.
set -euo pipefail
cd "$(dirname "$0")/.."
APP=src/environments/environment.published.ts; TMP=$(mktemp -d)
cp "$APP" "$TMP/app"; cp vercel.json "$TMP/vercel"
restore() { cp "$TMP/app" "$APP"; cp "$TMP/vercel" vercel.json; rm -rf "$TMP"; }
trap restore EXIT
node tools/published.mjs https://api.example.com
npx ng build --configuration production,published --output-path dist/publicada
npx playwright test --config playwright.published.config.ts
