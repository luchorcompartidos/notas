#!/bin/bash
# Prueba de la v0.7.8: carpetas del menú lateral arrastrando (mouse y dedo, con src/carpetas.js de verdad) y el
# corcho de Fijadas (capturas). Chrome sin interfaz con puppeteer de /opt/npm-tools. Uso: bash pruebas/carpetas/correr.sh
# (desde la raíz del repo). Deja las capturas en /tmp/carpetas-prueba.
set -e
T=/tmp/carpetas-prueba; rm -rf $T; mkdir -p $T/site; export NODE_PATH=/opt/npm-tools/node_modules
node pruebas/carpetas/logica.mjs
/opt/npm-tools/node_modules/.bin/esbuild pruebas/carpetas/harness.js --bundle --format=iife --outfile=$T/site/app.js --log-level=warning
cp src/styles.css src/corcho-*.webp $T/site/
echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="styles.css"><body><nav id="drawer" class="drawer open"><div id="drawer-body"></div></nav><script src="app.js"></script></body>' > $T/site/index.html
python3 - $T/site/fijadas.html <<'PY'
import sys, re
html = open('index.html').read()
a = html.index('<main class="scroll" id="list-scroll">'); main = html[a:html.index('</main>', a) + 7]
card = lambda t, x, c='': f'<article class="card ripple"{c}><h3 class="card-title">{t}</h3><p class="card-text">{x}</p></article>'
pinned = '<div class="grid-col">' + card('Compras', 'Yerba, pan, leche') + card('Turno médico', 'Jueves 10 hs', ' data-color="mint"') + '</div><div class="grid-col">' + card('Ideas', 'Tema nuevo para la banda<br>Letra del estribillo') + '</div>'
others = '<div class="grid-col">' + card('Varios', 'Texto suelto') + '</div><div class="grid-col">' + card('Lista', 'Una cosa', ' data-color="sand"') + '</div>'
main = main.replace('<div id="pinned-wrap" hidden>', '<div id="pinned-wrap">').replace('<div class="grid" id="grid-pinned"></div>', f'<div class="grid" id="grid-pinned">{pinned}</div>')
main = main.replace('id="others-label" hidden', 'id="others-label"').replace('<div class="grid" id="grid-others"></div>', f'<div class="grid" id="grid-others">{others}</div>')
main = re.sub(r'<div class="empty" id="empty" hidden>.*?</div>', '', main, flags=re.S)
open(sys.argv[1], 'w').write('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="styles.css"><body style="background:var(--surface)">' + main + '</body>')
PY
cp pruebas/carpetas/run.mjs $T/
(cd $T/site && { python3 -m http.server 8767 >/dev/null 2>&1 & echo $! > ../srv.pid; }); sleep 1
node $T/run.mjs || { kill $(cat $T/srv.pid); exit 1; }
kill $(cat $T/srv.pid) 2>/dev/null || true
