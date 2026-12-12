// Prueba de la lógica de actualizaciones (src/actualizar.js, v0.7.5) con un GitHub y un plugin de mentira.
// Uso: node pruebas/actualizar/logica.mjs   (desde la raíz del repo)
import { createUpdater, MIN_GAP, formatMB } from '../../src/actualizar.js';

let ok = 0; let fail = 0;
const check = (cond, msg) => { if (cond) ok++; else { fail++; console.log('  FALLA:', msg); } };
const tick = () => new Promise((r) => setTimeout(r, 0));
const parse = (v) => String(v).replace(/^v/, '').split('.').map(Number);
const newer = (cur) => (tag) => { const a = parse(tag); const b = parse(cur); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };

function mk({ release, cur = '0.7.4', estado = { version: '', medida: false }, mode = 'wifi', native = true, descargar } = {}) {
  const log = { shows: [], hides: 0, snacks: [], reloads: 0, urls: [], descargas: 0, instalar: [], limpiar: 0, cancel: 0 };
  let t = 1e6;
  let progreso = null;
  const nat = native ? {
    estado: async () => ({ ...estado }),
    descargar: async (o) => { log.descargas++; progreso?.({ version: o.version, bajado: 5e6, total: 1e7 }); if (descargar) return descargar(o); estado.version = o.version; return { version: o.version }; },
    cancelar: async () => { log.cancel++; },
    instalar: async (o) => { log.instalar.push(o.version); return { permiso: 'ok' }; },
    limpiar: async () => { log.limpiar++; },
    onProgreso: (cb) => { progreso = cb; return () => { progreso = null; }; },
  } : null;
  const u = createUpdater({
    getLatest: async () => (typeof release === 'function' ? release() : release),
    isNewer: newer(cur),
    native: nat,
    getMode: () => mode,
    now: () => t,
    ui: {
      show: (o) => log.shows.push(o), hide: () => log.hides++,
      snack: (text, action, fn) => log.snacks.push({ text, action, fn }),
      reload: () => log.reloads++, openUrl: (x) => log.urls.push(x),
    },
  });
  return { u, log, adv: (ms) => { t += ms; }, setMode: (m) => { mode = m; }, estado };
}
const R = { tag: 'v0.7.5', apk: 'https://x/notas-v0.7.5.apk', apkSize: 13631488 };
const last = (log) => log.shows[log.shows.length - 1];

// 1. Al día: oculta el aviso y limpia lo descargado
{
  const { u, log } = mk({ release: { tag: 'v0.7.4', apk: 'a' } });
  check(await u.check({ force: true }) === 'al-dia', '1 al día');
  check(log.hides === 1 && log.limpiar === 1 && log.shows.length === 0, '1 oculta y limpia');
}
// 2. Web: aviso «recargá» + aviso abajo una sola vez
{
  const { u, log, adv } = mk({ release: R, native: false });
  check(await u.check({ force: true }) === 'aviso', '2 web aviso');
  check(/recargá/.test(last(log).text) && last(log).action === 'Recargar', '2 texto web');
  last(log).onAction(); check(log.reloads === 1, '2 recargar');
  adv(MIN_GAP + 1); await u.check();
  check(log.snacks.length === 1, '2 snack una sola vez por versión');
}
// 3. APK con Wi-Fi: se baja sola, avance, queda lista, snack «Instalar», instalar
{
  const { u, log } = mk({ release: R });
  check(await u.check({ force: true }) === 'lista', '3 lista');
  check(log.descargas === 1, '3 descargó');
  check(log.shows.some((s) => /Descargando v0\.7\.5… 50 %/.test(s.text)), '3 avance 50 %');
  check(/lista para instalar/.test(last(log).text) && last(log).action === 'Instalar', '3 aviso lista');
  check(log.snacks.length === 1 && log.snacks[0].action === 'Instalar', '3 snack Instalar');
  await last(log).onAction(); await tick();
  check(log.instalar[0] === 'v0.7.5', '3 abrió el instalador');
}
// 4. APK con datos móviles (modo wifi): solo aviso con el tamaño; Descargar la baja
{
  const { u, log } = mk({ release: R, estado: { version: '', medida: true } });
  check(await u.check({ force: true }) === 'aviso', '4 aviso');
  check(log.descargas === 0, '4 no bajó sola');
  check(/13 MB/.test(last(log).text) && last(log).action === 'Descargar', '4 texto con tamaño: ' + last(log).text);
  await last(log).onAction();
  check(log.descargas === 1 && /lista/.test(last(log).text), '4 Descargar a mano');
}
// 5. Modo «siempre» con datos: se baja sola; modo «nunca» con Wi-Fi: solo aviso
{
  const a = mk({ release: R, estado: { version: '', medida: true }, mode: 'siempre' });
  check(await a.u.check({ force: true }) === 'lista', '5 siempre baja con datos');
  const b = mk({ release: R, mode: 'nunca' });
  check(await b.u.check({ force: true }) === 'aviso' && b.log.descargas === 0, '5 nunca no baja');
}
// 6. Ya descargada antes (otra sesión): no vuelve a bajar
{
  const { u, log } = mk({ release: R, estado: { version: 'v0.7.5', medida: false } });
  check(await u.check({ force: true }) === 'lista' && log.descargas === 0, '6 ya estaba');
}
// 7. Espera de 10 minutos entre consultas automáticas; force la saltea; al volver de segundo plano consulta de nuevo
{
  let n = 0;
  const { u, adv } = mk({ release: () => { n++; return { tag: 'v0.7.4' }; } });
  await u.check({ force: true }); await u.check(); check(n === 1, '7 no repite antes de 10 min');
  adv(MIN_GAP + 1); await u.check(); check(n === 2, '7 consulta después de 10 min');
  await u.check({ force: true }); check(n === 3, '7 force');
}
// 8. Una versión nueva que aparece con la app abierta (el caso del pedido): la segunda consulta la encuentra
{
  let rel = { tag: 'v0.7.4' };
  const { u, log, adv } = mk({ release: () => rel });
  check(await u.check({ force: true }) === 'al-dia', '8 al abrir, al día');
  rel = R; adv(MIN_GAP + 1);
  check(await u.check() === 'lista' && log.descargas === 1, '8 al volver a la app, la baja');
}
// 9. Error de descarga: Reintentar; a la segunda, «Abrir en el navegador»; no reintenta sola
{
  const { u, log, adv } = mk({ release: R, descargar: async () => { throw new Error('timeout'); } });
  check(await u.check({ force: true }) === 'error', '9 error');
  check(last(log).action === 'Reintentar', '9 Reintentar');
  await last(log).onAction();
  check(last(log).action === 'Abrir en el navegador', '9 navegador tras 2 fallas');
  last(log).onAction(); check(log.urls[0] === R.apk, '9 abre el .apk en el navegador');
  const antes = log.descargas; adv(MIN_GAP + 1); await u.check();
  check(log.descargas === antes, '9 no reintenta sola después de 2 fallas');
}
// 10. Cancelar: no la vuelve a bajar sola en la sesión, pero sí con «Descargar»
{
  let rechazar = true;
  const { u, log, adv } = mk({ release: R, descargar: async (o) => { if (rechazar) throw new Error('cancelada'); return o; } });
  check(await u.check({ force: true }) === 'cancelada', '10 cancelada');
  check(last(log).action === 'Descargar', '10 queda Descargar');
  adv(MIN_GAP + 1); const n = log.descargas; await u.check();
  check(log.descargas === n, '10 no la baja sola otra vez');
  rechazar = false; await last(log).onAction();
  check(/lista/.test(last(log).text), '10 Descargar a mano anda');
}
// 11. Sin conexión (copia guardada): aviso, sin intentar bajar
{
  const { u, log } = mk({ release: { ...R, cached: true } });
  check(await u.check({ force: true }) === 'aviso' && log.descargas === 0, '11 copia sin conexión');
}
// 12. Instalar sin permiso (Android 8+): aviso de cómo darlo
{
  const log = { snacks: [] };
  const u = createUpdater({
    getLatest: async () => R, isNewer: () => true, getMode: () => 'wifi', now: () => 0,
    native: { estado: async () => ({ version: 'v0.7.5', medida: false }), instalar: async () => ({ permiso: 'pedido' }), limpiar: async () => {} },
    ui: { show() {}, hide() {}, snack: (t) => log.snacks.push(t), reload() {}, openUrl() {} },
  });
  await u.check({ force: true });
  check(await u.install() === 'permiso' && /Permitir de esta fuente/.test(log.snacks.at(-1)), '12 aviso del permiso');
}
// 13. El instalador ya no está (Android limpió la caché): se vuelve a bajar
{
  let veces = 0;
  const log = { shows: [] };
  const u = createUpdater({
    getLatest: async () => R, isNewer: () => true, getMode: () => 'wifi', now: () => 0,
    native: {
      estado: async () => ({ version: 'v0.7.5', medida: false }),
      instalar: async () => { veces++; throw new Error('No está el instalador descargado'); },
      descargar: async (o) => o, limpiar: async () => {},
    },
    ui: { show: (o) => log.shows.push(o), hide() {}, snack() {}, reload() {}, openUrl() {} },
  });
  await u.check({ force: true });
  check(await u.install() === 'lista' && veces === 1, '13 vuelve a bajar');
}
// 14. Dos consultas a la vez: una sola descarga
{
  const { u, log } = mk({ release: R });
  await Promise.all([u.check({ force: true }), u.check({ force: true })]);
  check(log.descargas === 1, '14 una sola descarga');
}
check(formatMB(13631488) === '13 MB' && formatMB(14000000) === '13,4 MB' && formatMB(0) === '', '15 formatMB');

// 16. Web (v0.8.0): recién abierta y sin tocar → recarga sola; si no, aviso; instalada → texto de la app instalada
{
  const mkWeb = (release, { auto = true, inst = false } = {}) => {
    const log = { shows: [], autos: [], snacks: 0 };
    const u = createUpdater({
      getLatest: async () => release, isNewer: newer('0.7.12'), native: null, now: () => 0,
      ui: { show: (o) => log.shows.push(o), hide() {}, snack: () => log.snacks++, reload() {}, openUrl() {},
        autoReload: (tag) => { log.autos.push(tag); return auto; }, installed: () => inst },
    });
    return { u, log };
  };
  const N = { tag: 'v0.8.0' };
  let x = mkWeb(N);
  check(await x.u.check({ force: true }) === 'recargando' && x.log.autos[0] === 'v0.8.0' && !x.log.shows.length, '16 recarga sola');
  x = mkWeb(N, { auto: false });
  check(await x.u.check({ force: true }) === 'aviso' && /recargá/.test(x.log.shows[0].text), '16 aviso si no recarga');
  x = mkWeb({ ...N, cached: true });
  check(await x.u.check({ force: true }) === 'aviso' && !x.log.autos.length, '16 sin conexión no recarga');
  x = mkWeb(N, { auto: false, inst: true });
  await x.u.check({ force: true });
  check(/cerrá y volvé a abrir la app/.test(x.log.shows[0].text), '16 texto web instalada');
  x = mkWeb({ tag: 'v0.7.12' });
  check(await x.u.check({ force: true }) === 'al-dia' && !x.log.autos.length, '16 al día no recarga');
}

console.log(`Actualizaciones: ${ok} bien, ${fail} mal`);
process.exit(fail ? 1 : 0);
