// Actualizaciones de la app (v0.7.5).
// Antes: se buscaba una versión nueva una sola vez, al abrir la app en frío; con la app abierta o vuelta desde
// segundo plano (lo normal en Android) no se enteraba, y en el APK «Descargar» abría el navegador.
// Ahora: se busca al abrir, al volver a la app y cada media hora (como mucho una vez cada 10 minutos, por el límite
// de 60 consultas por hora de la API de GitHub). En el APK la versión nueva se descarga sola dentro de la app
// (según «Ajustes → Actualizaciones»: solo con Wi-Fi —por defecto—, también con datos o nunca) y queda lista para
// instalar con un toque: Android siempre pide confirmar la instalación (no la puede hacer una app sola).
// La lógica no toca el DOM ni Capacitor: todo entra por `deps`, así se prueba con node (pruebas/actualizar/).

export const UPDATE_PREF_KEY = 'notas-update-auto';
export const UPDATE_MODES = ['wifi', 'siempre', 'nunca'];
export const MIN_GAP = 10 * 60 * 1000;      // entre dos consultas automáticas
export const INTERVAL = 30 * 60 * 1000;     // con la app a la vista

export const formatMB = (bytes) => (bytes > 0 ? `${(bytes / 1048576).toFixed(1).replace('.', ',').replace(/,0$/, '')} MB` : '');

/**
 * deps:
 *  getLatest(): Promise<{tag, apk, apkSize, cached?}|null>
 *  isNewer(tag): boolean
 *  native: null (web) o { estado(), descargar({url, version, tamano}), cancelar(), instalar({version}), limpiar(), onProgreso(cb) }
 *  ui: { show({text, action, onAction}), hide(), snack(text, action, onAction), reload(), openUrl(url),
 *        autoReload?(tag): boolean (web: recargó sola), installed?(): boolean (web instalada) }
 *  getMode(): 'wifi' | 'siempre' | 'nunca'
 *  now(): number
 */
export function createUpdater(deps) {
  const { getLatest, isNewer, native, ui, getMode = () => 'wifi', now = () => Date.now() } = deps;
  let busy = null;
  let lastCheck = -Infinity;
  let downloading = null;            // tag que se está bajando
  let ready = null;                  // tag ya descargado (APK)
  let latest = null;
  const failures = {};               // tag → intentos fallidos
  const declined = new Set();        // tags cuya descarga automática se canceló (no reintentar sola en esta sesión)
  const announced = new Set();       // tags ya avisados con un aviso abajo (snackbar)
  let unProgress = null;

  const announce = (tag, text, action, onAction) => {
    if (announced.has(tag)) return;
    announced.add(tag);
    ui.snack(text, action, onAction);
  };

  function showReady(r) {
    ready = r.tag;
    ui.show({ text: `ANote... ${r.tag} está lista para instalar.`, action: 'Instalar', onAction: () => install() });
    announce(r.tag, `Versión nueva ${r.tag} descargada`, 'Instalar', () => install());
    return 'lista';
  }

  function showManual(r) {
    const size = formatMB(r.apkSize);
    ui.show({
      text: `Hay una versión nueva (${r.tag})${size ? ` · ${size}` : ''}.`,
      action: 'Descargar',
      onAction: () => download(r, { manual: true }),
    });
    announce(r.tag, `Hay una versión nueva de ANote... (${r.tag})`, 'Descargar', () => download(r, { manual: true }));
    return 'aviso';
  }

  async function download(r, { manual = false } = {}) {
    if (!native) return 'web';
    if (downloading) return 'bajando';
    if (!r.apk) { ui.openUrl?.(`https://github.com/luchorcompartidos/notas/releases/tag/${r.tag}`); return 'sin-apk'; }
    downloading = r.tag;
    const total = r.apkSize || 0;
    ui.show({ text: `Descargando ${r.tag}…`, action: 'Cancelar', onAction: () => cancel(r) });
    if (manual) declined.delete(r.tag);
    try {
      unProgress?.();
      unProgress = native.onProgreso?.((p) => {
        if (downloading !== r.tag || p?.version !== r.tag) return;
        const t = Number(p.total) || total;
        const pct = t > 0 ? Math.min(99, Math.floor((Number(p.bajado) || 0) * 100 / t)) : null;
        ui.show({ text: `Descargando ${r.tag}…${pct !== null ? ` ${pct} %` : ''}`, action: 'Cancelar', onAction: () => cancel(r) });
      }) || null;
      await native.descargar({ url: r.apk, version: r.tag, tamano: total });
      downloading = null;
      return showReady(r);
    } catch (e) {
      downloading = null;
      const msg = String(e?.message || e || '');
      if (/cancel/i.test(msg)) { declined.add(r.tag); showManual(r); return 'cancelada'; }
      failures[r.tag] = (failures[r.tag] || 0) + 1;
      if (failures[r.tag] >= 2) {
        // Dos veces sin poder: queda el camino de antes (el navegador baja el .apk)
        ui.show({ text: `No se pudo descargar ${r.tag} dentro de la app.`, action: 'Abrir en el navegador', onAction: () => ui.openUrl(r.apk) });
      } else {
        ui.show({ text: `No se pudo descargar ${r.tag}. Revisá la conexión.`, action: 'Reintentar', onAction: () => download(r, { manual: true }) });
      }
      return 'error';
    } finally {
      unProgress?.(); unProgress = null;
    }
  }

  async function cancel(r) {
    try { await native?.cancelar(); } catch { /* ya terminó */ }
    declined.add(r.tag);
  }

  async function install() {
    if (!native || !ready) return 'nada';
    try {
      const res = await native.instalar({ version: ready });
      if (res?.permiso === 'pedido') {
        ui.snack('Activá «Permitir de esta fuente» para ANote... y volvé: la instalación sigue sola');
        return 'permiso';
      }
      return 'instalando';
    } catch (e) {
      // El archivo ya no está (Android limpió la caché): se vuelve a bajar
      ready = null;
      if (latest && isNewer(latest.tag)) return download(latest, { manual: true });
      ui.snack(`No se pudo abrir el instalador: ${String(e?.message || e)}`);
      return 'error';
    }
  }

  async function run() {
    const r = await getLatest();
    latest = r;
    if (!r || !isNewer(r.tag)) {
      if (!downloading) ui.hide();
      ready = null;
      if (native) native.limpiar?.().catch?.(() => {});
      return r ? 'al-dia' : 'sin-datos';
    }
    if (!native) {
      // v0.8.0: al abrir, si llegó una copia vieja y todavía no se tocó nada, recarga sola (una vez por versión;
      // la decisión de «recién abierta y sin tocar» la toma ui.autoReload). Con datos guardados (sin conexión), no.
      if (!r.cached && ui.autoReload?.(r.tag)) return 'recargando';
      const text = ui.installed?.()
        ? `Hay una versión nueva (${r.tag}): tocá Recargar (o cerrá y volvé a abrir la app).`
        : `Hay una versión nueva (${r.tag}), recargá.`;
      ui.show({ text, action: 'Recargar', onAction: () => ui.reload() });
      announce(r.tag, `Hay una versión nueva de ANote... (${r.tag})`, 'Recargar', () => ui.reload());
      return 'aviso';
    }
    if (downloading === r.tag) return 'bajando';
    let st = null;
    try { st = await native.estado(); } catch { st = null; }
    if (st?.version === r.tag) return showReady(r);
    if (r.cached) return showManual(r); // sin conexión: no intentar descargar
    const mode = getMode();
    const auto = !declined.has(r.tag) && (failures[r.tag] || 0) < 2
      && (mode === 'siempre' || (mode === 'wifi' && st && st.medida === false));
    if (auto) return download(r);
    return showManual(r);
  }

  /** Busca una versión nueva. force: sin esperar los 10 minutos (al abrir la app y con «Buscar ahora»). */
  async function check({ force = false } = {}) {
    if (busy) return busy;
    if (!force && now() - lastCheck < MIN_GAP) return 'espera';
    lastCheck = now();
    busy = run().catch(() => 'error').finally(() => { busy = null; });
    return busy;
  }

  return {
    check,
    install,
    download: (opts) => (latest ? download(latest, opts) : Promise.resolve('nada')),
    get state() { return { downloading, ready, latest }; },
  };
}
