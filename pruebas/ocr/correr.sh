#!/bin/bash
# Prueba de src/ocr.js en Chrome sin interfaz (puppeteer de /opt/npm-tools), con Tesseract.js real bajado de GitHub.
# Uso: bash pruebas/ocr/correr.sh   (desde la raíz del repo). Deja todo en /tmp/ocr-prueba.
set -e
R=$(pwd); T=/tmp/ocr-prueba; G=$T/gh; mkdir -p $T/site/ocr $G
E=/opt/npm-tools/node_modules/.bin/esbuild; export NODE_PATH=/opt/npm-tools/node_modules
[ -d $G/tesseract.js ] || GIT_LFS_SKIP_SMUDGE=1 git clone -q --depth 1 https://github.com/naptha/tesseract.js $G/tesseract.js
[ -d $G/tesseract.js-core ] || GIT_LFS_SKIP_SMUDGE=1 git clone -q --depth 1 https://github.com/naptha/tesseract.js-core $G/tesseract.js-core
cp -r pruebas/ocr/shims $T/ && cp pruebas/ocr/run.mjs $T/
echo "import T from '$G/tesseract.js/src/index.js'; export default T;" > $T/shims/tess.js
# ocr.js importa ./native.js (Capacitor, desde la v0.5.1): en la prueba va una copia con isNative = false.
sed "s#from './native.js'#from './shims/native.js'#" $R/src/ocr.js > $T/ocr.js
echo "export const isNative = false;" > $T/shims/native.js
echo "import * as o from './ocr.js'; window.ocr = o;" > $T/entry.js
cd $T
$E $G/tesseract.js/src/worker-script/browser/index.js --bundle --format=iife --platform=browser --log-level=warning --define:global=self \
  --alias:idb-keyval=./shims/idb.js --alias:wasm-feature-detect=./shims/wfd.js --alias:zlibjs=./shims/zlib.js \
  --alias:bmp-js=./shims/bmp.js --alias:is-url=./shims/isurl.js --outfile=site/ocr/worker.min.js
$E entry.js --bundle --format=esm --platform=browser --log-level=warning --define:global=window \
  --alias:tesseract.js/dist/tesseract.esm.min.js=./shims/tess.js --alias:is-url=./shims/isurl.js --outfile=site/app.js
cp $G/tesseract.js-core/tesseract-core-simd-lstm.wasm.js $R/ocr-datos/*.gz site/ocr/
python3 $R/pruebas/ocr/imagen.py site/ticket.webp
echo '<!doctype html><meta charset="utf-8"><body><img id="i" src="ticket.webp"><script type="module" src="app.js"></script></body>' > site/index.html
(cd site && { python3 -m http.server 8765 >/dev/null 2>&1 & echo $! > ../srv.pid; }); sleep 1
node run.mjs; kill $(cat srv.pid) 2>/dev/null || true
