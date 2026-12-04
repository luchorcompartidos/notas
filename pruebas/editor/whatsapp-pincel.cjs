// Copiar formato (pincel) y modo «Texto de WhatsApp» (v0.7.4), con el editor real y teclas de verdad en Chrome.
// Uso: bash pruebas/editor/correr.sh pruebas/editor/whatsapp-pincel.cjs   (deja capturas en /tmp/wa-*.png)
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
let fails = 0, ok = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { fails++; console.log(`FALLA ${name}`, extra === undefined ? '' : JSON.stringify(extra)); } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width: 560, height: 700, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await p.goto('file:///tmp/editor-prueba/index.html');
  await esperar(100);
  const html = () => p.evaluate(() => html());

  // ---------- Copiar formato ----------
  await p.evaluate(() => setDoc('<p><strong><em>Fu|ente</em></strong> y destino común</p><p>Otro renglón</p>'));
  let fmt = await p.evaluate(() => capturarFormato());
  check('captura negrita + cursiva y párrafo', fmt.marks.sort().join() === 'bold,italic' && fmt.bloque.tipo === 'paragraph', fmt);
  await p.evaluate((f) => { setDoc('<p><strong><em>Fuente</em></strong> y [destino] común</p>'); aplicarFormato(f); }, fmt);
  check('aplica a lo elegido', (await html()).includes('<strong><em>destino</em></strong>'), await html());
  await p.evaluate((f) => { setDoc('<p>palabra suel|ta acá</p>'); aplicarFormato(f); }, fmt);
  check('sin selección: la palabra del cursor', (await html()).includes('<strong><em>suelta</em></strong> acá'), await html());
  // Formato común sobre texto con formato: lo saca
  await p.evaluate(() => setDoc('<p>común <u><s>[marcado]</s></u></p>'));
  fmt = await p.evaluate(() => { const s = ed.state.selection; ed.commands.setTextSelection(3); const f = capturarFormato(); ed.commands.setTextSelection({ from: s.from, to: s.to }); return f; });
  await p.evaluate((f) => aplicarFormato(f), fmt);
  check('formato común: saca subrayado y tachado', (await html()) === '<p>común marcado</p>', await html());
  // Título: renglón entero toma el título; parte de un renglón, no
  await p.evaluate(() => setDoc('<h2>Tí|tulo</h2><p>Renglón común</p>'));
  fmt = await p.evaluate(() => capturarFormato());
  check('captura título 2', fmt.bloque.tipo === 'heading' && fmt.bloque.nivel === 2, fmt);
  await p.evaluate((f) => { setDoc('<h2>Título</h2><p>[Renglón común]</p>'); aplicarFormato(f); }, fmt);
  check('renglón entero → título 2', (await html()).includes('<h2>Renglón común</h2>'), await html());
  await p.evaluate((f) => { setDoc('<h2>Título</h2><p>[Renglón] común</p>'); aplicarFormato(f); }, fmt);
  check('parte de un renglón → sigue párrafo', (await html()).includes('<p>Renglón común</p>'), await html());
  await p.evaluate((f) => { setDoc('<ul><li><p>[ítem]</p></li></ul>'); aplicarFormato(f); }, fmt);
  check('en una lista no cambia el tipo', (await html()).includes('<li><p>ítem</p></li>'), await html());
  // Celdas elegidas (varias zonas)
  await p.evaluate(() => setDoc('<p>|x</p>'));

  // ---------- Texto de WhatsApp ----------
  await p.evaluate(() => { setDoc('<p>|</p>'); setModos({ lang: 'whatsapp' }); });
  const cls = await p.evaluate(() => ({ c: ed.view.dom.className, sp: ed.view.dom.getAttribute('spellcheck'), f: getComputedStyle(ed.view.dom).fontFamily }));
  check('modo WhatsApp: clase modo-wa, con corrector, sin letra fija', cls.c.includes('modo-wa') && !cls.c.includes('modo-codigo') && cls.sp === 'true' && !/mono/i.test(cls.f), cls);
  await p.keyboard.type('Hola *mundo* y _cursiva_ y ~tachado~');
  check('escribir *x* no lo convierte (queda el texto con marcas)', (await html()) === '<p>Hola *mundo* y _cursiva_ y ~tachado~</p>', await html());
  const vis = await p.evaluate(() => {
    const q = (s) => document.querySelector(`.ProseMirror ${s}`);
    return { b: q('.tk-wa-b')?.textContent, bw: getComputedStyle(q('.tk-wa-b')).fontWeight, i: getComputedStyle(q('.tk-wa-i')).fontStyle, s: getComputedStyle(q('.tk-wa-s')).textDecorationLine, mCur: getComputedStyle(q('.tk-wa-m')).fontSize };
  });
  check('se ve negrita, cursiva y tachado', vis.b === 'mundo' && vis.bw === '700' && vis.i === 'italic' && vis.s === 'line-through', vis);
  check('en el renglón del cursor las marcas se ven', vis.mCur !== '0px', vis);
  await p.keyboard.press('Enter');
  await p.keyboard.type('Otro');
  const oculto = await p.evaluate(() => getComputedStyle(document.querySelector('.ProseMirror p .tk-wa-m')).fontSize);
  check('fuera del renglón del cursor, las marcas se esconden', oculto === '0px', oculto);
  await p.screenshot({ path: '/tmp/wa-1-modo.png' });
  // Enter sigue la lista de WhatsApp
  await p.evaluate(() => setDoc('<p>- uno|</p>'));
  await p.keyboard.press('Enter'); await p.keyboard.type('dos');
  await p.evaluate(() => setDoc('<p>3. tres|</p>'));
  await p.keyboard.press('Enter'); await p.keyboard.type('x');
  check('Enter en «3. tres» sigue con «4. »', (await html()) === '<p>3. tres</p><p>4. x</p>', await html());
  // Negrita / Cursiva de la barra ponen y sacan las marcas
  await p.evaluate(() => { setDoc('<p>una pala|bra suelta</p>'); runCommand(ed, 'bold'); });
  check('Negrita en la palabra del cursor → *palabra*', (await html()) === '<p>una *palabra* suelta</p>', await html());
  await p.evaluate(() => runCommand(ed, 'bold'));
  check('otra vez → se sacan', (await html()) === '<p>una palabra suelta</p>', await html());
  await p.evaluate(() => { setDoc('<p>[dos palabras ]fin</p>'); runCommand(ed, 'italic'); });
  check('Cursiva en lo elegido (sin el espacio)', (await html()) === '<p>_dos palabras_ fin</p>', await html());
  // Pegar: texto común con marcas queda igual; HTML con formato pasa a marcas
  await p.evaluate(() => setDoc('<p>|</p>'));
  await p.evaluate(() => {
    const dt = new DataTransfer(); dt.setData('text/plain', '*Hola*\n\n- uno\n- dos');
    ed.view.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  check('pegar texto de WhatsApp: tal cual, un renglón por línea', (await html()) === '<p>*Hola*</p><p></p><p>- uno</p><p>- dos</p>', await html());
  await p.evaluate(() => setDoc('<p>|</p>'));
  await p.evaluate(() => {
    const dt = new DataTransfer(); dt.setData('text/plain', 'Hola mundo'); dt.setData('text/html', '<p>Hola <b>mundo</b> <i>lindo</i></p><ul><li>uno</li></ul>');
    ed.view.dom.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  check('pegar con formato: pasa a marcas', (await html()) === '<p>Hola *mundo* _lindo_</p><p>- uno</p>', await html());
  // Copiar en el modo: texto de WhatsApp
  await p.evaluate(() => setDoc('<p>[*a* b</p><p>c]</p>'));
  const copiado = await p.evaluate(() => { const dt = new DataTransfer(); const ev = new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true }); ed.view.dom.dispatchEvent(ev); return dt.getData('text/plain'); });
  check('copiar en el modo: un renglón por línea, con las marcas', copiado === '*a* b\nc', copiado);
  // Sin plegado ni errores
  await p.evaluate(() => setDoc('<p>{ ( [ "sin cerrar</p><p>  sangría</p><p>  más</p><p>fin|</p>'));
  await esperar(1000);
  check('sin errores ni flechas de plegar', (await p.evaluate(() => erroresDe().length)) === 0 && !(await p.evaluate(() => document.querySelector('.pleg-flecha'))));
  // Solo lectura: todo escondido
  await p.evaluate(() => { setDoc('<p>*todo* oculto|</p>'); ed.setEditable(false); });
  check('solo lectura: marcas escondidas también en el renglón del cursor', (await p.evaluate(() => getComputedStyle(document.querySelector('.tk-wa-m')).fontSize)) === '0px');
  await p.evaluate(() => ed.setEditable(true));
  // Apagar el modo: vuelve el texto común con las marcas a la vista
  await p.evaluate(() => setModos({ lang: '' }));
  check('apagar: sin decoraciones, texto con marcas', !(await p.evaluate(() => document.querySelector('.tk-wa-m'))) && (await html()) === '<p>*todo* oculto</p>');

  // ---------- Copiar como texto de WhatsApp (conversión al revés) ----------
  await p.evaluate(() => setDoc('<h1>Título</h1><p>Hola <strong>negrita</strong>, <em>cursiva</em>, <s>tachado</s> y <strong>neg <em>y cur</em></strong> fin</p><p><strong>con espacio </strong>afuera</p><ul><li><p>uno</p><ul><li><p>sub</p></li></ul></li><li><p>dos</p></li></ul><ol><li><p>a</p></li><li><p>b</p></li></ol><ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>hecha</p></li><li data-type="taskItem" data-checked="false"><p>falta</p></li></ul><blockquote><p>citado</p></blockquote><p>a<br>b <u>sub</u>|</p>'));
  const wa = await p.evaluate(() => aWhatsApp(false, 'Mi nota'));
  const esperado = ['*Mi nota*', '', '*Título*', 'Hola *negrita*, _cursiva_, ~tachado~ y *neg _y cur_* fin', '*con espacio* afuera', '- uno', '  - sub', '- dos', '1. a', '2. b', '☑ hecha', '☐ falta', '> citado', 'a', 'b sub'].join('\n');
  check('nota entera a WhatsApp', wa === esperado, wa);
  await p.evaluate(() => setDoc('<p>Hola [<strong>neg</strong>rita y más] fin</p>'));
  check('lo elegido a WhatsApp', (await p.evaluate(() => aWhatsApp(true))) === '*neg*rita y más');
  await p.evaluate(() => setDoc('<table><tr><th><p>A</p></th><th><p>B</p></th></tr><tr><td><p><strong>1</strong></p></td><td><p>2</p></td></tr></table><p>|</p>'));
  check('tabla a renglones con «|»', (await p.evaluate(() => aWhatsApp(false))) === 'A | B\n*1* | 2', await p.evaluate(() => aWhatsApp(false)));

  // ---------- Rendimiento: nota de 3000 renglones en el modo ----------
  await p.evaluate(() => setDoc('<p>|</p>'));
  const t = await p.evaluate(() => {
    const h = Array.from({ length: 3000 }, (_, i) => `<p>Renglón ${i} con *negrita*, _cursiva_ y ~tachado~</p>`).join('');
    ed.commands.setContent(h); const t0 = performance.now(); setModos({ lang: 'whatsapp' }); const t1 = performance.now();
    ed.commands.focus('end'); const t2 = performance.now(); ed.commands.insertContent('x'); return { activar: Math.round(t1 - t0), letra: Math.round(performance.now() - t2) };
  });
  check('3000 renglones: prender el modo y escribir, rápido', t.activar < 1500 && t.letra < 800, t);
  console.log('tiempos', t);
  await b.close();
  console.log(`${ok} bien, ${fails} fallas`);
  process.exit(fails ? 1 : 0);
})();
