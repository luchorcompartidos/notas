// Pegar texto con tabulaciones y «Convertir en tabla» (v0.8.4) en la app real (con Yjs), sin cuenta, en Chrome.
// Uso, desde la raíz: npm install --no-package-lock && npx vite build && node pruebas/pegar/run.cjs   (no subir node_modules ni dist)
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
const http = require('http'); const fs = require('fs'); const path = require('path');
const DIST = path.join(__dirname, '../../dist');
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = decodeURIComponent(q.url.split('?')[0]).replace(/^\/notas\//, '/'); if (f === '/') f = '/index.html';
  fs.readFile(path.join(DIST, f), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
let ok = 0; let fails = 0;
const es = (n, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { fails++; console.log(`FALLA ${n}\n  esperado: ${JSON.stringify(want)}\n  obtenido: ${JSON.stringify(got)}`); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
srv.listen(4179, async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  try {
    const p = await b.newPage();
    p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
    await p.setViewport({ width: 360, height: 740, isMobile: true, hasTouch: true });
    await p.goto('http://localhost:4179/notas/');
    await espera(2500);
    await p.screenshot({ path: '/tmp/pegar-0.png' });
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.offsetParent && /sin cuenta/i.test(e.textContent)); x?.click(); });
    await espera(1500);
    await p.evaluate(() => document.querySelector('#fab').click());
    await p.waitForSelector('#editor .ProseMirror'); await espera(1800);
    // Resumen: «P:texto» por párrafo y «T:a|b/c|d» por tabla (sin el renglón vacío del final).
    const doc = () => p.evaluate(() => {
      const out = [];
      document.querySelector('#editor .ProseMirror').editor.state.doc.forEach((n) => {
        if (n.type.name !== 'table') { out.push(`P:${n.textContent}`); return; }
        const rs = []; n.forEach((r) => { const c = []; r.forEach((x) => c.push(x.textContent)); rs.push(c.join('|')); });
        out.push(`T:${rs.join('/')}`);
      });
      while (out.length > 1 && out[out.length - 1] === 'P:') out.pop();
      return out;
    });
    const poner = async (h, pos) => { await p.evaluate((h, pos) => { const ed = document.querySelector('#editor .ProseMirror').editor; ed.commands.setContent(h, true); ed.commands.focus(pos ?? 'end'); }, h, pos); await espera(600); };
    const pegar = async (text, html) => { await p.evaluate((text, html) => { const d = new DataTransfer(); d.setData('text/plain', text); if (html) d.setData('text/html', html); document.querySelector('#editor .ProseMirror').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text, html); await espera(60); };
    const barra = () => p.evaluate(() => { const n = document.querySelector('#paste-bar'); return n.hidden ? null : [...n.querySelectorAll('.tbl-btn')].filter((x) => !x.hidden).map((x) => (x.classList.contains('on') ? '*' : '') + x.dataset.pegado).join(' '); });
    const toca = async (m) => { await p.tap(`#paste-bar [data-pegado="${m}"]`); await espera(700); };
    const cmd = async (c) => { await p.evaluate((c) => document.querySelector('#editor .ProseMirror').editor.commands[c](), c); await espera(80); };

    // Un renglón, en el medio de otro
    await poner('<p>Hola mundo</p>', 6); await pegar('A\t\t\tB\tC');
    es('un renglón: texto en el cursor', await doc(), ['P:Hola A\t\t\tB\tCmundo']);
    es('barra', await barra(), '*texto tabla sinVacias');
    await p.screenshot({ path: '/tmp/pegar-1.png' });
    await toca('tabla'); es('a tabla', await doc(), ['P:Hola ', 'T:A|||B|C', 'P:mundo']);
    await p.screenshot({ path: '/tmp/pegar-2.png' });
    es('la barra de tabla no se superpone', await p.evaluate(() => document.querySelector('#table-bar').hidden), true);
    await toca('sinVacias'); es('sin vacías', await doc(), ['P:Hola ', 'T:A|B|C', 'P:mundo']);
    await toca('texto'); es('de vuelta a texto', await doc(), ['P:Hola A\t\t\tB\tCmundo']);
    await toca('tabla'); await cmd('undo'); es('un Deshacer saca todo', await doc(), ['P:Hola mundo']);
    es('y cierra la barra', await barra(), null);
    await cmd('redo'); es('rehacer', await doc(), ['P:Hola ', 'T:A|||B|C', 'P:mundo']);

    // Varios renglones, vacíos en el medio, tabulaciones al principio
    await poner('<p></p>'); await pegar('x\t\t1\r\n\r\n\ty\t2\r\nz\t\t3\r\n');
    es('varios: texto tal cual', await doc(), ['P:x\t\t1', 'P:', 'P:\ty\t2', 'P:z\t\t3']);
    es('columna con un dato: no hay vacías', await barra(), '*texto tabla');
    await toca('tabla'); es('varios a tabla', await doc(), ['T:x||1/|y|2/z||3']);
    await toca('texto'); await p.keyboard.type('!'); await espera(60);
    es('escribir cierra la barra y sigue al final', [await barra(), (await doc()).pop()], [null, 'P:z\t\t3!']);
    await poner('<p></p>'); await pegar('a\t\tb\nc\t\td'); await toca('sinVacias');
    es('columna vacía en todas', await doc(), ['T:a|b/c|d']);
    await toca('cerrar'); es('✕ cierra y no cambia', [await barra(), await doc()], [null, ['T:a|b/c|d']]);
    await p.keyboard.type('Q'); await espera(60);
    es('después de una tabla se escribe', (await doc()).join('').includes('Q'), true);
    await poner('<p></p>'); await pegar('\tcon sangría\n\t\totra'); es('solo sangría: sin barra', [await barra(), await doc()], [null, ['P:\tcon sangría', 'P:\t\totra']]);

    // Con HTML
    await poner('<p></p>'); await pegar('a\tb', '<table><tr><td>a</td><td><b>b</b></td></tr></table>');
    es('HTML con tabla: tabla', [await barra(), await doc()], ['texto *tabla', ['T:a|b']]);
    await toca('texto'); es('a texto', await doc(), ['P:a\tb']);
    await poner('<p></p>'); await pegar('a\t\tb', '<table><tr><td>a</td><td></td><td><b>b</b></td></tr></table>'); await toca('sinVacias');
    es('HTML sin vacías, con formato', [await doc(), await p.evaluate(() => document.querySelector('#editor td strong')?.textContent)], [['T:a|b'], 'b']);
    await poner('<p></p>'); await pegar('a\t\tb', '<p>a b</p>'); es('HTML que pierde las tabulaciones: manda el texto', await doc(), ['P:a\t\tb']);

    // Copiar y pegar de verdad dentro de ANote (con negrita)
    await poner('<p></p>');
    await p.evaluate(() => { const ed = document.querySelector('#editor .ProseMirror').editor; ed.commands.setContent({ type: 'doc', content: [['Uno', '1'], ['Dos', '2']].map(([a, n]) => ({ type: 'paragraph', content: [{ type: 'text', text: a, marks: [{ type: 'bold' }] }, { type: 'text', text: `\t\t${n}` }] })) }); ed.commands.focus(); ed.commands.selectAll(); });
    await p.keyboard.down('Control'); await p.keyboard.press('c'); await p.keyboard.up('Control');
    await p.evaluate(() => document.querySelector('#editor .ProseMirror').editor.commands.clearContent()); await espera(600);
    await p.keyboard.down('Control'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await espera(200);
    es('copiado en ANote', [await barra(), await doc()], ['*texto tabla sinVacias', ['P:Uno\t\t1', 'P:Dos\t\t2']]);
    await toca('sinVacias'); es('a tabla con negrita', [await doc(), await p.evaluate(() => document.querySelectorAll('#editor td strong').length)], [['T:Uno|1/Dos|2'], 2]);
    await p.evaluate(() => document.querySelector('#editor .ProseMirror').editor.commands.clearContent()); await espera(600);
    await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('v'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await espera(200);
    es('Ctrl + Shift + V', [await barra(), await doc()], [null, ['P:Uno\t\t1', 'P:Dos\t\t2']]);

    await poner('<p></p>'); await pegar('a\tb\nc\td', '<p data-pm-slice="1 1 []">a\tb</p><p>c\td</p>');
    es('HTML con tabulaciones: texto', await doc(), ['P:a\tb', 'P:c\td']);
    await toca('tabla'); await toca('texto'); await p.keyboard.type('!'); await espera(60);
    es('y el cursor sigue al final', await doc(), ['P:a\tb', 'P:c\td!']);
    await poner('<p></p>'); await pegar('a\tb', '<div>a\tb</div><div></div>'.replace('<div></div>', '')); await toca('tabla'); await toca('texto');
    es('un renglón con HTML ajeno', await doc(), ['P:a\tb']);

    // Dentro de una tabla: como antes, sin barra. Celdas propias sin HTML (APK): tabla.
    await poner('<table><tr><td><p>k</p></td><td><p>v</p></td></tr></table>', 3); await pegar('m\tn'); es('en una celda: sin barra', await barra(), null);
    await poner('<table><tr><td><p>k</p></td><td><p>v</p></td></tr></table>', 3);
    await p.evaluate(() => { document.querySelector('#table-bar [data-tbl="menu"]').click(); }); await espera(500);
    await p.evaluate(() => { [...document.querySelectorAll('#sheet button')].find((x) => /copiar fila/i.test(x.textContent)).click(); }); await espera(600);
    await p.keyboard.press('Escape'); await espera(400);
    await poner('<p></p>'); await pegar('k\tv'); es('«Copiar fila» y pegar: tabla', [await barra(), await doc()], ['texto *tabla', ['T:k|v']]);

    // Convertir en tabla
    const abrir = async () => { await p.evaluate(() => document.querySelector('#toolbar [data-cmd="table"]').click()); await espera(600); };
    await poner('<p>antes</p><p>a@@<strong>b</strong></p><p>c@@d</p><p>después</p>'.replace(/@/g, '&#9;'));
    await p.evaluate(() => { const ed = document.querySelector('#editor .ProseMirror').editor; const P = (c) => ({ type: 'paragraph', content: c }); const T = (text, b) => ({ type: 'text', text, ...(b ? { marks: [{ type: 'bold' }] } : {}) }); ed.commands.setContent({ type: 'doc', content: [P([T('antes')]), P([T('a\t\t'), T('b', 1)]), P([T('c\t\td')]), P([T('después')])] }, true); ed.commands.focus(10); }); await espera(600);
    const antes = await doc();
    await abrir(); await p.screenshot({ path: '/tmp/pegar-3.png' });
    await p.tap('#tbl-conv-sin'); await espera(600);
    es('convertir sin vacías', [await barra(), await doc()], ['texto tabla *sinVacias', ['P:antes', 'T:a|b/c|d', 'P:después']]);
    await toca('tabla'); es('con vacías', await doc(), ['P:antes', 'T:a||b/c||d', 'P:después']);
    await toca('texto'); es('vuelve al texto', await doc(), antes);
    await poner('<p>sin nada</p>'); await abrir(); es('sin tabulaciones no se ofrece', await p.evaluate(() => !!document.querySelector('#tbl-conv')), false);
    await p.tap('#tbl-insert'); await espera(500); es('insertar tabla sigue igual', (await doc()).some((x) => x.startsWith('T:')), true);

    // Barra entera a 360 y 320 px, y en la PC
    for (const w of [360, 320, 1100]) {
      await p.setViewport({ width: w, height: 740 }); await espera(400);
      await poner('<p></p>'); await pegar('A\t\tB');
      const m = await p.evaluate(() => { const n = document.querySelector('#paste-bar'); return [n.scrollWidth <= n.clientWidth, n.getBoundingClientRect().bottom <= document.querySelector('#toolbar').getBoundingClientRect().top + 1]; });
      es(`barra a ${w} px (entra entera, arriba de la de formato)`, m, [true, true]);
      await p.screenshot({ path: `/tmp/pegar-w${w}.png` });
    }
  } catch (e) { fails++; console.log('ERROR', e.stack); }
  console.log(`${ok} bien, ${fails} fallas`);
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
});
