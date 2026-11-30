import { createRequire } from 'node:module'; const puppeteer = createRequire('/opt/npm-tools/node_modules/')('puppeteer');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 400, height: 700, hasTouch: false });
const ctx = b.defaultBrowserContext();
await ctx.overridePermissions('http://localhost:8766', ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
p.on('pageerror', (e) => console.log('ERROR de página:', e.message));
await p.goto('http://localhost:8766/');
await p.waitForFunction(() => document.getElementById('i').complete && window.t);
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
console.log('avisos:', await p.evaluate(() => window.snacks));
await b.close();
