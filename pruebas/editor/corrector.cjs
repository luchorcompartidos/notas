// Corrector ortográfico (v0.7.9): el editor real prende o apaga el corrector del navegador/teclado según el ajuste del
// dispositivo (localStorage «notas-corrector»), sin tocar el modo código (siempre apagado) ni el de WhatsApp (sigue el ajuste).
// Uso: bash pruebas/editor/correr.sh pruebas/editor/corrector.cjs
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
let fails = 0, ok = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { fails++; console.log(`FALLA ${name}`, extra === undefined ? '' : JSON.stringify(extra)); } };
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await p.goto('file:///tmp/editor-prueba/index.html');
  await p.evaluate(() => localStorage.removeItem('notas-corrector'));
  await p.reload(); await new Promise((r) => setTimeout(r, 100));
  await p.evaluate(() => setDoc('<p>Hola mundo, esto es una pruevaa|</p>'));
  const attr = () => p.evaluate(() => ed.view.dom.getAttribute('spellcheck'));
  check('por defecto, corrector prendido', (await attr()) === 'true', await attr());
  check('apagarlo lo saca', (await p.evaluate(() => corrector(false))) === 'false');
  const html0 = await p.evaluate(() => html());
  check('apagarlo no cambia el texto', html0.includes('pruevaa'), html0);
  await p.reload(); await new Promise((r) => setTimeout(r, 100));
  check('apagado queda apagado al volver a abrir', (await attr()) === 'false');
  check('prenderlo lo vuelve a poner', (await p.evaluate(() => corrector(true))) === 'true');
  await p.evaluate(() => setModos({ lang: 'python' }));
  check('modo código: sin corrector', (await attr()) === 'false');
  await p.evaluate(() => setModos({ lang: 'whatsapp' }));
  check('Texto de WhatsApp: con corrector', (await attr()) === 'true');
  check('Texto de WhatsApp apagado: sin corrector', (await p.evaluate(() => corrector(false))) === 'false');
  await p.evaluate(() => { corrector(true); setModos({ lang: null }); });
  check('texto común otra vez: con corrector', (await attr()) === 'true');
  console.log(`corrector: ${ok} bien, ${fails} fallas`);
  await b.close(); process.exit(fails ? 1 : 0);
})();
