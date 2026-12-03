#!/bin/bash
# Prueba del panel del dictado por voz (v0.6.0; propuesta de recordatorio, v0.6.1; audio original, v0.6.2, con un micrófono de mentira de Chrome) en Chrome sin interfaz (puppeteer de /opt/npm-tools): toma el bloque
# de src/main.js y src/voz.js tal cual (camino web), con dependencias de mentira y un reconocimiento de voz falso.
# Uso: bash pruebas/voz/correr.sh   (desde la raíz del repo). La prueba de insertDictation (ProseMirror real) es aparte:
# bash pruebas/tablas/correr.sh pruebas/voz/insertar.mjs. La del intérprete de fechas también:
# TZ=America/Argentina/Buenos_Aires node pruebas/voz/fechas.mjs
set -e
T=/tmp/voz-prueba; mkdir -p $T/site; export NODE_PATH=/opt/npm-tools/node_modules
{
  cat <<'JS'
// Reconocimiento de voz de mentira: la prueba dispara los eventos a mano.
window.SpeechRecognition = window.webkitSpeechRecognition = class {
  constructor() { window.sr = this; this.started = false; this.stopped = false; this.aborted = false; }
  start() { this.started = true; }
  stop() { this.stopped = true; }
  abort() { this.aborted = true; setTimeout(() => this.onend?.(), 10); }
  emit(ev) { this['on' + ev]?.({}); }
  result(list) { const results = list.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f })); this.onresult?.({ results }); }
  error(e) { this.onerror?.({ error: e }); }
};
JS
  cat pruebas/voz/stubs.js
  sed -e '/^import /d' -e 's/^export //' src/voz.js
  sed -e '/^import /d' -e 's/^export //' src/fechas-voz.js
  python3 -c "import sys; s=open('src/main.js').read(); a=s.index('/* ---------- Dictado por voz (v0.6.0'); print(s[a:s.index('/* ---------- Tablas: selección de celdas sueltas', a)])"
  echo 'window.t = { newVoiceNote, startVoice, askPendingVoiceAudios, voiceAudios: () => voiceAudios };'
} > $T/site/app.js
cat src/styles.css > $T/site/styles.css
echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=400"><link rel="stylesheet" href="styles.css"><body><button id="fab"></button><button id="fab-voice" hidden></button><nav id="toolbar"><button data-cmd="voice"></button></nav><input id="note-title"><div id="view-editor"></div><div id="sheet" class="sheet"><div id="sheet-body"></div></div><script src="app.js"></script></body>' > $T/site/index.html
cp pruebas/voz/run.mjs $T/
(cd $T/site && { python3 -m http.server 8767 >/dev/null 2>&1 & echo $! > ../srv.pid; }); sleep 1
node $T/run.mjs || { kill $(cat $T/srv.pid); exit 1; }
kill $(cat $T/srv.pid) 2>/dev/null || true
