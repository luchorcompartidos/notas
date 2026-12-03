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

// ---------- Parte 2 (v0.6.1): fecha → propuesta de recordatorio ----------
const dictar = async (frase, nueva = false) => {
  await pg.evaluate(async (frase, nueva) => {
    window.log.length = 0;
    if (nueva) await window.t.newVoiceNote(); else window.t.startVoice();
    window.sr.emit('start'); window.sr.result([[frase, true]]); window.sr.emit('end');
  }, frase, nueva);
  await wait(150);
};
const abierto = () => pg.evaluate(() => $('#sheet').classList.contains('open'));
const enPropuesta = () => pg.evaluate(() => $('#sheet').classList.contains('open') && !$('#voz-rem').hidden && $('#voz-actions').hidden);

// 8. Opción A (por defecto): menciona una fecha → el texto entra y el panel propone el recordatorio
await dictar('pagar la luz mañana a las 18', true);
log = await L();
ok(log.includes('["insert","pagar la luz mañana a las 18",true]'), 'A: el texto entra completo', log);
ok(await enPropuesta(), 'A: el panel queda abierto con la propuesta');
const cuando = await pg.$eval('#voz-rem-when', (e) => e.textContent);
const manana = await pg.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getDate()}/${d.getMonth() + 1} 18:00`; });
ok(cuando === `Recordatorio: ${manana}`, 'A: muestra la fecha propuesta', cuando);
ok((await pg.$eval('#voz-rem-why', (e) => e.textContent)) === 'Para toda la nota · por «mañana a las 18»', 'A: dice por qué y para qué');
await pg.screenshot({ path: '/tmp/voz-prueba/propuesta.png' });
await pg.$eval('#voz-rem-ok', (e) => e.click());
await wait(100);
log = await L();
const guardado = await pg.evaluate(() => window.log.find((x) => x[0] === 'saveReminder')?.[1]);
const esperado = await pg.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(18, 0, 0, 0); return d.getTime(); });
ok(guardado && guardado.at === esperado && guardado.noteId === 'n1' && guardado.itemId === null && guardado.repeat === null, '«Confirmar» guarda el recordatorio', JSON.stringify(guardado));
ok(!(await abierto()), '«Confirmar» cierra el panel');

// 9. «Quitar» no guarda nada; «Editar» abre el formulario con la fecha
await dictar('el viernes llevar el auto');
ok(await enPropuesta(), 'propuesta para «el viernes»');
await pg.$eval('#voz-rem-no', (e) => e.click());
await wait(100);
ok(!(await L()).includes('saveReminder') && !(await abierto()), '«Quitar» cierra sin guardar');
await dictar('en 2 horas sacar la ropa');
await pg.$eval('#voz-rem-edit', (e) => e.click());
await wait(300);
log = await L();
ok(/\["form","n1",\d{13}\]/.test(log) && !log.includes('saveReminder'), '«Editar» abre el formulario con la fecha propuesta', log);

// 10. Sin fecha: se cierra como antes; Atrás en la propuesta = Quitar
await dictar('comprar fideos');
ok(!(await abierto()) && !(await L()).includes('saveReminder'), 'sin fecha no propone nada');
await dictar('hoy a las 23:30 apagar el horno');
await pg.evaluate(() => closeOverlays());
await wait(500);
log = await L();
ok(!log.includes('saveReminder') && !log.includes('goBack'), 'Atrás en la propuesta no guarda ni descarta la nota', log);

// 11. Casilla: si el texto quedó en una casilla, el recordatorio es para esa casilla
await pg.evaluate(() => { window.fakeCasilla = { id: 'c7', text: 'leche' }; });
await dictar('mañana a la mañana');
ok((await pg.$eval('#voz-rem-why', (e) => e.textContent)).startsWith('Para la casilla «leche»'), 'en una casilla, lo dice');
await pg.$eval('#voz-rem-ok', (e) => e.click());
await wait(100);
const enCasilla = await pg.evaluate(() => window.log.find((x) => x[0] === 'saveReminder')?.[1]);
ok(enCasilla?.itemId === 'c7' && enCasilla?.itemText === 'leche', '«Confirmar» lo guarda para la casilla', JSON.stringify(enCasilla));
await pg.evaluate(() => { window.fakeCasilla = null; });

// 12. Opción B: solo con la palabra clave (que no queda en la nota)
await pg.evaluate(() => { state.org.settings.voiceReminder = 'keyword'; });
await dictar('pagar el gas mañana');
ok(!(await abierto()), 'B: sin «recordame» no propone');
await dictar('Recordame que mañana pago el gas');
log = await L();
ok(log.includes('["insert","mañana pago el gas",false]') && await enPropuesta(), 'B: con «recordame» saca la palabra y propone', log);
await pg.$eval('#voz-rem-no', (e) => e.click());
await wait(100);
// «recordame» sin fecha: ofrece elegirla
await dictar('recordame comprar yerba');
ok((await pg.$eval('#voz-rem-when', (e) => e.textContent)) === '¿Agregar un recordatorio?' && (await pg.$eval('#voz-rem-ok', (e) => e.textContent)) === 'Elegir fecha' && await pg.$eval('#voz-rem-edit', (e) => e.hidden), '«recordame» sin fecha: «Elegir fecha»');
await pg.$eval('#voz-rem-ok', (e) => e.click());
await wait(300);
ok((await L()).includes('["form","n1",null]'), '«Elegir fecha» abre el formulario');
// Opción A también saca la palabra clave
await pg.evaluate(() => { state.org.settings.voiceReminder = 'always'; });
await dictar('Acordate de regar las plantas el sábado');
ok((await L()).includes('["insert","regar las plantas el sábado",false]') && await enPropuesta(), 'A: también saca la palabra clave');
await pg.$eval('#voz-rem-no', (e) => e.click());
await wait(100);
// Solo la palabra clave: como si no se hubiera entendido nada
await dictar('recordame');
ok(!(await L()).includes('"insert"') && (await pg.$eval('#voz-error', (e) => e.hidden)) === false, 'solo «recordame»: no agrega nada y avisa');
await pg.$eval('#voz-done', (e) => e.click());
await wait(100);
// Hora por defecto
await pg.evaluate(() => { state.org.settings.voiceDefaultHour = '07:45'; });
await dictar('pasado mañana dentista');
ok((await pg.$eval('#voz-rem-when', (e) => e.textContent)).endsWith('07:45'), 'usa la hora por defecto de Ajustes');
await pg.$eval('#voz-rem-no', (e) => e.click());

await pg.screenshot({ path: '/tmp/voz-prueba/fin.png' });
await b.close();
console.log(fallas ? `${fallas} con problemas` : 'Todo bien');
process.exit(fallas ? 1 : 0);
