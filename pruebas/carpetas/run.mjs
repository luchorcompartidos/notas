import { createRequire } from 'node:module'; const puppeteer = createRequire('/opt/npm-tools/node_modules/')('puppeteer');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERROR de página:', e.message));
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const box = async (sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, h: r.height }; });
const row = (id) => `.drawer-item[data-folder="${id}"]`;
const go = async () => { await p.goto('http://localhost:8767/'); await p.waitForFunction(() => window.render); };

// ---------- Mouse ----------
await p.setViewport({ width: 420, height: 760 });
await go();
ok(await p.evaluate(() => order()) === 'Banda,Casa,Trabajo,Viajes,Zeta 00,Zeta 01,Zeta 02,Zeta 03,Zeta 04,Zeta 05,Zeta 06,Zeta 07,Zeta 08,Zeta 09,Zeta 10,Zeta 11,Zeta 12,Zeta 13', 'orden inicial por nombre');
async function mouseDrag(from, to, frac) {
  const a = await box(from); const t = await box(to);
  await p.mouse.move(a.x, a.y); await p.mouse.down();
  const y = t.top + t.h * frac;
  for (let i = 1; i <= 8; i++) { await p.mouse.move(a.x, a.y + (y - a.y) * i / 8); await sleep(20); }
  const cls = await p.evaluate(() => [...document.querySelectorAll('.fd-before,.fd-after,.fd-inside,.fd-head')].map((e) => e.className).join('|'));
  await p.mouse.up(); await sleep(50);
  return cls;
}
let cls = await mouseDrag(row('d'), row('c'), 0.15);
ok(/fd-before/.test(cls), `marca «antes» (${cls})`);
ok((await p.evaluate(() => order())).startsWith('Viajes,Banda,Casa,Trabajo'), `mouse: Viajes antes de Banda → ${await p.evaluate(() => order())}`);
ok(!(await p.evaluate(() => log.some((l) => l.startsWith('click')))), 'soltar no abre la carpeta');
cls = await mouseDrag(row('a'), row('b'), 0.5);
ok(/fd-inside/.test(cls) && await p.evaluate(() => order('b')) === 'Admin,Clientes,Casa', `mouse: Casa adentro de Trabajo → ${await p.evaluate(() => order('b'))}`);
await p.screenshot({ path: '/tmp/carpetas-prueba/1-mouse.png' });
cls = await mouseDrag(row('b'), row('a'), 0.5);
ok(!cls && await p.evaluate(() => order('b')) === 'Admin,Clientes,Casa', 'no se puede meter Trabajo dentro de su subcarpeta');
cls = await mouseDrag(row('b1'), '[data-folders-head]', 0.5);
ok(/fd-head/.test(cls) && (await p.evaluate(() => order())).startsWith('Clientes,'), `sobre «Carpetas»: primer nivel, primera → ${await p.evaluate(() => order())}`);
// clic común sigue andando
await p.click(row('c')); await sleep(50);
ok(await p.evaluate(() => log.includes('click c')), 'un clic sin mover abre la carpeta');
// Esc cancela
{ const a = await box(row('d')); const t = await box(row('z5')); const before = await p.evaluate(() => order());
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x, a.y + 20); await p.mouse.move(t.x, t.top + 3);
  await p.keyboard.press('Escape'); await p.mouse.up(); await sleep(50);
  ok(await p.evaluate(() => order()) === before && !(await p.evaluate(() => isDragging())), 'Esc cancela'); }
// redibujo durante el arrastre: se posterga
{ const a = await box(row('d')); const t = await box(row('z3'));
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x, a.y + 30);
  await p.evaluate(() => render());
  ok(await p.evaluate(() => !!document.querySelector('.fd-source')), 'render() durante el arrastre no borra la fila levantada');
  await p.mouse.move(t.x, t.top + t.h * 0.85); await p.mouse.up(); await sleep(50);
  ok(/Zeta 03,Viajes/.test(await p.evaluate(() => order())), `y al soltar se redibuja → ${await p.evaluate(() => order())}`); }

// ---------- Dedo (pantalla táctil) ----------
await p.setViewport({ width: 420, height: 760, hasTouch: true, isMobile: true });
await go();
const cdp = await p.target().createCDPSession();
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
async function fingerDrag(from, to, frac, hold = 600) {
  const a = await box(from); const t = await box(to); const y = t.top + t.h * frac;
  await touch('touchStart', a.x, a.y); await sleep(hold);
  const lifted = await p.evaluate(() => isDragging());
  for (let i = 1; i <= 10; i++) { await touch('touchMove', a.x, a.y + (y - a.y) * i / 10); await sleep(25); }
  const cls = await p.evaluate(() => [...document.querySelectorAll('.fd-before,.fd-after,.fd-inside,.fd-head')].map((e) => e.className).join('|'));
  if (frac !== null) await p.screenshot({ path: `/tmp/carpetas-prueba/2-dedo-${Date.now() % 1000}.png` });
  await touch('touchEnd', 0, 0); await sleep(80);
  return { lifted, cls };
}
let r = await fingerDrag(row('z0'), row('a'), 0.85);
ok(r.lifted && await p.evaluate(() => log.includes('haptic')), 'mantener apretado 0,6 s levanta la carpeta (vibra)');
ok(/fd-after/.test(r.cls) && (await p.evaluate(() => order())).startsWith('Banda,Casa,Zeta 00,Trabajo'), `dedo: Zeta 00 después de Casa → ${await p.evaluate(() => order())}`);
ok(!(await p.evaluate(() => log.some((l) => l.startsWith('click')))), 'dedo: soltar no abre la carpeta');
r = await fingerDrag(row('z1'), row('d'), 0.5, 150);
ok(!r.lifted && await p.evaluate(() => order('d')) === '', 'deslizar enseguida no arrastra (desplaza el menú)');
// arrastrar hasta abajo con desplazamiento automático
{ const a = await box(row('c')); await touch('touchStart', a.x, a.y); await sleep(600);
  await touch('touchMove', a.x, a.y + 20); await sleep(30);
  await touch('touchMove', a.x, 752); const st0 = await p.$eval('#drawer', (e) => e.scrollTop); await sleep(900);
  const st1 = await p.$eval('#drawer', (e) => e.scrollTop);
  ok(st1 > st0, `el menú se desplaza solo cerca del borde (${st0} → ${st1})`);
  const t = await box(row('z13')); await touch('touchMove', t.x, t.top + t.h * 0.85); await sleep(30);
  await touch('touchEnd', 0, 0); await sleep(60);
  ok((await p.evaluate(() => order())).endsWith('Zeta 13,Banda'), `Banda al final → …${(await p.evaluate(() => order())).slice(-30)}`); }

// ---------- Corcho ----------
await p.setViewport({ width: 420, height: 760 });
await p.goto('http://localhost:8767/fijadas.html'); await sleep(200);
await p.screenshot({ path: '/tmp/carpetas-prueba/3-corcho.png' });
await p.evaluate(() => document.documentElement.setAttribute('data-scheme', 'dark')); await sleep(100);
await p.screenshot({ path: '/tmp/carpetas-prueba/4-corcho-oscuro.png' });
const lab = await p.$$eval('.section-label', (l) => l.map((x) => getComputedStyle(x).textTransform + ':' + x.textContent));
ok(lab.join() === 'uppercase:Fijadas,uppercase:General', `títulos: ${lab}`);
ok(await p.evaluate(() => { const l = document.querySelector('#pinned-wrap .section-label').getBoundingClientRect(); const g = document.getElementById('grid-pinned').getBoundingClientRect(); return l.bottom <= g.top; }), 'el título «Fijadas» queda afuera del corcho');
await b.close();
