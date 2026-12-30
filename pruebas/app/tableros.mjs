// Tablero de Fijadas y textura del corcho (v0.8.5 realista, v0.8.6 dibujada), en la app real: Ajustes, muestras, guardado,
// tema oscuro y sin conexión.
import { createRequire } from 'node:module'; const puppeteer = createRequire('/opt/npm-tools/node_modules/')('puppeteer');
const URL0 = 'http://localhost:8792/'; const CAP = '/tmp/anote-app/capturas/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--no-proxy-server'] });
const p = await b.newPage(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let mal = 0; const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) { mal++; process.exitCode = 1; } };
p.on('pageerror', (e) => ok(false, `error de página: ${e.message}`));
const bajadas = []; p.on('response', (r) => { const m = /corcho-(\w+)-/.exec(r.url()); if (m && !r.fromCache()) bajadas.push(m[1]); });
const celular = () => p.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const pc = (w = 1280) => p.setViewport({ width: w, height: 800, deviceScaleFactor: 1 });
const abrir = async () => { await p.goto(URL0, { waitUntil: 'load' }); await p.waitForFunction(() => document.querySelector('#grid-pinned .card'), { timeout: 15000 }); await sleep(500); };
const tablero = () => p.evaluate(() => {
  const g = document.getElementById('grid-pinned'); const cs = getComputedStyle(g);
  return { t: g.dataset.tablero, g: g.dataset.grano, dib: g.hasAttribute('data-dibujo'), borde: cs.borderTopColor, sombra: cs.boxShadow, img: (/corcho-(\w+)-/.exec(cs.backgroundImage) || [])[1] || null, scroll: document.documentElement.scrollWidth > innerWidth };
});
const ajustes = async () => { await p.evaluate(() => document.getElementById('drawer-ajustes').click()); await p.waitForSelector('[data-board]'); await sleep(450); };
const elegir = async (sel) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await sleep(250); };
const hoja = () => p.evaluate(() => {
  const marcada = (a) => [...document.querySelectorAll(`[data-${a}]`)].filter((x) => x.querySelector('.radio.on')).map((x) => x.dataset[a]).join();
  const g = document.getElementById('set-grain');
  return {
    tablero: marcada('board'), grano: marcada('grain'), visible: !g.hidden && g.offsetHeight > 0,
    muestrasTablero: [...document.querySelectorAll('[data-board] .tablero-muestra')].map((x) => x.dataset.grano).join(),
    muestrasGrano: [...document.querySelectorAll('[data-grain] .tablero-muestra')].map((x) => x.dataset.tablero).join(),
    dibujadas: [...document.querySelectorAll('[data-grain]')].filter((x) => x.querySelector('.tablero-muestra').hasAttribute('data-dibujo')).map((x) => x.dataset.grain).join(),
  };
});
const cambiarGuardado = (patch) => p.evaluate((x) => { const o = JSON.parse(localStorage.getItem('notas-org')); Object.assign(o.settings, x); localStorage.setItem('notas-org', JSON.stringify(o)); }, patch);

// Notas de prueba en la base local, y modo «sin cuenta»
await celular(); await p.goto(URL0);
await p.evaluate(async () => {
  localStorage.setItem('notas-mode', 'local'); localStorage.setItem('notas-theme', 'light');
  const db = await new Promise((r) => { const q = indexedDB.open('notas-poc', 1); q.onupgradeneeded = () => q.result.createObjectStore('notes', { keyPath: 'id' }); q.onsuccess = () => r(q.result); });
  const N = [['Compras', 'Yerba, pan, leche y café', 'default', 1], ['Ensayo', 'Llevar el pedal nuevo y repasar el final', 'sand', 1], ['Turno médico', 'Jueves 10 hs', 'mint', 1], ['Ideas', 'Tema nuevo para la banda', 'default', 1], ['Regalos', 'Libro para Ana', 'default', 1], ['Varios', 'Texto suelto', 'default', 0], ['Lista', 'Una cosa', 'default', 0]];
  const tx = db.transaction('notes', 'readwrite'); const now = Date.now();
  N.forEach(([title, preview, color, pinned], i) => tx.objectStore('notes').put({ id: `n${i}`, title, preview, color, pinned: !!pinned, checks: { done: 0, total: 0 }, thumb: null, created: now - i * 1000, updated: now - i * 1000 }));
  await new Promise((r) => { tx.oncomplete = r; }); db.close();
});
bajadas.length = 0; await abrir();
let t = await tablero();
ok(t.t === 'corcho' && t.g === 'fino' && t.img === 'fino', `por defecto: corcho clásico, grano fino (${t.t}, ${t.g}, ${t.img})`);
ok(bajadas.join() === 'fino', `al abrir se baja solo la imagen en uso, una vez (${bajadas.join() || 'ninguna'})`);
await p.screenshot({ path: `${CAP}1-inicio.png` });

// Ajustes
await ajustes(); let h = await hoja();
ok(h.tablero === 'corcho' && h.grano === 'fino' && h.visible, `Ajustes: clásico y fino marcados, con la textura a la vista (${JSON.stringify(h)})`);
ok(h.dibujadas === 'motitas,trocitos,tinta', 'las muestras de Motitas, Trocitos y Tinta van con el estilo dibujado');
await p.evaluate(() => document.querySelector('[data-board]').scrollIntoView()); await sleep(400);
await p.screenshot({ path: `${CAP}2-ajustes.png` });
await elegir('[data-grain="medio"]'); h = await hoja(); t = await tablero();
ok(h.grano === 'medio' && t.g === 'medio' && t.img === 'medio', 'elegir «Grano medio» cambia el tablero enseguida');
ok(h.muestrasTablero === 'medio,medio,medio,medio', 'las muestras de los tableros toman el grano elegido');
ok(/Corcho de grano medio/.test(await p.evaluate(() => document.body.innerText)), 'aviso «Corcho de grano medio»');
await elegir('[data-board="corcho-claro"]'); h = await hoja(); t = await tablero();
ok(h.tablero === 'corcho-claro' && t.t === 'corcho-claro' && t.img === 'medio', 'cambiar a «Corcho claro» conserva el grano medio');
ok(h.muestrasGrano === Array(6).fill('corcho-claro').join(), 'las muestras de la textura toman el tablero elegido');
await p.screenshot({ path: `${CAP}3-ajustes-claro-medio.png` });
await elegir('[data-board="limpia"]'); h = await hoja(); t = await tablero();
ok(!h.visible && t.t === 'limpia' && t.img === null, '«Limpia»: sin corcho y sin la opción de la textura');
await elegir('[data-board="corcho-placas"]'); h = await hoja();
ok(h.visible && h.grano === 'medio', 'al volver a un corcho reaparece la textura, con la que estaba');
// Dibujados (v0.8.6)
await elegir('[data-grain="tinta"]'); h = await hoja(); t = await tablero();
ok(h.grano === 'tinta' && t.img === 'tinta' && t.dib, 'elegir «Tinta» pone el corcho dibujado (marco, sombras y chinches planos)');
ok(/Corcho dibujado: tinta/.test(await p.evaluate(() => document.body.innerText)), 'aviso «Corcho dibujado: tinta»');
await p.evaluate(() => document.querySelector('[data-grain]').scrollIntoView()); await sleep(300); await p.screenshot({ path: `${CAP}3-ajustes-dibujado.png` });
await elegir('[data-board="limpia"]'); t = await tablero();
ok(!t.dib && t.img === null && t.borde === 'rgb(103, 80, 164)' && t.sombra === 'none', `«Limpia» con una textura dibujada: solo el borde violeta (${t.borde}, ${t.sombra})`);
await elegir('[data-board="corcho-placas"]'); await abrir(); t = await tablero();
ok(t.g === 'tinta' && t.dib, 'el dibujado queda guardado al recargar');
await ajustes(); await elegir('[data-grain="grueso"]'); t = await tablero(); ok(!t.dib && t.img === 'grueso', 'volver a un realista saca el estilo dibujado');
await abrir(); t = await tablero();
ok(t.t === 'corcho-placas' && t.g === 'grueso' && t.img === 'grueso', `queda guardado al recargar (${t.t}, ${t.g})`);
await ajustes(); h = await hoja(); ok(h.tablero === 'corcho-placas' && h.grano === 'grueso', 'y Ajustes lo muestra marcado');

// Un valor desconocido (por ejemplo, de una versión futura) no rompe nada
await cambiarGuardado({ pinnedGrain: 'otro', pinnedBoard: 'corcho' });
await abrir(); t = await tablero(); ok(t.g === 'fino' && t.img === 'fino' && !t.dib, 'una textura desconocida vuelve al grano fino');

// Las 18 combinaciones, claro y oscuro, en el celular y la PC
const T = ['corcho', 'corcho-claro', 'corcho-placas']; const G = ['fino', 'medio', 'grueso', 'motitas', 'trocitos', 'tinta']; let bien = 0; let ancho = 0;
for (const [nom, vista] of [['cel', celular], ['pc', pc]]) {
  for (const sch of ['light', 'dark']) {
    await vista(); await p.evaluate((s) => localStorage.setItem('notas-theme', s), sch); await abrir();
    const esq = await p.evaluate(() => document.documentElement.dataset.scheme); if (esq !== sch) ok(false, `tema ${sch}: ${esq}`);
    for (const x of T) {
      for (const g of G) {
        await p.evaluate((x, g) => { const e = document.getElementById('grid-pinned'); e.dataset.tablero = x; e.dataset.grano = g; e.toggleAttribute('data-dibujo', ['motitas', 'trocitos', 'tinta'].includes(g)); }, x, g); await sleep(120);
        t = await tablero(); if (t.img === g) bien++; if (t.scroll) ancho++;
        const r = await p.evaluate(() => { const q = document.getElementById('pinned-wrap').getBoundingClientRect(); return { x: 0, y: Math.max(0, q.top), width: innerWidth, height: q.height + 6 }; });
        await p.screenshot({ path: `${CAP}4-${nom}-${sch}-${x}-${g}.png`, clip: r });
      }
    }
  }
}
ok(bien === 72, `18 combinaciones × claro/oscuro × celular/PC, cada una con su imagen (${bien}/72)`);
ok(!ancho, 'sin desplazamiento horizontal');

// La marca de selección se ve sobre el corcho
await p.evaluate(() => document.querySelector('#grid-pinned .card-check').click()); await sleep(300);
ok(await p.evaluate(() => /0px 0px 0px 2px/.test(getComputedStyle(document.querySelector('#grid-pinned .card.selected')).boxShadow)), 'nota seleccionada: borde violeta (no lo tapa la sombra nueva)');

// La chinche sale por arriba de la nota sin quedar cortada, y la onda al tocar no se sale de la nota
const rec = await p.evaluate(async () => {
  const c = document.querySelector('#grid-pinned .card'); const r = c.getBoundingClientRect();
  c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + 30, clientY: r.top + 30 }));
  const x = c.querySelector('.ripple-box'); const o = { nota: getComputedStyle(c).overflow, caja: x && getComputedStyle(x).overflow, onda: !!x?.querySelector('.ripple-wave') };
  await new Promise((s) => setTimeout(s, 800)); o.restos = document.querySelectorAll('.ripple-box').length; return o;
});
ok(rec.nota === 'visible' && rec.caja === 'hidden' && rec.onda && rec.restos === 0, `chinche entera y onda recortada en la nota (${JSON.stringify(rec)})`);

// Sin conexión: el service worker guarda las seis imágenes al instalarse (en la web publicada se registra solo)
await p.evaluate(() => navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)); await sleep(1500);
await cambiarGuardado({ pinnedGrain: 'medio' });
await p.setOfflineMode(true); await abrir(); t = await tablero();
const carga = await p.evaluate(async () => {
  const r = {};
  for (const g of ['fino', 'medio', 'grueso', 'motitas', 'trocitos', 'tinta']) {
    const e = document.createElement('div'); e.className = 'tablero-muestra'; e.dataset.grano = g; document.body.append(e);
    const u = /url\("([^"]*corcho[^"]*)"\)/.exec(getComputedStyle(e).backgroundImage)[1]; e.remove();
    const i = new Image(); i.src = u; r[g] = await i.decode().then(() => i.naturalWidth, () => 0);
  }
  return r;
});
ok(t.img === 'medio' && Object.values(carga).filter((x) => x === 768).length === 6, `sin conexión se ven las seis texturas (${JSON.stringify(carga)})`);
await b.close(); console.log(mal ? `${mal} FALLAS` : 'todo bien');
