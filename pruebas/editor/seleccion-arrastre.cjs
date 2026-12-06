// Diagnóstico: arrastrar para elegir texto (como las manijas de Android) en cada modo del editor.
// Mueve la selección del DOM palabra por palabra (lo que hace Chrome al arrastrar una manija) y mira, en cada paso, si el
// editor «pelea» con la selección (la cambia, redibuja los renglones donde está o mueve el texto de lugar).
// Uso: bash pruebas/editor/correr.sh pruebas/editor/seleccion-arrastre.cjs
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

  // Arrastra el extremo de la selección palabra por palabra desde la primera palabra hasta el final.
  const arrastrar = (modo) => p.evaluate(async (modo) => {
    const dom = ed.view.dom;
    const sel = document.getSelection();
    const textos = [];
    const w = document.createTreeWalker(dom, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.trim() && !n.parentElement.closest('[contenteditable="false"]')) textos.push(n);
    const paso = () => new Promise((r) => setTimeout(r, 60));
    const ancla = textos[0];
    sel.setBaseAndExtent(ancla, 0, ancla, Math.min(4, ancla.length));
    await paso();
    const prob = { pelea: 0, redibujo: 0, movido: 0, pm: 0, pasos: 0, ej: [] };
    const scroll = document.scrollingElement.scrollTop;
    for (const t of textos.slice(0, 40)) {
      for (let off = 1; off <= t.length; off += Math.max(1, Math.floor(t.length / 3))) {
        if (!t.isConnected || !ancla.isConnected) { prob.redibujo++; if (prob.ej.length < 3) prob.ej.push('nodo de texto reemplazado'); break; }
        const foto = () => textos.filter((n) => n.isConnected && n.length).map((n) => { const r = document.createRange(); r.setStart(n, n.length - 1); r.setEnd(n, n.length); const b = r.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top)}`; }).join(' ');
        const r0 = foto();
        sel.setBaseAndExtent(ancla, 0, t, off);
        await paso();
        prob.pasos++;
        if (sel.focusNode !== t || sel.focusOffset !== off || sel.anchorNode !== ancla || sel.anchorOffset !== 0) {
          prob.pelea++; if (prob.ej.length < 3) prob.ej.push(`selección cambiada: ${sel.focusNode?.textContent?.slice(0, 15)}@${sel.focusOffset} (quería ${t.textContent.slice(0, 15)}@${off})`);
        }
        if (!t.isConnected) { prob.redibujo++; if (prob.ej.length < 3) prob.ej.push('renglón redibujado'); continue; }
        const r1 = foto();
        if (r1 !== r0) { prob.movido++; if (prob.ej.length < 3) prob.ej.push(`texto movido al llegar a «${t.textContent.slice(0, 20)}»`); }
        const head = ed.state.selection.head;
        let esperado; try { esperado = ed.view.posAtDOM(t, off); } catch { esperado = -1; }
        if (head !== esperado) prob.pm++;
      }
    }
    prob.scroll = document.scrollingElement.scrollTop - scroll;
    return prob;
  }, modo);

  const TEXTO = '<p>Primer renglón con *negrita* y _cursiva_ de WhatsApp para probar.</p><p>Segundo renglón: function f(x) { return x + 1; }</p><p>Tercer renglón con ~tachado~ y algo más de texto largo que se corta en dos líneas o más en la pantalla.</p><p>Cuarto.</p>';
  const casos = [
    ['común', {}],
    ['numerado', { nros: true }],
    ['sin cortar', { nros: true, sinCortar: true }],
    ['código JS', { lang: 'javascript' }],
    ['código JS + numerado', { lang: 'javascript', nros: true }],
    ['WhatsApp', { lang: 'whatsapp' }],
  ];
  for (const [nombre, modos] of casos) {
    await p.evaluate((t, m) => { setModos({ lang: '', nros: false, sinCortar: false }); setDoc(t.replace('Primer', 'Pri|mer')); setModos(m); }, TEXTO, modos);
    await esperar(150);
    const r = await arrastrar(nombre);
    console.log(nombre.padEnd(22), JSON.stringify(r));
    check(`${nombre}: el editor no cambia la selección`, r.pelea === 0, r.ej);
    check(`${nombre}: no redibuja los renglones`, r.redibujo === 0, r.ej);
    check(`${nombre}: el texto no se mueve`, r.movido === 0, r.ej);
    check(`${nombre}: ProseMirror sigue la selección`, r.pm === 0, r);
  }
  // WhatsApp: con algo elegido, las marcas a la vista quedan en el renglón donde estaba el cursor; al volver al cursor, siguen al cursor.
  await p.evaluate((t) => { setModos({ lang: '', nros: false, sinCortar: false }); setDoc(t.replace('Primer', 'Pri|mer')); setModos({ lang: 'whatsapp' }); }, TEXTO);
  const cur = () => p.evaluate(() => [...ed.view.dom.children].map((n, i) => (n.classList.contains('wa-cur') ? i : -1)).filter((i) => i >= 0).join());
  check('WhatsApp: marcas a la vista en el renglón del cursor', (await cur()) === '0', await cur());
  await p.evaluate(() => { const n = ed.state.doc.child(0).nodeSize + ed.state.doc.child(1).nodeSize; ed.commands.setTextSelection({ from: 3, to: n + 5 }); });
  check('WhatsApp: eligiendo hasta el 3.er renglón, siguen solo en el 1.º', (await cur()) === '0', await cur());
  await p.evaluate(() => { const n = ed.state.doc.child(0).nodeSize + ed.state.doc.child(1).nodeSize; ed.commands.setTextSelection(n + 5); });
  check('WhatsApp: con el cursor en el 3.er renglón, pasan ahí', (await cur()) === '2', await cur());
  await p.evaluate(() => { ed.commands.setTextSelection(3); ed.commands.insertContent('xx'); const n = ed.state.doc.child(0).nodeSize; ed.commands.setTextSelection({ from: 3, to: n + 2 }); });
  check('WhatsApp: escribir y después elegir: siguen en el renglón donde se escribió', (await cur()) === '0', await cur());
  // Con tabla
  await p.evaluate(() => { setModos({ lang: '', nros: false }); setDoc('<p>Ar|riba de la tabla</p><table><tr><td><p>uno dos</p></td><td><p>tres</p></td></tr></table><p>Abajo de la tabla</p>'); });
  await esperar(150);
  const rt = await arrastrar('tabla');
  console.log('tabla'.padEnd(22), JSON.stringify(rt));
  check('tabla: no redibuja', rt.redibujo === 0 && rt.movido === 0, rt.ej);

  // v0.7.7: manijas que caen en un lugar que no es texto (al lado de una imagen, en el margen de una viñeta). Sin Android,
  // ProseMirror corre la selección al texto más cercano y la vuelve a escribir (en Android eso saca las manijas); en
  // Android (con el agente de usuario de un celular) el extremo queda donde lo puso el dedo.
  const IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
  const DOC_BLOQUES = `<p>Te|xto antes de la imagen</p><img src="${IMG}" width="200" height="60"><p>Después de la imagen</p><ul><li><p>viñeta uno</p></li><li><p>viñeta dos</p></li></ul><p>Final</p>`;
  const probarBloques = (pg) => pg.evaluate(async (t) => {
    setModos({ lang: '', nros: false, sinCortar: false }); setDoc(t);
    await new Promise((r) => setTimeout(r, 80));  // setDoc enfoca en el cuadro siguiente (y pone la selección)
    const dom = ed.view.dom; const sel = document.getSelection();
    const ancla = dom.querySelector('p').firstChild;
    const lis = dom.querySelectorAll('li');
    const casos = [[dom, 2, 'después de la imagen'], [dom, 1, 'antes de la imagen'], [lis[1], 0, 'margen de la viñeta']];
    const res = [];
    for (const [n, o, nombre] of casos) {
      sel.setBaseAndExtent(ancla, 0, n, o);
      await new Promise((r) => setTimeout(r, 40));
      res.push({ nombre, pelea: sel.focusNode !== n || sel.focusOffset !== o, pm: ed.state.selection.head, esperado: ed.view.posAtDOM(n, o) });
    }
    return res;
  }, DOC_BLOQUES);
  const sinAndroid = await probarBloques(p);
  check('sin Android, ProseMirror corre la selección junto a la imagen (lo que en Android sacaba las manijas)', sinAndroid[0].pelea, sinAndroid);
  const pa = await b.newPage();
  await pa.setUserAgent('Mozilla/5.0 (Linux; Android 15; moto g84 5G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36');
  await pa.setViewport({ width: 420, height: 800, deviceScaleFactor: 2 });
  pa.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await pa.goto('file:///tmp/editor-prueba/index.html');
  await esperar(100);
  const conAndroid = await probarBloques(pa);
  console.log('Android'.padEnd(22), JSON.stringify(conAndroid));
  for (const r of conAndroid) {
    check(`Android, ${r.nombre}: el editor no cambia la selección`, !r.pelea, r);
    check(`Android, ${r.nombre}: ProseMirror sigue la selección`, r.pm === r.esperado, r);
  }
  // Con esa selección se puede copiar, poner negrita y borrar sin romper la nota.
  const usos = await pa.evaluate(async () => {
    const dom = ed.view.dom; const sel = document.getSelection();
    sel.setBaseAndExtent(dom.querySelector('p').firstChild, 6, dom, 2);
    await new Promise((r) => setTimeout(r, 40));
    const copia = ed.state.selection.content().content.textBetween(0, ed.state.selection.content().content.size, '|');
    runCommand(ed, 'bold');
    const negrita = ed.getHTML();
    const tras = JSON.stringify(ed.state.selection.toJSON());
    await new Promise((r) => setTimeout(r, 60));
    const tras2 = JSON.stringify(ed.state.selection.toJSON());
    ed.commands.deleteSelection();
    return { copia, negrita, tras, tras2, final: ed.getHTML() };
  });
  check('Android: copiar lo elegido hasta la imagen', usos.copia === 'antes de la imagen', usos);
  check('Android: negrita en lo elegido', /<strong>antes de la imagen<\/strong>/.test(usos.negrita), usos);
  check('Android: después de la negrita, lo elegido sigue elegido', JSON.parse(usos.tras2).anchor !== JSON.parse(usos.tras2).head, usos);
  check('Android: después de la negrita, borrar lo elegido deja la nota bien', /^<p>Texto <\/p><img [^>]*><p>Después de la imagen<\/p>/.test(usos.final), usos);
  // Casillas: la casilla no se puede elegir (así las manijas no caen adentro).
  const us = await pa.evaluate(() => { setDoc('<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>ca|silla</p></li></ul>'); return getComputedStyle(ed.view.dom.querySelector('li > label')).userSelect; });
  check('casillas: la casilla no se puede elegir', us === 'none', us);

  await b.close();
  console.log(`${ok} bien, ${fails} fallas`);
  process.exit(fails ? 1 : 0);
})();
