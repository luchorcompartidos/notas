// Renglones sin cortar (v0.7.3), con el editor real y teclas de verdad en Chrome.
// Uso: bash pruebas/editor/correr.sh pruebas/editor/sin-cortar.cjs   (deja capturas en /tmp/sin-cortar-*.png)
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
let fails = 0, ok = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { fails++; console.log(`FALLA ${name}`, extra === undefined ? '' : JSON.stringify(extra)); } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width: 560, height: 560, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await p.goto('file:///tmp/editor-prueba/index.html');
  await esperar(100);
  await p.evaluate(() => { document.documentElement.style.setProperty('--primary', '#6750A4'); document.documentElement.style.setProperty('--primary-container', '#EADDFF'); });
  const largo = 'Este es un renglón muy largo que no entra en el ancho de la pantalla y que con la opción de renglones sin cortar queda en una sola línea para leerlo deslizando hacia la derecha hasta el final.';
  const doc = `<p>Uno corto</p><p>${largo}</p><p>Tres<br>${largo}</p><ul><li><p>Lista: ${largo}</p></li></ul><p>Fin|</p>`;
  await p.evaluate((h) => setDoc(h), doc);
  const html0 = await p.evaluate(() => html());
  const alto = (i) => p.evaluate((i) => document.querySelectorAll('.ProseMirror > p')[i].getBoundingClientRect().height, i);
  const est = () => p.evaluate(() => {
    const ed = document.getElementById('ed'); const pm = document.querySelector('.ProseMirror');
    return { cont: ed.className, pm: pm.className, sl: ed.scrollLeft, sw: ed.scrollWidth, cw: ed.clientWidth, sx: ed.style.getPropertyValue('--sx') };
  });
  await p.evaluate(() => setModos({ nros: true }));
  const textoX = () => p.evaluate(() => { const r = document.createRange(); const t = document.querySelectorAll('.ProseMirror > p')[0].firstChild; r.setStart(t, 0); r.setEnd(t, 1); return r.getBoundingClientRect().left - document.getElementById('ed').getBoundingClientRect().left; });
  const xAntes = await textoX();
  const altoCortado = await alto(1);
  check('con la numeración, el renglón largo se corta (varias líneas)', altoCortado > 50, altoCortado);
  await p.evaluate(() => setModos({ sinCortar: true }));
  let e = await est();
  check('clases: sin-cortar en la nota y pm-scroll-h en el contenedor', e.pm.includes('sin-cortar') && e.cont.includes('pm-scroll-h'), e);
  check('el renglón largo queda en una sola línea', (await alto(1)) < 30, await alto(1));
  check('se puede deslizar a la derecha', e.sw > e.cw + 300, e);
  check('la lista también en una línea', (await p.evaluate(() => document.querySelector('.ProseMirror li p').getBoundingClientRect().height)) < 30);
  const sticky = await p.evaluate(() => {
    const top = getComputedStyle(document.querySelector('.ProseMirror > p'), '::before');
    const br = getComputedStyle(document.querySelector('.ProseMirror > p .nro-br'));
    const li = getComputedStyle(document.querySelector('.ProseMirror li p'), '::before');
    return { top: top.position, br: br.position, li: li.position, bg: top.backgroundColor };
  });
  check('números de primer nivel fijos (sticky) con fondo; los de las listas siguen a --sx', sticky.top === 'sticky' && sticky.br === 'sticky' && sticky.li === 'absolute' && sticky.bg !== 'rgba(0, 0, 0, 0)', sticky);
  const x0 = await textoX();
  await p.screenshot({ path: '/tmp/sin-cortar-1-inicio.png' });
  await p.evaluate(() => { document.getElementById('ed').scrollLeft = 300; });
  await esperar(80);
  e = await est();
  check('al deslizar: --sx y clase «desplazado»', e.sx === '300px' && e.cont.includes('desplazado'), e);
  check('el texto se movió 300 px', Math.abs((await textoX()) - (x0 - 300)) < 2, [x0, await textoX()]);
  // ¿Qué hay en el margen de los números? Con el fondo del número encima, el punto del margen no muestra texto: se mide el color.
  const marca = await p.evaluate(() => {
    const s = getComputedStyle(document.querySelector('.ProseMirror > p'), '::before');
    const sep = getComputedStyle(document.querySelector('.ProseMirror'), '::after');
    return { bg: s.backgroundColor, color: s.color, sombra: s.boxShadow, sep: sep.borderLeftWidth, sepLeft: sep.left };
  });
  check('marca de desplazado: margen teñido, sombra y línea gruesa', marca.bg === 'rgb(234, 221, 255)' && marca.sombra !== 'none' && marca.sep === '2px', marca);
  await p.screenshot({ path: '/tmp/sin-cortar-2-desplazado.png' });
  await p.evaluate(() => { document.getElementById('ed').scrollLeft = 0; });
  await esperar(80);
  check('al volver al principio se quita la marca', !(await est()).cont.includes('desplazado'));
  // Teclado: Fin lleva a la vista el final del renglón; Inicio vuelve al principio (sin quedar tapado por los números)
  await p.evaluate(() => { const pos = []; ed.state.doc.descendants((n, q) => { if (n.isTextblock && n.textContent.startsWith('Este es')) pos.push(q + 3); }); ed.commands.setTextSelection(pos[0]); ed.commands.focus(); });
  await p.keyboard.press('End'); await esperar(80);
  check('Fin: se desliza hasta el final del renglón', (await est()).sl > 300, await est());
  await p.keyboard.type('!');
  await p.keyboard.press('Home'); await esperar(80);
  const caret = await p.evaluate(() => { const r = window.getSelection().getRangeAt(0).getBoundingClientRect(); const ed = document.getElementById('ed'); return { x: r.left - ed.getBoundingClientRect().left, sl: ed.scrollLeft, gut: parseFloat(getComputedStyle(document.querySelector('.ProseMirror')).paddingLeft) }; });
  check('Inicio: vuelve y el cursor no queda tapado por los números', caret.sl < 30 && caret.x >= caret.gut - 2, caret);
  const texto0 = await textoX();
  check('el texto empieza donde empezaba antes de activar la opción', Math.abs(texto0 - xAntes) < 1.5 && Math.abs(x0 - xAntes) < 1.5, [texto0, x0, xAntes]);
  check('escribir anda (el texto cambió solo donde se escribió)', (await p.evaluate(() => html())) === html0.replace('hasta el final.</p><p>Tres', 'hasta el final.!</p><p>Tres'), await p.evaluate(() => html()));
  // Apagar la numeración apaga también los renglones sin cortar (pero se recuerda)
  await p.evaluate(() => setModos({ nros: false }));
  e = await est();
  check('sin numeración: se corta otra vez y no se desliza', !e.pm.includes('sin-cortar') && !e.cont.includes('pm-scroll-h') && e.sl === 0 && (await alto(1)) > 50, e);
  await p.evaluate(() => setModos({ nros: true }));
  check('con la numeración otra vez, vuelve sin cortar', (await est()).pm.includes('sin-cortar') && (await alto(1)) < 30);
  await p.evaluate(() => setModos({ sinCortar: false }));
  check('apagado: se corta otra vez', !(await est()).cont.includes('pm-scroll-h') && (await alto(1)) > 50);
  // Modo código: flechas de plegar y números fijos
  const codigo = 'function f(a) {\n\tif (a) {\n\t\treturn "' + 'x'.repeat(120) + '";\n\t}\n}';
  await p.evaluate(() => { setDoc('<p>|</p>'); setModos({ lang: 'js', nros: true, sinCortar: true }); });
  await p.evaluate((text) => { const dt = new DataTransfer(); dt.setData('text/plain', text); document.querySelector('.ProseMirror').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, codigo);
  await esperar(100);
  await p.screenshot({ path: '/tmp/sin-cortar-3-codigo.png' });
  await p.evaluate(() => { document.getElementById('ed').scrollLeft = 200; });
  await esperar(80);
  const fl = await p.evaluate(() => getComputedStyle(document.querySelector('.pleg-flecha'), '::before').left);
  const flEsperado = `${20 + 2 * 7.5 + 11 + 200}px`;  // relleno del contenedor (20) + números + 11 + lo deslizado
  check('modo código: la flecha sigue fija en el margen', fl === flEsperado, [fl, flEsperado]);
  await p.screenshot({ path: '/tmp/sin-cortar-4-codigo-desplazado.png' });
  // La nota no cambia por el modo
  await p.evaluate(() => setModos({ sinCortar: false, lang: '', nros: false }));
  const resto = await p.evaluate(() => ({ st: document.getElementById('ed').getAttribute('style').replace(/\s/g, ''), cls: document.getElementById('ed').className, sl: document.getElementById('ed').scrollLeft }));
  check('sin restos al apagar todo', resto.st === 'padding:20px;width:500px;' && !resto.cls && resto.sl === 0, resto);
  await b.close();
  console.log(`${ok} bien, ${fails} fallas`);
  process.exit(fails ? 1 : 0);
})();
