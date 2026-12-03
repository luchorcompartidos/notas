// Prueba del panel del dictado por voz (camino web) con un reconocimiento de voz de mentira.
import { createRequire } from 'node:module'; const puppeteer = createRequire('/opt/npm-tools/node_modules/')('puppeteer');
// Micrófono de mentira de Chrome (un pitido) y permiso dado: así MediaRecorder graba de verdad (Parte 3, v0.6.2).
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage();
pg.on('pageerror', (e) => console.log('ERROR de la página:', e.message));
await pg.goto('http://localhost:8767/index.html');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fallas = 0;
const ok = (cond, nombre, extra = '') => { if (!cond) fallas++; console.log(`${cond ? 'OK ' : 'MAL'} ${nombre}${extra ? `  ${extra}` : ''}`); };
const L = () => pg.evaluate(() => JSON.stringify(window.log));
await wait(300);
// Las pruebas de las Partes 1 y 2 van sin audio (se apaga como si el equipo no pudiera); la Parte 3 va al final.
await pg.evaluate(() => localStorage.setItem('anote-voz-audio-off', '1'));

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

// ===== Parte 3 (v0.6.2): audio original, con el micrófono de mentira de Chrome =====
await pg.evaluate(() => { localStorage.removeItem('anote-voz-audio-off'); state.org.settings = {}; });
// Toma con audio: hablar ~1,5 s (el reconocimiento es de mentira; la grabación, de verdad)
const tomar = async (frase) => {
  await pg.evaluate(() => { window.log.length = 0; window.t.startVoice(); window.sr.emit('start'); });
  await wait(1500);
  await pg.evaluate((f) => { window.sr.result([[f, true]]); window.sr.emit('end'); }, frase);
};
const listoAudio = () => pg.waitForFunction(() => !$('#voz-aud-ok')?.disabled, { timeout: 6000 }).then(() => true, () => false);

// A. Después de la toma, el panel pregunta y deja escuchar; «Guardar en la nota»
await tomar('primera toma con audio');
await wait(100);
ok(await abierto() && (await pg.$eval('#voz-box', (e) => e.dataset.state)) === 'done', 'sin propuesta, el panel queda abierto para el audio');
ok(!(await pg.$eval('#voz-aud', (e) => e.hidden)), 'aparece «¿Guardar el audio original en la nota?»');
ok(await listoAudio(), 'el audio queda listo y se habilitan los botones');
await pg.screenshot({ path: '/tmp/voz-prueba/audio.png' });
const infoA = await pg.$eval('#voz-aud-info', (e) => e.textContent);
ok(/^Dura 0:0[1-3]\./.test(infoA), 'dice cuánto dura', infoA);
ok(await pg.$eval('#voz-aud-play', (e) => !e.hidden && e.src.startsWith('data:audio/')), 'reproductor para escucharlo antes', await pg.$eval('#voz-aud-play', (e) => e.src.slice(0, 30)));
await pg.$eval('#voz-aud-ok', (e) => e.click());
await wait(150);
log = await L();
ok(log.includes('"saveAudio","n1","data:audio/'), 'se guarda aparte', log.slice(0, 300));
ok(log.includes('"insertAudio"') && log.includes('"aud:n1/x",true'), 'se agrega a la nota (con la duración)');
ok(log.includes('Audio guardado en la nota') && !(await abierto()), 'aviso con Deshacer y el panel se cierra');

// B. «No guardar»
await tomar('segunda toma');
await listoAudio();
await pg.$eval('#voz-aud-no', (e) => e.click());
await wait(100);
log = await L();
ok(log.includes('Audio descartado') && !log.includes('saveAudio') && !(await abierto()), '«No guardar» lo descarta');
ok(await pg.evaluate(() => window.t.voiceAudios().length === 0), 'no queda pendiente');

// C. Cerrar sin contestar (Atrás) → aviso con «Guardar» y pregunta al salir de la nota
await tomar('tercera toma');
await listoAudio();
await pg.evaluate(() => closeOverlays());
await wait(500);
log = await L();
ok(log.includes('te lo pregunto al salir de la nota') && log.includes('"Guardar"'), 'al cerrar sin contestar: aviso con «Guardar»', log.slice(-200));
ok(await pg.evaluate(() => window.t.voiceAudios().length === 1), 'queda pendiente');
await pg.evaluate(async () => { window.log.length = 0; window.dialogAnswer = true; await window.t.askPendingVoiceAudios('n1'); });
log = await L();
ok(log.includes('"dialog","¿Guardar el audio original en la nota?","Guardar en la nota","No guardar"'), 'al salir de la nota pregunta (Guardar / No guardar)', log.slice(0, 200));
ok(log.includes('saveAudio') && log.includes('insertAudio'), 'al salir, «Guardar en la nota» lo guarda');
// Dos pendientes y «No guardar»
await tomar('cuarta'); await listoAudio(); await pg.evaluate(() => closeOverlays()); await wait(350);
await tomar('quinta'); await listoAudio(); await pg.evaluate(() => closeOverlays()); await wait(350);
await pg.evaluate(async () => { window.log.length = 0; window.dialogAnswer = false; await window.t.askPendingVoiceAudios('n1'); });
log = await L();
ok(log.includes('¿Guardar los 2 audios originales en la nota?') && !log.includes('saveAudio'), 'dos pendientes: una sola pregunta; «No guardar» no guarda nada');
ok(await pg.evaluate(() => window.t.voiceAudios().length === 0), 'después de salir no queda nada pendiente');

// D. Con propuesta de recordatorio: las dos preguntas en el mismo panel
await tomar('pagar la luz mañana a las 18');
await wait(100);
ok((await pg.$eval('#voz-box', (e) => e.dataset.state)) === 'proposal' && !(await pg.$eval('#voz-aud', (e) => e.hidden)) && !(await pg.$eval('#voz-rem', (e) => e.hidden)), 'con fecha: audio y recordatorio en el mismo panel');
await listoAudio();
await pg.$eval('#voz-aud-ok', (e) => e.click());
await wait(150);
ok(await abierto() && (await pg.$eval('#voz-aud', (e) => e.hidden)), 'guardar el audio deja abierta la propuesta');
await pg.$eval('#voz-rem-no', (e) => e.click());

// E. Cancelar: no queda audio
await pg.evaluate(() => { window.log.length = 0; window.t.startVoice(); window.sr.emit('start'); });
await wait(600);
await pg.$eval('#voz-cancel', (e) => e.click());
await wait(400);
ok(await pg.evaluate(() => window.t.voiceAudios().length === 0) && !(await L()).includes('saveAudio'), '«Cancelar» no deja audio');

// F. El reconocedor «no oyó nada» pero la grabación sí (dos veces seguidas): grabar a la par no anda → se apaga solo
await pg.evaluate(() => { window.log.length = 0; window.t.startVoice(); window.sr.emit('start'); });
await wait(1200);
await pg.evaluate(() => { window.sr.error('no-speech'); window.sr.emit('end'); });
await wait(800);
ok(await pg.evaluate(() => localStorage.getItem('anote-voz-audio-off') !== '1'), 'una toma sin voz con el pitido de fondo no apaga nada');
ok(await pg.evaluate(() => checkAudio({ peak: 0.5 }, { text: '', error: 'nospeech' }) === null && localStorage.getItem('anote-voz-audio-off') !== '1'), 'sordo una vez: todavía no se apaga');
ok(await pg.evaluate(() => { checkAudio({ peak: 0.5 }, { text: '', error: 'nospeech' }); return localStorage.getItem('anote-voz-audio-off') === '1'; }), 'sordo dos veces seguidas: se apaga el audio en ese equipo');
ok(await pg.evaluate(() => !voiceAudioSupport().ok && /se apagó/.test(voiceAudioSupport().reason)), 'Ajustes explica que se apagó');
ok(await pg.evaluate(() => { localStorage.clear(); checkAudio({ peak: 0.5 }, { text: '', error: 'nospeech' }); checkAudio({ peak: 0.3, dataUrl: 'data:audio/x' }, { text: 'hola', error: null }); checkAudio({ peak: 0.5 }, { text: '', error: 'nospeech' }); return localStorage.getItem('anote-voz-audio-off') !== '1'; }), 'una toma buena en el medio reinicia la cuenta');
ok(await pg.evaluate(() => { localStorage.clear(); checkAudio({ peak: 0, dataUrl: 'data:audio/x' }, { text: 'hola' }); return localStorage.getItem('anote-voz-audio-off') === '1'; }), 'grabación muda con texto reconocido: se apaga');
ok(await pg.evaluate(() => { localStorage.clear(); return checkAudio({ peak: -1, dataUrl: 'data:audio/x', ms: 900 }, { text: 'hola' })?.ms === 900 && localStorage.getItem('anote-voz-audio-off') !== '1'; }), 'sin medidor (-1) no se apaga y el audio vale');

await pg.screenshot({ path: '/tmp/voz-prueba/fin.png' });
await b.close();
console.log(fallas ? `${fallas} con problemas` : 'Todo bien');
process.exit(fallas ? 1 : 0);
