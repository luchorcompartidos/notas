#!/bin/bash
# Prueba de la app ENTERA (armada con Vite, como en el CI) en Chrome y en el modo «sin cuenta» (no necesita Firebase).
# Uso, desde la raíz del repo: bash pruebas/app/correr.sh [prueba.mjs]   (por defecto, tableros.mjs)
# Arma en /tmp/anote-app: la primera vez hace npm install (~35 s, 390 MB); después reutiliza node_modules.
# Deja las capturas en /tmp/anote-app/capturas.
set -e
P="$(pwd)/pruebas/app/${1:-tableros.mjs}"
mkdir -p /tmp/anote-app
rm -rf /tmp/anote-app/src /tmp/anote-app/public /tmp/anote-app/ocr-datos /tmp/anote-app/dist /tmp/anote-app/capturas
cp -r src public ocr-datos index.html vite.config.js package.json /tmp/anote-app/
cd /tmp/anote-app
mkdir -p capturas
[ -d node_modules/vite ] || npm install --no-audit --no-fund --loglevel=error
VITE_APP_VERSION=99.0.0 npx vite build --logLevel=error  # versión alta: que no avise que hay una nueva
(cd dist && { python3 -m http.server 8792 >/dev/null 2>&1 & echo $! > /tmp/anote-app/srv.pid; })
trap 'kill "$(cat /tmp/anote-app/srv.pid)" 2>/dev/null' EXIT
sleep 1
node "$P"
