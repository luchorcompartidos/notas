// Prueba del panel del dictado por voz (camino web) con un reconocimiento de voz de mentira.
import { createRequire } from 'node:module'; const puppeteer = createRequire('/opt/npm-tools/node_modules/')('puppeteer');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const pg = await b.newPage();
pg.on('pageerror', (e) => console.log('ERROR de la página:', e.message));
await pg.goto('http://localhost:8767/index.html');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fallas = 0;
const ok = (cond, nombre, extra = '') => { if (!cond) fallas++; console.log(`${cond ? 'OK ' : 'MAL'} ${nombre}${extra ? `  ${extra}` : ''}`); };
const L = () => pg.evaluate(() => JSON.stringify(window.log));
await wait(300);

// 1. Nota nueva dictada: texto en vivo, pausa → queda en la nota y se cierra el panel
await pg.evaluate(() => { window.log.length = 0; window.t.newVoiceNote(); });
await wait(150);
ok(await pg.evaluate(() => $('#sheet').classList.contains('open')), 'se abre el panel');
await pg.evaluate(() => window.sr.emit('start'));
ok((await pg.$eval('#voz-status', (e) => e.textContent)) === 'Escuchando… hablá', 'estado «Escuchando… hablá»');
await pg.evaluate(() => window.sr.result([['comprar pan', false]]));
ok((await pg.$eval('.voz-interim', (e) => e.textContent)) === 'comprar pan', 'texto en vivo (parcial)');
await pg.evaluate(() => { window.sr.result([['comprar pan y leche', true]]); window.sr.emit('end'); });
await wait(100);
let log = await L();
ok(log.includes('["insert","comprar pan y leche",true]'), 'se agrega al final de la nota nueva', log);
ok(log.includes('Nota dictada'), 'aviso «Nota dictada» con Deshacer');
ok(!(await pg.evaluate(() => $('#sheet').classList.contains('open'))), 'el panel se cierra');
await wait(400);
ok(!log.includes('goBack'), 'la nota con texto no se descarta');

// 2. Seguir dictando: mismo renglón (no al final), desde la barra de la nota
await pg.evaluate(() => { window.log.length = 0; window.t.startVoice(); });
await pg.evaluate(() => { window.sr.emit('start'); window.sr.result([['y huevos', true]]); window.sr.emit('end'); });
await wait(100);
log = await L();
ok(log.includes('["insert","y huevos",false]'), 'segundo dictado sigue donde terminó el primero', log);
await pg.evaluate(() => window.lastSnackAction());
ok((await L()).includes('undo'), '«Deshacer» deshace');

// 3. Error sin texto: mensaje en el panel, «Probar de nuevo» y «Cerrar»
await pg.evaluate(() => { window.log.length = 0; window.t.startVoice(); });
await pg.evaluate(() => { window.sr.emit('start'); window.sr.error('no-speech'); window.sr.emit('end'); });
await wait(100);
ok(!(await pg.$eval('#voz-error', (e) => e.hidden)) && (await pg.$eval('#voz-error', (e) => e.textContent)).startsWith('No se escuchó nada'), 'muestra «No se escuchó nada»');
ok(!(await pg.$eval('#voz-retry', (e) => e.hidden)) && (await pg.$eval('#voz-done', (e) => e.textContent)) === 'Cerrar', '«Probar de nuevo» y «Cerrar»');
await pg.$eval('#voz-retry', (e) => e.click());
await wait(400);
ok(await pg.evaluate(() => $('#sheet').classList.contains('open') && window.sr.started), '«Probar de nuevo» vuelve a escuchar');
await pg.evaluate(() => { window.sr.emit('start'); window.sr.result([['listo', true]]); window.sr.emit('end'); });
await wait(100);

// 4. «Listo» a mitad: para y agrega lo reconocido
await pg.evaluate(() => { window.log.length = 0; window.t.startVoice(); window.sr.emit('start'); window.sr.result([['a mitad', false]]); });
await pg.$eval('#voz-done', (e) => e.click());
ok(await pg.evaluate(() => window.sr.stopped), '«Listo» detiene el reconocimiento');
await pg.evaluate(() => window.sr.emit('end'));
await wait(100);
ok((await L()).includes('["insert","a mitad"'), 'con «Listo» queda lo reconocido (parcial)');

// 5. Cancelar en una nota nueva: no agrega nada y descarta la nota vacía
await pg.evaluate(async () => { window.log.length = 0; await window.t.newVoiceNote(); window.sr.emit('start'); window.sr.result([['no va', false]]); });
await pg.$eval('#voz-cancel', (e) => e.click());
await wait(500);
log = await L();
ok(!log.includes('"insert"') && log.includes('goBack'), 'Cancelar no agrega y descarta la nota nueva vacía', log);

// 6. Cerrar el panel (Atrás) mientras escucha = cancelar
await pg.evaluate(async () => { window.log.length = 0; await window.t.newVoiceNote(); window.sr.emit('start'); window.sr.result([['algo', false]]); closeOverlays(); });
await wait(800);
log = await L();
ok(await pg.evaluate(() => window.sr.aborted), 'Atrás cancela el reconocimiento');
ok(!log.includes('"insert"') && log.includes('goBack'), 'Atrás no agrega y descarta la nota vacía', log);

// 7. Sin permiso del micrófono
await pg.evaluate(async () => { window.log.length = 0; await window.t.newVoiceNote(); window.sr.error('not-allowed'); window.sr.emit('end'); });
await wait(100);
ok((await pg.$eval('#voz-error', (e) => e.textContent)).includes('candado'), 'sin permiso: explica cómo darlo');
await pg.$eval('#voz-done', (e) => e.click());
await wait(500);
ok((await L()).includes('goBack'), '«Cerrar» descarta la nota nueva vacía');

await pg.screenshot({ path: '/tmp/voz-prueba/fin.png' });
await b.close();
console.log(fallas ? `${fallas} con problemas` : 'Todo bien');
process.exit(fallas ? 1 : 0);
