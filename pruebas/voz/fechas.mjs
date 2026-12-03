// Prueba del intérprete de fechas del dictado por voz (src/fechas-voz.js, v0.6.1).
// Uso: TZ=America/Argentina/Buenos_Aires node pruebas/voz/fechas.mjs   (desde la raíz del repo)
import { parseVoiceDate, splitKeyword } from '../../src/fechas-voz.js';

// «Ahora»: jueves 3 de diciembre de 2026, 10:00
const NOW = new Date(2026, 11, 3, 10, 0).getTime();
const f = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
let fallas = 0;
const caso = (texto, esperado, opts = {}) => {
  const r = parseVoiceDate(texto, { now: opts.now ?? NOW, defaultHour: opts.defaultHour ?? '09:00' });
  const got = r ? f(r.at) : null;
  const ok = got === esperado && (!opts.phrase || r?.phrase === opts.phrase);
  if (!ok) fallas++;
  console.log(`${ok ? 'OK ' : 'MAL'} «${texto}» → ${got}${r ? `  [${r.phrase}]` : ''}${ok ? '' : `   (esperado: ${esperado}${opts.phrase ? ` [${opts.phrase}]` : ''})`}`);
};

// Días
caso('Comprar pan mañana', '04/12/2026 09:00', { phrase: 'mañana' });
caso('llamar a Juan pasado mañana', '05/12/2026 09:00', { phrase: 'pasado mañana' });
caso('pagar la luz hoy', '03/12/2026 11:00'); // la hora por defecto (9:00) ya pasó → próxima hora en punto
caso('pagar la luz hoy', '03/12/2026 09:00', { now: new Date(2026, 11, 3, 7, 30).getTime() });
caso('turno con el médico el viernes', '04/12/2026 09:00');
caso('reunión el jueves', '10/12/2026 09:00'); // hoy es jueves → el de la semana que viene
caso('cumple de Ana el lunes que viene', '07/12/2026 09:00');
caso('vence el 15/12', '15/12/2026 09:00');
caso('vence el 2/1', '02/01/2027 09:00'); // ya pasó este año → el que viene
caso('vacaciones 10/01/2027', '10/01/2027 09:00');
caso('comprar 1/2 kilo de pan', null); // no es una fecha
caso('el 15 de diciembre cena', '15/12/2026 09:00', { phrase: 'el 15 de diciembre' });
caso('el primero de enero', '01/01/2027 09:00');
caso('el 1° de marzo de 2027 renovar', '01/03/2027 09:00');
caso('quince de diciembre llevar el auto', '15/12/2026 09:00');
caso('pagar el alquiler el día 10', '10/12/2026 09:00');
caso('pagar el alquiler el día 2', '02/01/2027 09:00');
caso('pagar el alquiler el 10', '10/12/2026 09:00');
caso('compré el 10 por ciento', null);
caso('en 3 días revisar', '06/12/2026 09:00');
caso('en una semana', '10/12/2026 09:00');
caso('mañana', '04/12/2026 14:30', { defaultHour: '14:30' });

// Horas
caso('mañana a las 18', '04/12/2026 18:00', { phrase: 'mañana a las 18' });
caso('mañana a las 18:30', '04/12/2026 18:30');
caso('mañana a las 6 de la tarde', '04/12/2026 18:00');
caso('mañana a las 9 de la mañana', '04/12/2026 09:00');
caso('mañana a la mañana', '04/12/2026 09:00');
caso('mañana a la tarde', '04/12/2026 15:00');
caso('mañana a la noche', '04/12/2026 21:00');
caso('mañana al mediodía', '04/12/2026 12:00');
caso('mañana a las 6 y media', '04/12/2026 18:30');
caso('mañana a las 8 y cuarto', '04/12/2026 08:15');
caso('mañana a las 7 menos cuarto', '04/12/2026 18:45');
caso('mañana a las 10 y 20', '04/12/2026 10:20');
caso('mañana a la una', '04/12/2026 13:00');
caso('mañana a las seis de la tarde', '04/12/2026 18:00');
caso('mañana a las 6 pm', '04/12/2026 18:00');
caso('mañana a las 6 a.m.', '04/12/2026 06:00');
caso('mañana 18 hs', '04/12/2026 18:00');
caso('mañana 6 de la tarde', '04/12/2026 18:00');
caso('a las 18 llamar', '03/12/2026 18:00');
caso('a las 9 llamar', '03/12/2026 21:00'); // las 9 de hoy ya pasaron → las 21
caso('a las 9 de la mañana llamar', '04/12/2026 09:00'); // ya pasó hoy → mañana
caso('a las 11 llamar', '03/12/2026 11:00');
caso('esta noche sacar la basura', '03/12/2026 21:00');
caso('esta tarde', '03/12/2026 15:00');
caso('el viernes a las 10', '04/12/2026 10:00');
caso('el 15/12 a las 20:15', '15/12/2026 20:15', { phrase: 'el 15/12 a las 20:15' });
caso('el 24 a las 21', '24/12/2026 21:00');
caso('a las 6 y un rato', '03/12/2026 18:00'); // «y un» no son minutos
caso('Me encantan las dosis chicas', null);
caso('hoy a las 8 de la mañana', null); // ya pasó

// Relativas
caso('en 10 minutos sacar la pizza', '03/12/2026 10:10');
caso('en media hora', '03/12/2026 10:30');
caso('en 2 horas', '03/12/2026 12:00');
caso('en una hora y media', '03/12/2026 11:30');
caso('en un par de horas', '03/12/2026 12:00');
caso('en dos horas', '03/12/2026 12:00');

// Sin fecha
caso('comprar pan y leche', null);
caso('la mañana estuvo linda', null);
caso('', null);

// Palabra clave
const kw = (t, esperado) => {
  const r = splitKeyword(t);
  const ok = JSON.stringify(r) === JSON.stringify(esperado);
  if (!ok) fallas++;
  console.log(`${ok ? 'OK ' : 'MAL'} clave «${t}» → ${JSON.stringify(r)}${ok ? '' : `  (esperado ${JSON.stringify(esperado)})`}`);
};
kw('Recordame comprar pan mañana', { keyword: true, text: 'comprar pan mañana' });
kw('recuérdame que mañana pago la luz', { keyword: true, text: 'mañana pago la luz' });
kw('Recordatorio: turno el viernes', { keyword: true, text: 'turno el viernes' });
kw('Recordá llamar a mamá', { keyword: true, text: 'llamar a mamá' });
kw('Acordate de sacar la basura', { keyword: true, text: 'sacar la basura' });
kw('Recordarme, pagar el gas', { keyword: true, text: 'pagar el gas' });
kw('comprar pan, recordame', { keyword: false, text: 'comprar pan, recordame' });
kw('Recordando viejos tiempos', { keyword: false, text: 'Recordando viejos tiempos' });

console.log(fallas ? `${fallas} con problemas` : 'Todo bien');
process.exit(fallas ? 1 : 0);
