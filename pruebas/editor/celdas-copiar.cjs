// v0.8.3: copiar varias celdas elegidas arrastrando el mouse (sin el modo Seleccionar) deja texto con tabulaciones
// (para pegarlo en Planillas, Excel o Sheets) y sigue mandando el HTML con la tabla. Editor real, mouse de verdad.
// Uso: bash pruebas/editor/correr.sh pruebas/editor/celdas-copiar.cjs
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
let fails = 0, ok = 0;
const check = (name, cond, extra) => { if (cond) { ok++; console.log('OK ', name); } else { fails++; console.log(`FALLA ${name}`, extra === undefined ? '' : JSON.stringify(extra)); } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width: 700, height: 700 });
  p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await p.goto('file:///tmp/editor-prueba/index.html');
  await esperar(100);
  const tabla = '<p>Antes</p><table><tbody><tr><th><p>Nombre</p></th><th><p>Edad</p></th><th><p>Ciudad</p></th></tr><tr><td><p>Ana</p></td><td><p>30</p></td><td><p>Rosario</p></td></tr><tr><td><p>Luis</p></td><td><p>41</p></td><td><p>Salta</p></td></tr></tbody></table><p>Después|</p>';
  const centro = (i) => p.evaluate((i) => { const c = document.querySelectorAll('#ed td, #ed th')[i].getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2 }; }, i);
  const arrastrar = async (a, z) => { const A = await centro(a); const Z = await centro(z); await p.mouse.move(A.x, A.y); await p.mouse.down(); await p.mouse.move((A.x + Z.x) / 2, (A.y + Z.y) / 2, { steps: 5 }); await p.mouse.move(Z.x, Z.y, { steps: 5 }); await p.mouse.up(); await esperar(50); };
  const copiar = () => p.evaluate(() => { const dt = new DataTransfer(); ed.view.dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true })); return { t: dt.getData('text/plain'), h: dt.getData('text/html'), sel: ed.state.selection.constructor.name }; });

  await p.evaluate((h) => setDoc(h), tabla);
  await arrastrar(3, 8); // Ana → Salta
  let c = await copiar();
  check('quedan elegidas las celdas', /Cell/.test(c.sel), c.sel);
  check('dos registros con tabulaciones', c.t === 'Ana\t30\tRosario\nLuis\t41\tSalta', c.t);
  check('el HTML sigue llevando la tabla', /<table/i.test(c.h), c.h.slice(0, 80));
  await arrastrar(1, 7); // columna Edad
  c = await copiar();
  check('una columna: un valor por renglón', c.t === 'Edad\n30\n41', c.t);
  // Texto elegido dentro de una celda: texto común
  await p.evaluate(() => { let pos = null; ed.state.doc.descendants((n, q) => { if (pos == null && n.isText && n.text === 'Rosario') pos = q; }); ed.commands.setTextSelection({ from: pos, to: pos + 4 }); });
  c = await copiar();
  check('texto dentro de una celda: tal cual', c.t === 'Rosa', c.t);
  // Texto común fuera de la tabla: sin cambios
  await p.evaluate(() => setDoc('<p>[Uno</p><p>Dos]</p>'));
  c = await copiar();
  check('texto fuera de tablas: igual que antes', c.t === 'Uno\n\nDos', c.t);
  console.log(`\n${ok} OK, ${fails} fallas`);
  await b.close();
  process.exit(fails ? 1 : 0);
})();
