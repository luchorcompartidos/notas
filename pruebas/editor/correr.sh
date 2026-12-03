#!/bin/bash
# Prueba del editor real de ANote (src/editor.js: createEditor, Tab, casillas…) con Tiptap 2 y ProseMirror reales en Chrome sin interfaz.
# No hace falta npm: baja una vez el código fuente de Tiptap (v2.27.1) y de ProseMirror desde GitHub a /tmp y arma el paquete con el
# esbuild de /opt/npm-tools; puppeteer de /opt/npm-tools. Yjs, Link y Collaboration son de mentira.
# Uso (desde la raíz del repo): bash pruebas/editor/correr.sh pruebas/editor/tab-casillas.cjs
set -e
REPO=$(cd "$(dirname "$0")/../.." && pwd); H=$REPO/pruebas/editor; T=/tmp/editor-prueba
[ -d /tmp/tiptap ] || git clone --depth 1 -q --branch v2.27.1 https://github.com/ueberdosis/tiptap /tmp/tiptap
mkdir -p /tmp/pm
for r in ProseMirror/prosemirror-model ProseMirror/prosemirror-state ProseMirror/prosemirror-transform ProseMirror/prosemirror-view ProseMirror/prosemirror-keymap ProseMirror/prosemirror-tables ProseMirror/prosemirror-commands ProseMirror/prosemirror-schema-list ProseMirror/prosemirror-history ProseMirror/prosemirror-inputrules ProseMirror/prosemirror-dropcursor ProseMirror/prosemirror-gapcursor marijnh/orderedmap marijnh/w3c-keyname marijnh/rope-sequence; do
  n=${r#*/}; [ -d /tmp/pm/$n ] || git clone --depth 1 -q https://github.com/$r /tmp/pm/$n
done
mkdir -p $T && node $H/build.cjs $H/app.mjs $T/app.js
cp $REPO/src/styles.css $T/
echo '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="styles.css"><body><div id="ed" style="padding:20px;width:500px"></div><script src="app.js"></script></body>' > $T/index.html
node "$1"
