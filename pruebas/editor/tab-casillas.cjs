// Tab / Shift+Tab y el botón «Casillas» (v0.6.3), con teclas reales en Chrome.
const puppeteer = require('/opt/npm-tools/node_modules/puppeteer');
let fails = 0, ok = 0;
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('pageerror', (e) => { console.log('ERROR', e.message); fails++; });
  await p.goto('file:///tmp/editor-prueba/index.html');
  const html = () => p.evaluate(() => html());
  const set = (h) => p.evaluate((h) => setDoc(h), h);
  const cas = () => p.evaluate(() => runCommand(ed, 'taskList'));
  const eq = async (name, want) => { const got = await html(); if (got === want) ok++; else { fails++; console.log(`FALLA ${name}\n  esperado: ${want}\n  obtenido: ${got}`); } };
  const focusIn = () => p.evaluate(() => document.activeElement?.classList.contains('ProseMirror'));

  // --- Tab ---
  await set('<p>Hola|mundo</p>'); await p.keyboard.press('Tab'); await p.keyboard.type('x');
  await eq('tab en el cursor', '<p>Hola\tx mundo</p>'.replace(' ', ''));
  if (!(await focusIn())) { fails++; console.log('FALLA el foco salió del editor con Tab'); } else ok++;
  await set('<p>[Uno</p><p>Dos</p><p></p><p>Tr]es</p>'); await p.keyboard.press('Tab');
  await eq('tab en varios renglones', '<p>\tUno</p><p>\tDos</p><p></p><p>\tTres</p>');
  await p.keyboard.down('Shift'); await p.keyboard.press('Tab'); await p.keyboard.up('Shift');
  await eq('shift+tab en varios renglones', '<p>Uno</p><p>Dos</p><p></p><p>Tres</p>');
  await set('<p>    Cuatro|</p>'); await p.keyboard.down('Shift'); await p.keyboard.press('Tab'); await p.keyboard.up('Shift');
  await eq('shift+tab saca 4 espacios', '<p>Cuatro</p>');
  await set('<p>[Uno</p><p>]Dos</p>'); await p.keyboard.press('Tab');
  await eq('selección que termina al principio de un renglón', '<p>\tUno</p><p>Dos</p>');
  await set('<p>Uno<br>D[os<br>Tr]es</p>'); await p.keyboard.press('Tab');
  await eq('tab con saltos de línea', '<p>Uno<br>\tDos<br>\tTres</p>');
  await set('<p>Me|dio</p>'); await p.keyboard.down('Shift'); await p.keyboard.press('Tab'); await p.keyboard.up('Shift');
  await eq('shift+tab sin sangría no cambia nada', '<p>Medio</p>');
  if (!(await focusIn())) { fails++; console.log('FALLA el foco salió con Shift+Tab'); } else ok++;
  // Listas: Tab = sangría (como antes)
  await set('<ul><li><p>A</p></li><li><p>B|</p></li></ul>'); await p.keyboard.press('Tab');
  await eq('tab en lista con viñetas anida', '<ul><li><p>A</p><ul><li><p>B</p></li></ul></li></ul>');
  await set('<ul data-type="taskList"><li data-type="taskItem"><p>A</p></li><li data-type="taskItem"><p>B|</p></li></ul>'); await p.keyboard.press('Tab');
  await eq('tab en casillas anida', '<ul data-type="taskList"><li>☐<div><p>A</p><ul data-type="taskList"><li>☐<div><p>B</p></div></li></ul></div></li></ul>');
  await set('<ul data-type="taskList"><li data-type="taskItem"><p>|</p></li></ul>'); await p.keyboard.press('Tab'); await p.keyboard.type('Primera');
  await eq('tab en la primera casilla (no se puede anidar): tabulación', '<ul data-type="taskList"><li>☐<div><p>\tPrimera</p></div></li></ul>');
  // Tablas: Tab = celda siguiente (como antes)
  await set('<table><tr><td><p>a|</p></td><td><p>b</p></td></tr></table>'); await p.keyboard.press('Tab'); await p.keyboard.type('Z');
  const t = await html(); if (/<p>a<\/p><\/td><td[^>]*><p>Z<\/p>/.test(t) && !t.includes('\t')) ok++; else { fails++; console.log('FALLA tab en tabla', t); }

  // --- Casillas ---
  await set('<p>Comprar pan|</p>'); await cas(); await p.keyboard.type(' y leche');
  await eq('casilla con el cursor al final', '<ul data-type="taskList"><li>☐<div><p>Comprar pan y leche</p></div></li></ul>');
  await set('<p>Arriba</p><p>|</p><p>Abajo</p>'); await cas(); await p.keyboard.type('Nueva');
  await eq('casilla en renglón vacío', '<p>Arriba</p><ul data-type="taskList"><li>☐<div><p>Nueva</p></div></li></ul><p>Abajo</p>');
  // misma línea: la casilla y el texto a la derecha
  const geo = await p.evaluate(() => { const li = document.querySelector('.ProseMirror ul[data-type="taskList"] > li'); const l = li.querySelector('label').getBoundingClientRect(); const d = li.querySelector('div').getBoundingClientRect(); return { lx: l.right, dx: d.left, ly: l.top, dy: d.top }; });
  if (geo.dx > geo.lx && Math.abs(geo.dy - geo.ly) < 8) ok++; else { fails++; console.log('FALLA casilla y texto no quedan en el mismo renglón', geo); }
  await set('<p>[Uno</p><p></p><p>Dos</p><p>Tr]es</p>'); await cas();
  await eq('casillas en varios renglones (sin los vacíos)', '<ul data-type="taskList"><li>☐<div><p>Uno</p></div></li></ul><p></p><ul data-type="taskList"><li>☐<div><p>Dos</p></div></li><li>☐<div><p>Tres</p></div></li></ul>');
  await set('<p>Uno<br>D[os<br>Tr]es<br>Cuatro</p>'); await cas();
  await eq('casillas en renglones con salto de línea', '<p>Uno</p><ul data-type="taskList"><li>☐<div><p>Dos</p></div></li><li>☐<div><p>Tres</p></div></li></ul><p>Cuatro</p>');
  await set('<p>Uno<br>Do|s<br>Tres</p>'); await cas(); await p.keyboard.type('!');
  await eq('casilla en un renglón del medio', '<p>Uno</p><ul data-type="taskList"><li>☐<div><p>Do!s</p></div></li></ul><p>Tres</p>');
  await set('<ul data-type="taskList"><li data-type="taskItem"><p>Ya</p></li></ul><p>[Otra</p><p>Ma]s</p>'); await cas();
  await eq('se une a la lista de arriba', '<ul data-type="taskList"><li>☐<div><p>Ya</p></div></li><li>☐<div><p>Otra</p></div></li><li>☐<div><p>Mas</p></div></li></ul>');
  await cas();
  await eq('todas casillas: las saca', '<ul data-type="taskList"><li>☐<div><p>Ya</p></div></li></ul><p>Otra</p><p>Mas</p>');
  await set('<p>|Sangría</p>'); await p.keyboard.press('Tab'); await cas();
  await eq('renglón con tabulación: la casilla va al principio', '<ul data-type="taskList"><li>☐<div><p>\tSangría</p></div></li></ul>');
  await set('<table><tr><td><p>[a</p><p>b]</p></td><td><p>c</p></td></tr></table>'); await cas();
  const t2 = await html(); if (/<td[^>]*><ul data-type="taskList"><li>☐<div><p>a<\/p><\/div><\/li><li>☐<div><p>b<\/p><\/div><\/li><\/ul><\/td>/.test(t2)) ok++; else { fails++; console.log('FALLA casillas en celda', t2); }
  await set('<ul><li><p>Viñeta|</p></li></ul>'); await cas();
  await eq('en lista con viñetas: la convierte (como antes)', '<ul data-type="taskList"><li>☐<div><p>Viñeta</p></div></li></ul>');
  await p.screenshot({ path: '/tmp/editor-prueba/casillas.png' });
  console.log(`${ok} bien, ${fails} fallas`);
  await b.close();
  process.exit(fails ? 1 : 0);
})();
