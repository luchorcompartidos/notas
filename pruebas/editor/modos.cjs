// Numeración de renglones y modo código (v0.7.0), con el editor real y teclas de verdad en Chrome.
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
let fails = 0, ok = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { fails++; console.log(`FALLA ${name}`, extra === undefined ? '' : JSON.stringify(extra)); } };
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await p.goto('file:///tmp/editor-prueba/index.html');
  await new Promise((r) => setTimeout(r, 100));
  const html = () => p.evaluate(() => html());
  const set = (h) => p.evaluate((h) => setDoc(h), h);
  const modos = (m) => p.evaluate((m) => setModos(m), m);
  const eq = async (name, want) => { const got = await html(); check(name, got === want, { esperado: want, obtenido: got }); };
  const toks = () => p.evaluate(() => [...document.querySelectorAll('.ProseMirror [class^="tk-"]')].map((e) => `${e.className.slice(3)}:${e.textContent}`).join(' '));
  const attrs = () => p.evaluate(() => { const d = document.querySelector('.ProseMirror'); return { cls: d.className, sp: d.getAttribute('spellcheck'), cap: d.getAttribute('autocapitalize'), style: d.getAttribute('style') || '' }; });

  // --- Numeración ---
  await set('<p>Uno</p><p>Dos<br>Tres</p><h1>Título</h1><ul><li><p>Lista</p></li></ul><table><tr><td><p>celda</p></td></tr></table><p>Fin|</p>');
  await modos({ nros: true });
  let nros = await p.evaluate(() => [...document.querySelectorAll('.ProseMirror [data-nro]')].map((e) => `${e.tagName}${e.dataset.nro}`).join(' '));
  check('numeración de bloques (la tabla no cuenta)', nros === 'P1 P2 H14 P5 P6', nros);
  check('número después del salto de línea', (await p.evaluate(() => [...document.querySelectorAll('.nro-br')].map((e) => e.textContent).join())) === '3');
  let a = await attrs();
  check('clase con-nros y ancho del margen', a.cls.includes('con-nros') && /--nro-dig: ?2/.test(a.style), a);
  const geo = await p.evaluate(() => {
    const el = document.querySelector('.ProseMirror p[data-nro="1"]');
    const cs = getComputedStyle(el, '::before');
    const pr = el.getBoundingClientRect(); const ed = document.querySelector('.ProseMirror').getBoundingClientRect();
    const br = document.querySelector('.nro-br').getBoundingClientRect();
    const r = document.createRange(); const t = el.nextElementSibling.lastChild; r.selectNodeContents(t); const tr = r.getBoundingClientRect();
    return { content: cs.content, pos: cs.position, textLeft: pr.left, edLeft: ed.left, brTop: br.top, tresTop: tr.top, brRight: br.right };
  });
  check('número en el margen (antes del texto)', geo.content === '"1"' && geo.pos === 'absolute' && geo.textLeft - geo.edLeft >= 20, geo);
  check('número del salto de línea a la altura de su renglón', Math.abs(geo.brTop - geo.tresTop) < 6 && geo.brRight < geo.textLeft, geo);
  await p.keyboard.press('Enter'); await p.keyboard.type('Nuevo');
  nros = await p.evaluate(() => document.querySelector('.ProseMirror > p:last-child').dataset.nro);
  check('renglón nuevo numerado', nros === '7', nros);
  await eq('la numeración no cambia el contenido', '<p>Uno</p><p>Dos<br>Tres</p><h1>Título</h1><ul><li><p>Lista</p></li></ul><table style="min-width: 64px"><colgroup><col style="min-width: 64px"></colgroup><tbody><tr><td colspan="1" rowspan="1"><p>celda</p></td></tr></tbody></table><p>Fin</p><p>Nuevo</p>'.replace(/<table[\s\S]*<\/table>/, (await html()).match(/<table[\s\S]*<\/table>/)?.[0] || ''));
  await modos({ nros: false });
  check('numeración apagada', !(await p.evaluate(() => document.querySelector('.ProseMirror [data-nro], .nro-br'))) && !(await attrs()).cls.includes('con-nros'));
  // 100 renglones: margen de 3 dígitos
  await set('<p>x</p>'.repeat(120)); await modos({ nros: true });
  check('margen de 3 dígitos con 120 renglones', /--nro-dig: ?3/.test((await attrs()).style));
  await modos({ nros: false });

  // --- Modo código ---
  await set('<p>const x = 1; // c|</p>'); await modos({ lang: 'js' });
  let t = await toks();
  check('resaltado JavaScript', t === 'k:const n:1 c:// c', t);
  a = await attrs();
  check('sin corrector ni mayúsculas automáticas', a.sp === 'false' && a.cap === 'off' && a.cls.includes('modo-codigo') && a.cls.includes('lang-js'), a);
  check('letra de ancho fijo', /mono/i.test(await p.evaluate(() => getComputedStyle(document.querySelector('.ProseMirror')).fontFamily)));
  await set('<p>/* uno</p><p>dos */ let y = "a";</p>'); t = await toks();
  check('comentario de varios renglones', t === 'c:/* uno c:dos */ k:let s:"a"', t);
  // Lo escrito se resalta al toque
  await set('<p>|</p>'); await p.keyboard.type('return true'); t = await toks();
  check('resalta al escribir', t === 'k:return l:true', t);

  // Reglas de escritura apagadas en el modo código
  await modos({ lang: 'python' });
  await set('<p>|</p>'); await p.keyboard.type('# comentario');
  await eq('«# » no se vuelve título en Python', '<p># comentario</p>');
  check('comentario de Python resaltado', (await toks()) === 'c:# comentario');
  await set('<p>|</p>'); await p.keyboard.type('- a **b** ');
  await eq('«- » no se vuelve lista ni **b** negrita', '<p>- a **b** </p>');

  // Enter mantiene la sangría
  await set('<p>|</p>'); await p.keyboard.type('def f(x):'); await p.keyboard.press('Enter'); await p.keyboard.type('if x:');
  await p.keyboard.press('Enter'); await p.keyboard.type('return 1'); await p.keyboard.press('Enter'); await p.keyboard.type('y');
  await eq('Enter con sangría (Python)', '<p>def f(x):</p><p>\tif x:</p><p>\t\treturn 1</p><p>\t\ty</p>');
  await modos({ lang: 'js' });
  await set('<p>|</p>'); await p.keyboard.type('a = 1'); await p.keyboard.press('Enter'); await p.keyboard.type('b');
  await eq('Enter sin sangría queda igual', '<p>a = 1</p><p>b</p>');
  await set('<p>|</p>'); await p.keyboard.type('    if (a) {'); await p.keyboard.press('Enter'); await p.keyboard.type('z');
  await eq('Enter con sangría de espacios + bloque', '<p>    if (a) {</p><p>        z</p>');
  await set('<ul><li><p>item|</p></li></ul>'); await p.keyboard.press('Enter'); await p.keyboard.type('dos');
  await eq('Enter en una lista: como siempre', '<ul><li><p>item</p></li><li><p>dos</p></li></ul>');

  // Botones ⇥ / ⇤ de la barra (v0.7.1: al principio del renglón, y en listas suben o bajan el nivel)
  const btn = (c) => p.evaluate((c) => runCommand(ed, c), c);
  await set('<p>ab|c</p>'); await btn('indent'); await p.keyboard.type('X');
  await eq('botón ⇥: tabulación al principio del renglón', '<p>\tabXc</p>');
  await btn('outdent');
  await eq('botón ⇤: la saca', '<p>abXc</p>');
  await set('<p>[uno</p><p>do]s</p>'); await btn('indent');
  await eq('botón ⇥ con varios renglones', '<p>\tuno</p><p>\tdos</p>');
  await set('<ul><li><p>A</p></li><li><p>B|</p></li></ul>'); await btn('indent');
  await eq('botón ⇥ en viñetas: anida', '<ul><li><p>A</p><ul><li><p>B</p></li></ul></li></ul>');
  await btn('outdent');
  await eq('botón ⇤ en viñetas: desanida', '<ul><li><p>A</p></li><li><p>B</p></li></ul>');
  await set('<ol><li><p>A</p></li><li><p>[B</p></li><li><p>C]</p></li></ol>'); await btn('indent');
  await eq('botón ⇥ en lista numerada con varios renglones', '<ol><li><p>A</p><ol><li><p>B</p></li><li><p>C</p></li></ol></li></ol>');
  await set('<ul data-type="taskList"><li data-type="taskItem"><p>A</p></li><li data-type="taskItem"><p>B|</p></li></ul>'); await btn('indent');
  await eq('botón ⇥ en casillas: anida', '<ul data-type="taskList"><li>☐<div><p>A</p><ul data-type="taskList"><li>☐<div><p>B</p></div></li></ul></div></li></ul>');
  await set('<ul><li><p>Primero|</p></li></ul>'); await btn('indent');
  await eq('botón ⇥ en el primer renglón de una lista (no se puede anidar): tabulación', '<ul><li><p>\tPrimero</p></li></ul>');
  await set('<ul><li><p>Solo|</p></li></ul>'); await btn('outdent');
  await eq('botón ⇤ en el primer nivel: saca la viñeta (como Shift + Tab)', '<p>Solo</p>');
  // YAML: sangría de 2 espacios (no admite tabulaciones)
  await modos({ lang: 'yaml' });
  await set('<p>|</p>'); await p.keyboard.type('jobs:'); await p.keyboard.press('Enter'); await p.keyboard.type('build:');
  await p.keyboard.press('Enter'); await p.keyboard.type('x: 1');
  await eq('YAML: Enter con 2 espacios', '<p>jobs:</p><p>  build:</p><p>    x: 1</p>');
  await p.keyboard.press('Tab'); await btn('outdent');
  await eq('YAML: Tab y ⇤ de a 2 espacios', '<p>jobs:</p><p>  build:</p><p>  x: 1  </p>');
  check('resaltado YAML', (await toks()).startsWith('a:jobs a:build a:x n:1'), await toks());
  await modos({ lang: 'ts' }); await set('<p>interface A { n: number }</p>');
  check('resaltado TypeScript', (await toks()) === 'k:interface t:number', await toks());
  await modos({ lang: 'js' });

  // Pegar: un renglón por línea, con los vacíos y las tabulaciones
  await set('<p>|</p>');
  await p.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'uno\r\n\r\n\tdos\ntres'); dt.setData('text/html', '<b>uno</b>'); ed.view.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  await eq('pegar en el modo código', '<p>uno</p><p></p><p>\tdos</p><p>tres</p>');
  // Copiar: renglones separados por un solo salto de línea
  let copia = await p.evaluate(() => { ed.commands.selectAll(); return ed.view.someProp('clipboardTextSerializer')(ed.state.selection.content(), ed.view); });
  check('copiar en el modo código', copia === 'uno\n\n\tdos\ntres', copia);

  // HTML con <script> y <style>
  await modos({ lang: 'html' });
  await set('<p>&lt;div class="a"&gt;hola&lt;/div&gt;</p><p>&lt;script&gt;let n = 2;&lt;/script&gt;</p>'); t = await toks();
  check('resaltado HTML con script', t === 't:<div a:class s:"a" t:> t:</div t:> t:<script t:> k:let n:2 t:</script t:>', t);
  // SQL, JSON y CSS
  await modos({ lang: 'sql' }); await set("<p>select * from t where a = 'x' -- c</p>"); t = await toks();
  check('resaltado SQL', t === "k:select k:from k:where s:'x' c:-- c", t);
  await modos({ lang: 'json' }); await set('<p>{"a": [1, true]}</p>'); t = await toks();
  check('resaltado JSON', t === 'a:"a" n:1 l:true', t);
  await modos({ lang: 'css' }); await set('<p>.a:hover { color: #fff; }</p>'); t = await toks();
  check('resaltado CSS', t === 't:.a t:hover a:color n:#fff', t);

  // Apagar el modo código: todo vuelve a la normalidad
  await modos({ lang: '' });
  check('sin resaltado al apagar', (await toks()) === '');
  a = await attrs();
  check('corrector de nuevo', a.sp === 'true' && !a.cls.includes('modo-codigo'), a);
  await set('<p>|</p>'); await p.keyboard.type('# Título');
  await eq('fuera del modo código, «# » vuelve a ser título', '<h1>Título</h1>');
  copia = await p.evaluate(() => { ed.commands.setContent('<p>a</p><p>b</p>'); ed.commands.selectAll(); return ed.view.someProp('clipboardTextSerializer')(ed.state.selection.content(), ed.view); });
  check('copiar fuera del modo código: como antes', copia === 'a\n\nb', copia);

  // Nota larga: 3000 renglones de código, tiempo de un carácter
  await modos({ lang: 'js', nros: true });
  const tiempo = await p.evaluate(() => {
    const lines = []; for (let i = 0; i < 3000; i++) lines.push(`<p>function f${i}(a) { return a + "x"; } // ${i}</p>`);
    ed.commands.setContent(lines.join('')); ed.commands.setTextSelection(5);
    const t0 = performance.now(); for (let i = 0; i < 20; i++) ed.view.dispatch(ed.state.tr.insertText('z')); return (performance.now() - t0) / 20;
  });
  await new Promise((r) => setTimeout(r, 600));
  const fin = await p.evaluate(() => ({ nro: document.querySelector('.ProseMirror p:last-child').dataset.nro, tk: document.querySelectorAll('.ProseMirror .tk-c').length }));
  check('nota larga: numerada y resaltada', fin.nro === '3000' && fin.tk === 3000, fin);
  console.log(`   (nota de 3000 renglones: ${tiempo.toFixed(1)} ms por carácter en esta PC)`);

  console.log(`${ok} bien, ${fails} fallas`);
  await b.close();
  process.exit(fails ? 1 : 0);
})();
