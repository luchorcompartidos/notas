// Leer el texto de una imagen (OCR) con Tesseract.js (v0.5.0; desde la v0.5.3 también lee la foto original como archivo).
// Todo pasa dentro del dispositivo: la imagen no sale.
// Los archivos van incluidos en la app, en ./ocr/ (los copia vite.config.js al compilar):
//   worker.min.js (de tesseract.js), tesseract-core-simd-lstm.wasm.js (núcleo WebAssembly con SIMD, solo LSTM)
//   y spa/eng.traineddata.gz (datos 4.0.0_best_int, carpeta ocr-datos/ del repo).
// La biblioteca se carga con import() solo al usarla. El worker se reutiliza y se cierra a los 2 minutos sin uso
// (libera la memoria en las tablets viejas). Se usa el núcleo con SIMD: anda desde Chromium 91 (WebView 95 en
// Android 5 y 106 en Android 6); sin SIMD, ocrSupported() da false y la app lo avisa.

import { isNative } from './native.js';

const LANGS = 'spa+eng';
const IDLE_MS = 120000;
const MAX_SIDE = 2400; // achicar fotos grandes (memoria de las tablets)
const MIN_SIDE = 1600; // agrandar las chicas: Tesseract lee mejor la letra más grande

// Detección de WebAssembly SIMD (los mismos bytes que usa wasm-feature-detect: i8x16.splat + i8x16.popcnt).
const SIMD_TEST = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11];
export function ocrSupported() {
  try {
    return typeof WebAssembly === 'object' && typeof Worker === 'function'
      && WebAssembly.validate(new Uint8Array(SIMD_TEST));
  } catch { return false; }
}

const base = () => new URL('ocr/', document.baseURI).href;
let workerP = null;
let idleTimer = null;
let progressCb = null;
let cancelCurrent = null;

const STATUS = {
  'loading tesseract core': 'Preparando el lector…',
  'initializing tesseract': 'Preparando el lector…',
  'loading language traineddata': 'Cargando español e inglés…',
  'initializing api': 'Preparando el lector…',
  'recognizing text': 'Leyendo el texto…',
};

async function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      // Versión ya armada para navegador (la de src/ es CommonJS con partes de Node).
      const mod = await import('tesseract.js/dist/tesseract.esm.min.js');
      const { createWorker } = mod.default || mod;
      const dir = base();
      return createWorker(LANGS, 1, {
        workerPath: `${dir}worker.min.js`,
        corePath: `${dir}tesseract-core-simd-lstm.wasm.js`,
        langPath: dir.replace(/\/$/, ''),
        workerBlobURL: false, // worker del mismo origen: en la web lo cubre el service worker (sin conexión)
        cacheMethod: 'none', // los datos ya están en la app (y en la web, en la caché del service worker)
        // En el APK no hay .gz: al armarlo, Android saca la extensión y guarda los datos descomprimidos (v0.5.1).
        gzip: !isNative,
        logger: (m) => progressCb?.(STATUS[m.status] || 'Preparando el lector…', m.status === 'recognizing text' ? m.progress : null),
      });
    })();
    workerP.catch(() => { workerP = null; });
  }
  return workerP;
}

export async function closeOcr() {
  clearTimeout(idleTimer);
  const p = workerP;
  workerP = null;
  if (p) { try { (await p).terminate(); } catch { /* nada */ } }
}

// Una foto que llega como archivo (Blob/File, v0.5.3): createImageBitmap respeta el giro de la cámara (EXIF) y no
// pasa por una data URL de varios MB. Si falla (formato raro), se prueba con un <img> desde una URL del archivo.
async function fromBlob(blob) {
  try {
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return { img: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close?.() };
  } catch {
    const url = URL.createObjectURL(blob);
    const img = new window.Image();
    img.src = url;
    try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }
    return { img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  }
}

// Imagen (elemento <img>, src data:, o archivo Blob/File) → PNG en escala de grises, entre MIN_SIDE y MAX_SIDE de lado mayor.
async function prepare(source) {
  if (typeof Blob !== 'undefined' && source instanceof Blob) {
    const s = await fromBlob(source);
    try { return await draw(s.img, s.w, s.h); } finally { s.done(); }
  }
  let img = source;
  if (typeof source === 'string') {
    img = new window.Image();
    img.src = source;
  }
  await img.decode();
  return draw(img, img.naturalWidth, img.naturalHeight);
}

function draw(img, w, h) {
  if (!w || !h) throw new Error('imagen vacía');
  const side = Math.max(w, h);
  const scale = side > MAX_SIDE ? MAX_SIDE / side : side < MIN_SIDE ? Math.min(2, MIN_SIDE / side) : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height); // fondo blanco para las imágenes con transparencia
  ctx.filter = 'grayscale(1)';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  // Falla (SecurityError) si la imagen viene de otro sitio sin permiso: el que llama lo avisa.
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('sin imagen'))), 'image/png'));
}

// Lee el texto. onProgress(texto, fracción 0..1 o null). Devuelve { text, confidence } o null si se canceló.
export async function readImageText(source, { onProgress } = {}) {
  if (cancelCurrent) cancelCurrent();
  clearTimeout(idleTimer);
  let cancelled = false;
  const stop = new Promise((resolve) => { cancelCurrent = () => { cancelled = true; resolve(null); }; });
  progressCb = (t, p) => { if (!cancelled) onProgress?.(t, p); };
  try {
    onProgress?.('Preparando la imagen…', null);
    const blob = await prepare(source);
    if (cancelled) return null;
    const job = (async () => {
      const worker = await getWorker();
      if (cancelled) return null;
      const r = await worker.recognize(blob, {}, { text: true });
      return { text: cleanText(r?.data?.text || ''), confidence: Math.round(r?.data?.confidence ?? 0) };
    })();
    const out = await Promise.race([job, stop]);
    if (cancelled) { await closeOcr(); return null; } // el worker sigue trabajando: se cierra
    return out;
  } finally {
    if (!cancelled) { cancelCurrent = null; progressCb = null; }
    clearTimeout(idleTimer);
    idleTimer = setTimeout(closeOcr, IDLE_MS);
  }
}

export function cancelOcr() { if (cancelCurrent) { const c = cancelCurrent; cancelCurrent = null; c(); } }

// Limpieza del texto reconocido: sin espacios al final de cada renglón y como mucho un renglón vacío seguido.
export function cleanText(t) {
  return String(t).replace(/\r/g, '').split('\n').map((l) => l.replace(/[ \t]+$/g, ''))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
