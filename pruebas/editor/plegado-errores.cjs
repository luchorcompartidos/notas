// Plegado de bloques y errores de sintaxis del modo código (v0.7.2), con el editor real y teclas de verdad en Chrome.
// Uso: bash pruebas/editor/correr.sh pruebas/editor/plegado-errores.cjs
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
let fails = 0, ok = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { fails++; console.log(`FALLA ${name}`, extra === undefined ? '' : JSON.stringify(extra)); } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await p.goto('file:///tmp/editor-prueba/index.html');
  await esperar(100);
  const html = () => p.evaluate(() => html());
  const modos = (m) => p.evaluate((m) => setModos(m), m);
  // Pega texto de verdad (evento paste): en el modo código queda un renglón por línea, con tabulaciones.
  const pegar = (text) => p.evaluate((text) => {
    const dt = new DataTransfer(); dt.setData('text/plain', text);
    document.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
  const nuevo = async (lang, text, extra = {}) => {
    await p.evaluate(() => { setDoc('<p>|</p>'); });
    await modos({ lang, nros: false, errores: true, ...extra });
    await pegar(text);
    await esperar(900);  // después de pegar, los errores se calculan al dejar de escribir (0,8 s)
  };
  const visibles = () => p.evaluate(() => [...document.querySelectorAll('.ProseMirror > p')].filter((e) => e.offsetParent !== null)
    .map((e) => e.textContent.replace('⋯', '').trim()).join(' | '));
  const flechas = () => p.evaluate(() => [...document.querySelectorAll('.ProseMirror .pleg-flecha')].map((e) => `${e.parentElement.textContent.trim()}=${e.dataset.pleg}`).join(' | '));
  const clicFlecha = async (texto) => {
    const r = await p.evaluate((texto) => {
      const el = [...document.querySelectorAll('.ProseMirror .pleg-flecha')].find((e) => e.parentElement.textContent.trim() === texto);
      if (!el) return null;
      const cs = getComputedStyle(el, '::before'); const ed0 = document.querySelector('.ProseMirror').getBoundingClientRect(); const pr = el.parentElement.getBoundingClientRect();
      const fr = { left: ed0.left + parseFloat(cs.left), width: parseFloat(cs.width), top: pr.top, height: parseFloat(cs.lineHeight) };
      const r = document.createRange(); r.selectNodeContents(el.parentElement); const tr = r.getClientRects()[0];
      return { x: fr.left + fr.width / 2, y: fr.top + fr.height / 2, content: getComputedStyle(el, '::before').content, left: pr.left, dy: Math.abs(fr.top - pr.top), alto: fr.height };
    }, texto);
    if (!r) return null;
    await p.mouse.click(r.x, r.y);
    await esperar(20);
    return r;
  };
  const selEn = () => p.evaluate(() => { const { $from } = ed.state.selection; return $from.parent.textContent.trim(); });

  // --- Plegado ---
  const js = 'function f(a) {\n\tif (a) {\n\t\treturn 1;\n\t}\n\treturn 2;\n}\nconst x = 3;';
  await nuevo('js', js);
  await esperar(80);
  check('flechas en los renglones que abren', (await flechas()) === 'function f(a) {=abierto | if (a) {=abierto', await flechas());
  const geo = await clicFlecha('if (a) {');
  check('la flecha está en el margen izquierdo, a la altura del renglón', geo && geo.content === '"▾"' && geo.x < geo.left && geo.dy < 3 && geo.alto > 15, geo);
  check('plegar un bloque oculta su contenido', (await visibles()) === 'function f(a) { | if (a) { | } | return 2; | } | const x = 3;', await visibles());
  check('marca de plegado ⋯ y flecha cerrada', (await p.evaluate(() => document.querySelectorAll('.pleg-pill').length)) === 1 && (await flechas()).includes('if (a) {=cerrado'));
  check('la nota no cambia al plegar', (await html()) === '<p>function f(a) {</p><p>\tif (a) {</p><p>\t\treturn 1;</p><p>\t}</p><p>\treturn 2;</p><p>}</p><p>const x = 3;</p>', await html());
  await clicFlecha('function f(a) {');
  check('plegar el de afuera', (await visibles()) === 'function f(a) { | } | const x = 3;', await visibles());
  await p.click('.pleg-pill');
  await esperar(30);
  check('tocar ⋯ despliega', (await visibles()).startsWith('function f(a) { | if (a) { | }'), await visibles());
  await p.evaluate(() => plegar(true));
  check('plegar todo', (await visibles()) === 'function f(a) { | } | const x = 3;', await visibles());
  await p.evaluate(() => plegar(false));
  check('desplegar todo', (await visibles()).split(' | ').length === 7, await visibles());
  // el cursor adentro de un bloque al plegarlo pasa al renglón que abre
  await p.evaluate(() => { const pos = []; ed.state.doc.descendants((n, q) => { if (n.isTextblock && n.textContent.includes('return 1')) pos.push(q + 2); }); ed.commands.setTextSelection(pos[0]); });
  await clicFlecha('if (a) {');
  check('cursor adentro → pasa al renglón que abre', (await selEn()) === 'if (a) {' && (await visibles()).split(' | ').length === 6, [await selEn(), await visibles()]);
  // escribir en el renglón que abre no despliega
  await p.keyboard.type(' ');
  await esperar(80);
  check('escribir en el renglón que abre lo deja plegado', (await flechas()).includes('if (a) { =cerrado') || (await flechas()).includes('if (a) {=cerrado'), await flechas());
  // ir a algo oculto lo despliega
  await p.evaluate(() => { const pos = []; ed.state.doc.descendants((n, q) => { if (n.isTextblock && n.textContent.includes('return 1')) pos.push(q + 2); }); ed.commands.setTextSelection(pos[0]); });
  check('el cursor en algo oculto lo despliega', (await visibles()).split(' | ').length === 7, await visibles());
  // con numeración: los números siguen (los ocultos no se ven)
  await modos({ nros: true });
  await clicFlecha('function f(a) {');
  const nros = await p.evaluate(() => [...document.querySelectorAll('.ProseMirror > p')].filter((e) => e.offsetParent !== null).map((e) => e.dataset.nro).join(','));
  check('con numeración: 1, 6, 7', nros === '1,6,7', nros);
  const geo2 = await p.evaluate(() => {
    const f = document.querySelector('.ProseMirror .pleg-flecha'); const el = f.parentElement;
    const n = getComputedStyle(el, '::before'); const ed0 = document.querySelector('.ProseMirror').getBoundingClientRect().left;
    return { flecha: parseFloat(getComputedStyle(f, '::before').left), nroAncho: parseFloat(n.width), texto: el.getBoundingClientRect().left - ed0 };
  });
  check('flecha entre el número y el texto', geo2.flecha >= geo2.nroAncho && geo2.flecha + 16 <= geo2.texto, geo2);
  await modos({ nros: false });
  await p.evaluate(() => plegar(false));
  // La flecha al principio del renglón no molesta al cursor: Inicio, escribir al principio, Retroceso para unir renglones.
  await nuevo('js', 'const a = 1;\nfunction g() {\n\tx();\n}');
  await p.evaluate(() => { const pos = []; ed.state.doc.descendants((n, q) => { if (n.isTextblock && n.textContent.startsWith('function g')) pos.push(q + 5); }); ed.commands.setTextSelection(pos[0]); });
  await p.keyboard.press('Home'); await p.keyboard.type('async ');
  check('Inicio + escribir al principio del renglón que abre', (await html()).includes('<p>async function g() {</p>') && (await flechas()) === 'async function g() {=abierto', [await html(), await flechas()]);
  await p.keyboard.press('Home'); await p.keyboard.press('Backspace');
  check('Retroceso al principio une con el renglón de arriba', (await html()).startsWith('<p>const a = 1;async function g() {</p>'), await html());
  await p.keyboard.press('Enter');
  check('Enter lo vuelve a separar', (await html()).startsWith('<p>const a = 1;</p><p>async function g() {</p>'), await html());
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowRight'); await p.keyboard.type('X');
  check('flechas del teclado pasan por el principio del renglón', (await html()).includes('<p>Xasync function g() {</p>'), await html());
  await p.keyboard.press('End'); await p.keyboard.type(' // fin');
  check('Fin + escribir al final del renglón que abre', (await html()).includes('<p>Xasync function g() { // fin</p>'), await html());
  // (ArrowUp en Chrome sin interfaz a veces no se mueve, también en la v0.7.1 sin flechas: el cursor se pone a mano)
  await p.evaluate(() => { const pos = []; ed.state.doc.descendants((n, q) => { if (n.isTextblock && n.textContent === 'const a = 1;') pos.push(q + 1 + n.content.size); }); ed.commands.setTextSelection(pos[0]); });
  await p.keyboard.press('End'); await p.keyboard.press('Delete');
  check('Suprimir al final une con el renglón de abajo', (await html()).includes('<p>const a = 1;Xasync function g() { // fin</p>'), await html());
  await p.keyboard.press('Enter');
  check('y Enter lo separa', (await html()).startsWith('<p>const a = 1;</p><p>Xasync function g() { // fin</p>'), await html());
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Home'); await p.keyboard.type('Y');
  check('flechas arriba/abajo pasan por el renglón que abre', (await html()).includes('<p>Y}</p>'), await html());
  // Python por sangría
  await nuevo('python', 'def f(x):\n    if x:\n        return 1\n    return 2\n\nprint(f(1))');
  await esperar(80);
  check('Python: flechas por sangría', (await flechas()) === 'def f(x):=abierto | if x:=abierto', await flechas());
  await clicFlecha('def f(x):');
  check('Python: plegar', (await visibles()) === 'def f(x): |  | print(f(1))', await visibles());
  // cambiar de lenguaje despliega todo
  await modos({ lang: 'js' });
  check('cambiar el lenguaje despliega', (await p.evaluate(() => document.querySelectorAll('.pleg-oculto').length)) === 0);
  // apagar el modo código: sin flechas
  await modos({ lang: '' });
  check('sin modo código no hay flechas ni marcas', (await p.evaluate(() => document.querySelectorAll('.pleg-flecha, .err-marca, .pleg-pill').length)) === 0);

  // --- Errores ---
  await nuevo('js', 'const a = 1;\nfunction f() {\n\treturn a +;\n}');
  await esperar(50);
  let errs = await p.evaluate(() => erroresDe());
  check('error de JavaScript', errs.length === 1 && /^3: Signo o palabra inesperada «;»/.test(errs[0]), errs);
  check('subrayado ondulado en el error', (await p.evaluate(() => [...document.querySelectorAll('.err-marca')].map((e) => e.textContent).join())) === ';', await p.evaluate(() => [...document.querySelectorAll('.err-marca')].map((e) => e.textContent).join()));
  const deco = await p.evaluate(() => { const e = document.querySelector('.err-marca'); const s = getComputedStyle(e); return { line: s.textDecorationLine, style: s.textDecorationStyle, title: e.title }; });
  check('marca: ondulada con el mensaje', deco.line === 'underline' && deco.style === 'wavy' && /inesperada/.test(deco.title), deco);
  // arreglarlo: la marca se va después de dejar de escribir
  await p.evaluate(() => { const pos = []; ed.state.doc.descendants((n, q) => { if (n.isTextblock && n.textContent.includes('return a +')) pos.push(q + 1 + n.textContent.indexOf(';')); }); ed.commands.setTextSelection(pos[0]); });
  await p.keyboard.type(' 2');
  check('mientras se escribe, todavía no se recalcula', (await p.evaluate(() => erroresDe())).length === 1);
  await esperar(1000);
  errs = await p.evaluate(() => erroresDe());
  check('al dejar de escribir se recalcula (sin errores)', errs.length === 0 && !(await p.evaluate(() => document.querySelector('.err-marca'))), errs);
  // un error nuevo aparece después de la pausa
  await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.type('}');
  await esperar(1000);
  errs = await p.evaluate(() => erroresDe());
  check('llave de más (después de la pausa)', errs.length === 1 && /^5: «}» de más/.test(errs[0]), errs);
  // ir al error (estando plegado) lo despliega y pone el cursor ahí
  await p.evaluate(() => plegar(true));
  await p.evaluate(() => irAError(0));
  check('ir al error: cursor en el renglón', (await selEn()) === '}', await selEn());
  // con numeración: el número del renglón con error en rojo
  await modos({ nros: true });
  const rojo = await p.evaluate(() => { const el = document.querySelector('.con-error'); return el && getComputedStyle(el, '::before').color; });
  check('número del renglón con error en rojo', rojo === 'rgb(217, 48, 37)', rojo);
  await modos({ nros: false });
  // apagar las marcas
  await modos({ errores: false });
  check('marcas apagadas', (await p.evaluate(() => erroresDe())).length === 0 && !(await p.evaluate(() => document.querySelector('.err-marca'))));
  await modos({ errores: true });
  check('marcas prendidas otra vez', (await p.evaluate(() => erroresDe())).length === 1);
  // otros lenguajes con el número de renglón que muestra la numeración (saltos de línea y tablas)
  await nuevo('json', '{\n  "a": 1,\n}');
  check('JSON: coma de más', (await p.evaluate(() => erroresDe())).join() === '2: Coma de más antes de «}»', await p.evaluate(() => erroresDe()));
  await nuevo('python', 'def f():\nreturn 1');
  check('Python: falta sangría', /^2: Se esperaba sangría \(el renglón 1 termina en «:»\)$/.test((await p.evaluate(() => erroresDe())).join()), await p.evaluate(() => erroresDe()));
  await nuevo('xml', '<a>\n  <b>\n</a>');
  check('XML: etiqueta sin cerrar', /^2: «<b>» sin cerrar/.test((await p.evaluate(() => erroresDe())).join()), await p.evaluate(() => erroresDe()));
  await nuevo('yaml', 'a: 1\n  b: 2');
  check('YAML: clave más corrida', /^2: Esta clave tiene más sangría/.test((await p.evaluate(() => erroresDe())).join()), await p.evaluate(() => erroresDe()));
  // renglón con salto de línea (Shift + Enter): el número cuenta como la numeración
  await p.evaluate(() => { setDoc('<p>x = (1,<br>2</p><p>y = 3|</p>'); });
  await modos({ lang: 'python', errores: true });
  check('el número del error cuenta los saltos de línea', /^1: «\(» sin cerrar/.test((await p.evaluate(() => erroresDe())).join()), await p.evaluate(() => erroresDe()));
  await p.evaluate(() => { setDoc('<p>a = 1</p><table><tr><td><p>celda</p></td></tr></table><p>b = (|</p>'); });
  await modos({ lang: 'python', errores: true });
  check('las tablas no cuentan para el número', /^2: «\(» sin cerrar/.test((await p.evaluate(() => erroresDe())).join()), await p.evaluate(() => erroresDe()));
  // nota grande: escribir sigue fluido
  const grande = Array.from({ length: 1500 }, (_, i) => `function f${i}(a) {\n\tif (a) {\n\t\treturn ${i};\n\t}\n}`).join('\n');
  await nuevo('js', grande);
  await esperar(400);
  const t0 = Date.now();
  await p.keyboard.type('x )');
  const ms = (Date.now() - t0) / 3;
  await esperar(1500);
  errs = await p.evaluate(() => erroresDe());
  check('nota de 7500 renglones: escribir fluido y el error aparece', ms < 120 && errs.length >= 1, { ms, errs: errs.slice(0, 2) });
  const tPleg = await p.evaluate(() => { const t = performance.now(); plegar(true); const d = performance.now() - t; plegar(false); return d; });
  check('plegar todo en una nota grande', tPleg < 1500, tPleg);
  console.log(`   (7500 renglones: ${ms.toFixed(1)} ms por letra; plegar todo ${tPleg.toFixed(0)} ms)`);

  await b.close();
  console.log(`${ok} bien, ${fails} fallas`);
  process.exit(fails ? 1 : 0);
})();
