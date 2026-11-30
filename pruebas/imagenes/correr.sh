#!/bin/bash
# Prueba del menú de imágenes (v0.5.4): visor (zoom y mover), pasar a PNG/JPEG, copiar al portapapeles y descargar,
# en Chrome sin interfaz (puppeteer de /opt/npm-tools). Toma el bloque de src/main.js tal cual, con dependencias de mentira.
# Uso: bash pruebas/imagenes/correr.sh   (desde la raíz del repo). Deja todo en /tmp/img-prueba.
set -e
R=$(pwd); T=/tmp/img-prueba; mkdir -p $T/site; export NODE_PATH=/opt/npm-tools/node_modules
{
  cat pruebas/imagenes/stubs.js
  python3 -c "import sys; s=open('src/main.js').read(); a=s.index('/* ---------- Imágenes: ver en grande, copiar'); print(s[a:s.index('// Posición (en el documento) del nodo imagen', a)])"
  echo 'window.t = { openImageViewer, closeImageViewer, imageAction, imageToBlob, imageFileBlob, imageFileName, getViewer: () => viewer };'
} > $T/site/app.js
cat src/styles.css > $T/site/styles.css
python3 - $T/site/foto.webp <<'PY'
import sys; from PIL import Image, ImageDraw
im = Image.new('RGB', (1280, 853), (230, 240, 255)); d = ImageDraw.Draw(im)
for i in range(0, 1280, 80): d.line([(i, 0), (i, 853)], fill=(120, 140, 200), width=3)
d.rectangle([500, 300, 780, 550], fill=(200, 40, 60)); im.save(sys.argv[1], 'WEBP', quality=80)
PY
echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=400"><link rel="stylesheet" href="styles.css"><body><img id="i" src="foto.webp" style="width:300px"><script src="app.js"></script></body>' > $T/site/index.html
cp pruebas/imagenes/run.mjs $T/
(cd $T/site && { python3 -m http.server 8766 >/dev/null 2>&1 & echo $! > ../srv.pid; }); sleep 1
node $T/run.mjs || { kill $(cat $T/srv.pid); exit 1; }
kill $(cat $T/srv.pid) 2>/dev/null || true
