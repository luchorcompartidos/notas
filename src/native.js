// Integración con Android. En la web todas estas funciones no hacen nada.
import { Capacitor, registerPlugin, CapacitorHttp } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';

export const isNative = Capacitor.isNativePlatform();
const safe = (p) => { try { p?.catch?.(() => {}); } catch { /* nada */ } };

export function initNative({ onBack }) {
  document.documentElement.classList.toggle('native', isNative);
  setupKeyboardInsets();
  if (!isNative) return;
  App.addListener('backButton', () => onBack());
  safe(StatusBar.setOverlaysWebView({ overlay: false }));
  setTimeout(() => safe(SplashScreen.hide({ fadeOutDuration: 200 })), 50);
}

export function setStatusBar(hexColor, dark) {
  if (!isNative) return;
  safe(StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }));
  safe(StatusBar.setBackgroundColor({ color: hexColor }));
}

export function haptic() {
  if (isNative) safe(Haptics.impact({ style: ImpactStyle.Light }));
}

export function minimizeApp() {
  if (!isNative) return;
  App.minimizeApp().catch(() => App.exitApp());
}

/*
 * Teclado: la barra de formato tiene que quedar justo arriba del teclado.
 * --kb = cuánto tapa el teclado (0 si Android ya achicó la pantalla).
 */
function setupKeyboardInsets() {
  const root = document.documentElement;
  let baseHeight = window.innerHeight;
  let kbOpen = false;
  let lastKb = 0;

  const set = (px) => {
    const v = Math.max(0, Math.round(px));
    root.style.setProperty('--kb', `${v}px`);
    root.classList.toggle('kb-open', kbOpen || v > 0);
    window.dispatchEvent(new CustomEvent('kbchange', { detail: { open: kbOpen || v > 0 } }));
  };

  const viewportOverlap = () => {
    const vv = window.visualViewport;
    return vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  };

  window.addEventListener('resize', () => {
    if (!kbOpen) baseHeight = window.innerHeight;
    if (isNative && kbOpen) set(window.innerHeight < baseHeight - 80 ? 0 : lastKb);
  });

  if (!isNative) {
    // Web en el celular: el teclado achica solo la "vista visible".
    window.visualViewport?.addEventListener('resize', () => {
      const o = viewportOverlap();
      kbOpen = o > 80 || window.innerHeight < baseHeight - 80;
      set(o);
    });
    return;
  }

  const onShow = (info) => {
    kbOpen = true;
    lastKb = info?.keyboardHeight || 0;
    requestAnimationFrame(() => {
      const resized = window.innerHeight < baseHeight - 80;
      set(resized ? 0 : lastKb);
    });
  };
  const onHide = () => { kbOpen = false; set(0); };
  Keyboard.addListener('keyboardWillShow', onShow);
  Keyboard.addListener('keyboardDidShow', onShow);
  Keyboard.addListener('keyboardWillHide', onHide);
  Keyboard.addListener('keyboardDidHide', () => { onHide(); baseHeight = window.innerHeight; });
}

/* ---------- "Compartir con…", widget y accesos directos (plugin propio IntentBridge) ---------- */
const IntentBridge = registerPlugin('IntentBridge');

export function listenIntents(cb) {
  if (!isNative) {
    // Web instalada: accesos directos del manifiesto (?accion=nota|lista|buscar|dictar)
    const a = new URLSearchParams(location.search).get('accion');
    if (a) {
      history.replaceState(null, '', location.pathname + location.hash);
      cb({ kind: { nota: 'note', lista: 'list', buscar: 'search', dictar: 'dictate' }[a] || 'note' });
    }
    return;
  }
  IntentBridge.addListener('intentReceived', (data) => cb(data)).catch(() => {});
  IntentBridge.getPending().then((r) => { if (r && r.data) cb(r.data); }).catch(() => {});
}

// Acceso directo «Dictar nota» en la pantalla de inicio (v0.6.2, solo en el APK) → 'ok' | 'unsupported' | 'old' | 'error'.
// 'old' = APK anterior a la v0.6.2 (no trae el método).
export async function pinDictateShortcut() {
  if (!isNative) return 'unsupported';
  try {
    const r = await IntentBridge.agregarAccesoDictar();
    return r?.ok ? 'ok' : 'unsupported';
  } catch (e) {
    return /not implemented|no implementado|UNIMPLEMENTED/i.test(`${e?.code} ${e?.message}`) ? 'old' : 'error';
  }
}

// Descarga una página sin la restricción del navegador (solo en el APK)
export async function nativeGet(url) {
  if (!isNative) return null;
  const res = await CapacitorHttp.get({
    url, responseType: 'text', connectTimeout: 8000, readTimeout: 8000,
    headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36', Accept: 'text/html' },
  });
  return typeof res.data === 'string' ? res.data : '';
}

/* ---------- Portapapeles del sistema (copiar y pegar celdas de tablas) ---------- */
// En el APK se usa el plugin propio "Portapapeles": la WebView no deja leer el portapapeles desde JavaScript.
const Portapapeles = registerPlugin('Portapapeles');

export async function clipboardWrite(text) {
  if (isNative) {
    try { await Portapapeles.escribir({ texto: text }); return true; } catch { /* se prueba lo de la web */ }
  }
  try { await navigator.clipboard.writeText(text); return true; } catch { /* sin permiso */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

// Texto del portapapeles, o null si no se puede leer (en la web, el navegador puede pedir permiso o negarlo).
export async function clipboardRead() {
  if (isNative) {
    try { const r = await Portapapeles.leer(); return r?.texto ?? ''; } catch { /* se prueba lo de la web */ }
  }
  try { return await navigator.clipboard.readText(); } catch { return null; }
}

/* ---------- Imágenes de las notas: copiar y guardar (v0.5.4) ---------- */
const blobBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1]);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

// Copia una imagen al portapapeles del sistema. blob: Blob o Promise<Blob> (en la web tiene que ser PNG:
// es lo único que aceptan todos los navegadores). En el APK la escribe en la caché y copia su content:// (FileProvider).
// Devuelve true si se pudo.
export async function clipboardWriteImage(blob, name = 'imagen.png') {
  if (isNative) {
    try {
      const b = await blob;
      await Portapapeles.escribirImagen({ datos: await blobBase64(b), mime: b.type || 'image/png', nombre: name });
      return true;
    } catch { return false; }
  }
  if (!navigator.clipboard?.write || typeof window.ClipboardItem === 'undefined') return false;
  // La promesa va directo al ClipboardItem: Safari exige llamar a write() dentro del toque, sin esperar antes.
  try { await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': Promise.resolve(blob) })]); return true; } catch { /* navegador más viejo */ }
  try { const b = await blob; await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': b })]); return true; } catch { return false; }
}

// Guarda una imagen en la galería del dispositivo (Imágenes/ANote). Solo en el APK: en Android 5 a 9 pide el permiso
// de almacenamiento (en el 5 viene dado al instalar). Devuelve { ok, sinPermiso, error }.
export async function saveImageToGallery(blob, name) {
  if (!isNative) return { ok: false, error: 'web' };
  try {
    await Portapapeles.guardarImagen({ datos: await blobBase64(blob), mime: blob.type || 'image/jpeg', nombre: name });
    return { ok: true };
  } catch (e) {
    return { ok: false, sinPermiso: e?.code === 'SIN_PERMISO', error: e?.message || String(e) };
  }
}

// Cierra el teclado (al empezar a seleccionar celdas).
export function hideKeyboard() {
  if (isNative) safe(Keyboard.hide());
}

/* ---------- Actualizaciones del APK (v0.7.5) ---------- */
// Plugin propio «Actualizador»: baja el .apk de la Release dentro de la app (sin el navegador), lo verifica
// (que sea ANote... y de esa versión) y abre el instalador de Android, que siempre pide confirmar.
// La lógica de cuándo buscar y cuándo bajar está en actualizar.js.
const Actualizador = isNative ? registerPlugin('Actualizador') : null;
export const apkUpdater = Actualizador && {
  estado: () => Actualizador.estado(),
  descargar: (o) => Actualizador.descargar(o),
  cancelar: () => Actualizador.cancelar(),
  instalar: (o) => Actualizador.instalar(o),
  limpiar: () => Actualizador.limpiar(),
  onProgreso(cb) {
    const h = Actualizador.addListener('progreso', cb);
    return () => { Promise.resolve(h).then((x) => x?.remove?.()).catch(() => {}); };
  },
};

// Al volver a la app (APK): además de visibilitychange, por si la WebView no lo avisa en algún equipo.
export function onAppResume(cb) {
  if (isNative) safe(App.addListener('resume', cb));
}
