import { createRequire } from 'node:module'; const puppeteer = createRequire('/opt/npm-tools/node_modules/')('puppeteer');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 400, height: 700, hasTouch: false });
const ctx = b.defaultBrowserContext();
await ctx.overridePermissions('http://localhost:8766', ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
p.on('pageerror', (e) => console.log('ERROR de página:', e.message));
await p.goto('http://localhost:8766/');
await p.waitForFunction(() => document.getElementById('i').complete && document.getElementById('alta').complete && window.t);
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) process.exitCode = 1; };

const conv = await p.evaluate(async () => {
  const img = document.getElementById('i');
  const png = await t.imageToBlob(img.src, 'image/png', 2400);
  const jpg = await t.imageFileBlob(img.src);
  return { png: png.type, jpg: jpg.type, name: t.imageFileName('image/jpeg') };
});
ok(conv.png === 'image/png', `PNG para copiar: ${conv.png}`);
ok(conv.jpg === 'image/jpeg', `WebP guardada → JPEG: ${conv.jpg}`);
ok(/^ANote - Mi nota prueba 1 - \d{8}-\d{6}\.jpg$/.test(conv.name), `nombre: ${conv.name}`);

await p.evaluate(() => t.imageAction('copy', document.getElementById('i')));
await new Promise((r) => setTimeout(r, 500));
const clip = await p.evaluate(async () => {
  try { const items = await navigator.clipboard.read(); return items.map((i) => i.types.join(',')).join(';'); } catch (e) { return 'ERR ' + e + ' / ' + window.clipErr; }
});
ok(clip.includes('image/png'), `portapapeles: ${clip}`);
await p.evaluate(() => t.imageAction('save', document.getElementById('i')));
await new Promise((r) => setTimeout(r, 300));
ok(await p.evaluate(() => window.delivered?.type === 'image/jpeg'), `descargar: ${JSON.stringify(await p.evaluate(() => window.delivered))}`);

await p.evaluate(() => t.openImageViewer(document.getElementById('i')));
await new Promise((r) => setTimeout(r, 300));
const v0 = await p.evaluate(() => { const v = t.getViewer(); return { s: v.s, x: v.x, y: v.y, bw: v.bw, bh: v.bh }; });
ok(Math.abs(v0.bw - 400) < 1 && v0.s === 1 && v0.y > 0, `visor ajustado al ancho, centrado: ${JSON.stringify(v0)}`);
await p.screenshot({ path: '/tmp/img-prueba/visor-1.png' });
await p.mouse.move(200, 350);
for (let i = 0; i < 6; i++) { await p.mouse.wheel({ deltaY: -100 }); await new Promise((r) => setTimeout(r, 30)); }
const v1 = await p.evaluate(() => { const v = t.getViewer(); return { s: v.s, x: v.x, y: v.y }; });
ok(v1.s > 2 && v1.x <= 0, `rueda acerca: ${JSON.stringify(v1)}`);
await p.mouse.move(200, 350); await p.mouse.down(); await p.mouse.move(260, 380, { steps: 5 }); await p.mouse.up();
const v2 = await p.evaluate(() => { const v = t.getViewer(); return { s: v.s, x: v.x, y: v.y }; });
ok(Math.abs(v2.x - v1.x - 60) < 2, `arrastrar mueve: ${JSON.stringify(v2)}`);
await p.screenshot({ path: '/tmp/img-prueba/visor-2.png' });
await p.mouse.click(200, 350); await p.mouse.click(200, 350);
const v3 = await p.evaluate(() => t.getViewer().s);
ok(v3 === 1, `doble clic vuelve a 1: ${v3}`);
await p.mouse.click(200, 350); await new Promise((r) => setTimeout(r, 50)); await p.mouse.click(200, 350);
const v4 = await p.evaluate(() => t.getViewer().s);
ok(v4 === 2.5, `doble clic acerca a 2,5: ${v4}`);
await p.keyboard.press('Escape');
ok(await p.evaluate(() => !t.getViewer() && !document.querySelector('.img-viewer')), 'Esc cierra el visor');

// v0.7.10: imagen más alta que la pantalla → ocupa todo el ancho, arranca arriba, la rueda la desplaza, Ctrl+rueda acerca,
// se puede alejar hasta verla entera y se dibuja a tamaño real (nítida), no estirada con scale().
await p.evaluate(() => t.openImageViewer(document.getElementById('alta')));
await new Promise((r) => setTimeout(r, 300));
const a0 = await p.evaluate(() => { const v = t.getViewer(); const im = v.el.querySelector('.iv-img'); return { s: v.s, x: v.x, y: v.y, bw: v.bw, bh: v.bh, w: im.getBoundingClientRect().width, tr: im.style.transform }; });
ok(Math.abs(a0.bw - 400) < 1 && a0.y === 0 && a0.bh > 1300, `alta: todo el ancho, desde arriba: ${JSON.stringify(a0)}`);
await p.screenshot({ path: '/tmp/img-prueba/alta-1.png' });
await p.mouse.move(200, 350); await p.mouse.wheel({ deltaY: 300 }); await new Promise((r) => setTimeout(r, 50));
const a1 = await p.evaluate(() => { const v = t.getViewer(); return { s: v.s, y: v.y }; });
ok(a1.s === 1 && Math.abs(a1.y + 300) < 1, `rueda desplaza sin acercar: ${JSON.stringify(a1)}`);
await p.mouse.move(200, 350); await p.mouse.down(); await p.mouse.move(200, 250, { steps: 5 }); await p.mouse.up();
const a2 = await p.evaluate(() => t.getViewer().y);
ok(Math.abs(a2 + 400) < 2, `arrastrar desplaza con ×1: ${a2}`);
await p.keyboard.down('Control'); await p.mouse.wheel({ deltaY: -100 }); await p.mouse.wheel({ deltaY: -100 }); await p.keyboard.up('Control');
await new Promise((r) => setTimeout(r, 50));
const a3 = await p.evaluate(() => { const v = t.getViewer(); const im = v.el.querySelector('.iv-img'); return { s: v.s, w: im.getBoundingClientRect().width, cssW: parseFloat(im.style.width) }; });
ok(a3.s > 1.3 && Math.abs(a3.w - 400 * a3.s) < 2 && Math.abs(a3.cssW - a3.w) < 1, `Ctrl+rueda acerca y se dibuja a tamaño real: ${JSON.stringify(a3)}`);
await p.screenshot({ path: '/tmp/img-prueba/alta-2.png' });
for (let i = 0; i < 10; i++) await p.keyboard.press('-');
const a4 = await p.evaluate(() => { const v = t.getViewer(); return { s: v.s, h: v.bh * v.s, y: v.y }; });
ok(Math.abs(a4.h - 700) < 2 && a4.y === 0, `alejar hasta verla entera (alto = pantalla): ${JSON.stringify(a4)}`);
await p.screenshot({ path: '/tmp/img-prueba/alta-3.png' });
// Las teclas no llegan a la nota de atrás (antes «−» reemplazaba la imagen elegida).
const leaked = await p.evaluate(() => { let n = 0; const f = () => { n++; }; const pm = document.querySelector('.ProseMirror'); pm.addEventListener('keydown', f); ['-', '+', 'a'].forEach((key) => pm.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))); pm.removeEventListener('keydown', f); return n; });
await p.keyboard.press('a'); await p.keyboard.press('-');
ok(leaked === 0, `con el visor abierto las teclas no llegan a la nota: ${leaked}`);
await p.keyboard.press('Escape');

// v0.7.10: doble clic en la imagen de la nota abre el visor.
await p.evaluate(() => { t.bindImagePress(); t.setEditor({ isEditable: true, state: { doc: { nodeAt: () => null } }, view: {} }); });
await p.click('#i', { count: 2 });
await new Promise((r) => setTimeout(r, 200));
ok(await p.evaluate(() => !!t.getViewer()), 'doble clic en la imagen de la nota abre el visor');
await p.keyboard.press('Escape');

// v0.7.10: Ctrl+C / Ctrl+X con la imagen elegida y «Cortar imagen» del menú.
const fake = (editable) => p.evaluate((editable) => {
  window.deleted = 0;
  const img = document.getElementById('i');
  t.setEditor({ isEditable: editable,
    state: { selection: { node: { type: { name: 'image' } }, from: 5 },
      doc: { nodeAt: () => ({ type: { name: 'image' }, nodeSize: 1, attrs: { src: 'img:n/1' } }) },
      get tr() { return { delete: (a, b) => ({ scrollIntoView: () => ({ del: [a, b] }) }) }; } },
    view: { nodeDOM: () => img, dispatch: (tr) => { window.deleted = tr.del; } } });
}, editable);
const clear = () => p.evaluate(async () => { await navigator.clipboard.writeText('nada'); window.snacks = []; });
const clipTypes = () => p.evaluate(async () => (await navigator.clipboard.read()).map((i) => i.types.join(',')).join(';'));
for (const [ev, editable, cancel] of [['copy', true, false], ['cut', true, false], ['cut', false, true]]) {
  await fake(editable); await clear();
  const prevented = await p.evaluate((ev) => !document.getElementById('i').dispatchEvent(new ClipboardEvent(ev, { bubbles: true, cancelable: true })), ev);
  await new Promise((r) => setTimeout(r, 500));
  const types = await clipTypes();
  ok(types.includes('image/png') && prevented === cancel, `${ev} del sistema (${editable ? 'editable' : 'solo lectura'}): portapapeles ${types}, ${prevented ? 'no corta' : 'sigue el editor'}; aviso: ${await p.evaluate(() => window.snacks[0])}`);
}
await fake(true); await clear();
await p.evaluate(() => t.imageAction('cut', document.getElementById('i')));
await new Promise((r) => setTimeout(r, 300));
ok((await clipTypes()).includes('image/png') && JSON.stringify(await p.evaluate(() => window.deleted)) === '[5,6]', `«Cortar imagen»: copia y la saca de la nota (${JSON.stringify(await p.evaluate(() => window.deleted))})`);
// Pegar esa imagen en una nota la agrega como imagen (lo que ya hacía la v0.5.4).
const pasted = await p.evaluate(async () => {
  const items = await navigator.clipboard.read(); const blob = await items[0].getType('image/png');
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'x.png', { type: 'image/png' }));
  t.setEditor({ isEditable: true });
  document.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
  return window.pasted;
});
ok(pasted === 'image/png', `pegar la imagen cortada en una nota la agrega: ${pasted}`);
console.log('avisos:', await p.evaluate(() => window.snacks));
await b.close();
