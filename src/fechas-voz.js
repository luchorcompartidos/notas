/* fechas-voz.js — Dictado por voz, Parte 2 (v0.6.1): encuentra una fecha y una hora en un texto dictado en castellano
   (Argentina) y la palabra clave «recordame…» al principio. Sin conexión ni bibliotecas: igual en la web y en el APK.

   parseVoiceDate(texto, { now, defaultHour }) → null o { at, phrase, hasTime }
     · Días: «hoy», «mañana», «pasado mañana», «en 3 días», «en una semana», días de la semana (= el próximo; si es hoy,
       el de la semana que viene), «el 15/12», «15/12/2027», «el 15 de diciembre (de 2027)», «el día 15», «el 15» (solo
       si sigue una hora o termina la frase), «esta tarde», «esta noche».
     · Horas: «a las 18», «a las 18:30», «a las 6 y media / y cuarto / menos cuarto / y 10», «a las 6 de la tarde»,
       «a las 9 de la mañana», «a la una», «a las 6 pm», «18:30», «18 hs», «6 de la tarde», «al mediodía»; momento del día
       sin hora: «a la mañana» (hora por defecto o 9:00), «a la tarde» (15:00), «a la noche» (21:00).
     · Relativas exactas: «en 10 minutos», «en media hora», «en 2 horas», «en una hora y media», «en un par de horas».
     · Día sin hora → la hora por defecto (Ajustes). Hora sin día → hoy, o mañana si ya pasó.
     · Hora de 1 a 7 sin «de la mañana»/«am» → de la tarde (13 a 19). De 8 a 11, si hoy ya pasó, se prueba de la tarde.
     · «hoy» sin hora con la hora por defecto ya pasada → la próxima hora en punto.
     · Si el resultado queda en el pasado, no propone nada (null).
   splitKeyword(texto) → { keyword, text }: si empieza con «recordame», «recordarme», «recuérdame», «recordá»,
     «recordar», «recordatorio» o «acordate de», devuelve el texto sin esa palabra (ni «que» después). */

const NUM = {
  un: 1, uno: 1, una: 1, primero: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50,
};
const MESES = {
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7, septiembre: 8, setiembre: 8,
  octubre: 9, noviembre: 10, diciembre: 11,
};
const DIAS = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 };

const byLen = (a, b) => b.length - a.length;
const UNITS = 'uno|una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve';
const WORDS = Object.keys(NUM).sort(byLen).join('|');
const TENS = `(?:treinta|cuarenta|cincuenta) y (?:${UNITS})`;
const N = `(?:\\d{1,2}|${TENS}|${WORDS})`; // número de 0 a 59 (cifras o palabras)
// Minutos: sin «un/uno/una» sueltos («a las 6 y un rato» no es 6:01)
const NM = `(?:\\d{1,2}|${TENS}|${Object.keys(NUM).filter((w) => !/^(un|uno|una|primero)$/.test(w)).sort(byLen).join('|')})`;
const MES = Object.keys(MESES).sort(byLen).join('|');
const DIA = Object.keys(DIAS).join('|');
const PARTE = '(manana|tarde|noche|madrugada)';
const AMPM = '(?: ?([ap])\\.? ?m\\b\\.?)';

// Minúsculas y sin tildes, letra por letra (así los índices coinciden con el texto original)
function fold(s) {
  let out = '';
  for (const c of s) {
    const x = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    out += x.length === c.length ? x : c;
  }
  return out;
}

function num(t) {
  if (t == null) return null;
  t = String(t).trim();
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(treinta|cuarenta|cincuenta) y (\w+)$/);
  if (m) return NUM[m[1]] + (NUM[m[2]] ?? NaN);
  return NUM[t] ?? null;
}

const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const validDate = (y, m, d) => { const x = new Date(y, m, d); return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? x : null; };

// Primer resultado de una expresión regular con su posición
function find(re, n) {
  const m = re.exec(n);
  return m ? { m, idx: m.index, end: m.index + m[0].length } : null;
}

/* ---------- Días ---------- */
function findDay(n, today) {
  const cands = [];
  const add = (r, date, extra = {}) => { if (r && date) cands.push({ idx: r.idx, end: r.end, date, ...extra }); };
  let r;
  r = find(/\bpasado manana\b/, n); add(r, addDays(today, 2));
  r = find(/(?<!\b(?:la|esta|pasado|de|por) )\bmanana\b/, n); add(r, addDays(today, 1));
  r = find(/\bhoy\b/, n); add(r, today, { today: true });
  r = find(/\besta (?:tarde|noche)\b/, n); add(r, today, { today: true });
  r = find(new RegExp(`\\ben (${N}|una|un par de) (dias?|semanas?)\\b`), n);
  if (r) {
    const k = r.m[1] === 'un par de' ? 2 : num(r.m[1]);
    if (k != null && !Number.isNaN(k)) add(r, addDays(today, k * (r.m[2].startsWith('semana') ? 7 : 1)));
  }
  r = find(new RegExp(`\\b(?:el |este |el proximo |proximo )?(${DIA})(?: (?:que viene|proximo))?\\b`), n);
  if (r) {
    const diff = (DIAS[r.m[1]] - today.getDay() + 7) % 7 || 7;
    add(r, addDays(today, diff));
  }
  // «el 15/12» (con «el» delante, así «1/2 kilo» no es una fecha) o con año: «15/12/2027»
  r = find(/(?:\b(?:el|del|para el|hasta el) (?:dia )?)(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?\b/, n)
    || find(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/, n);
  if (r) {
    const d = Number(r.m[1]); const mo = Number(r.m[2]) - 1;
    let y = r.m[3] ? Number(r.m[3]) : today.getFullYear();
    if (y < 100) y += 2000;
    let date = validDate(y, mo, d);
    if (date && !r.m[3] && date < today) date = validDate(y + 1, mo, d);
    add(r, date);
  }
  r = find(new RegExp(`\\b(?:el )?(?:dia )?(${N}|primero)(?: ?(?:ro|°|º))? de (${MES})(?: (?:de |del )?(\\d{4}))?\\b`), n);
  if (r) {
    const d = num(r.m[1]); const mo = MESES[r.m[2]];
    const y = r.m[3] ? Number(r.m[3]) : today.getFullYear();
    let date = d ? validDate(y, mo, d) : null;
    if (date && !r.m[3] && date < today) date = validDate(y + 1, mo, d);
    add(r, date);
  }
  const after = '(?=\\s*(?:$|[,.;:!?]|a las?\\b|al mediodia|a la (?:manana|tarde|noche)|de la (?:manana|tarde|noche)))';
  r = find(new RegExp(`\\bel (?:dia (${N}|primero)\\b(?! de (?:${MES}))|(\\d{1,2}|primero)${after})`), n);
  if (r) {
    const d = num(r.m[1] || r.m[2]);
    let date = d ? validDate(today.getFullYear(), today.getMonth(), d) : null;
    if (d && (!date || date < today)) {
      const nx = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      date = validDate(nx.getFullYear(), nx.getMonth(), d);
    }
    add(r, date);
  }
  cands.sort((a, b) => a.idx - b.idx || (b.end - b.idx) - (a.end - a.idx));
  return cands[0] || null;
}

/* ---------- Horas ---------- */
function adjust(h, m, parte, ampm) {
  let ambiguous = false;
  if (ampm === 'a') { if (h === 12) h = 0; } else if (ampm === 'p' || parte === 'tarde') { if (h < 12) h += 12; } else if (parte === 'noche') { if (h >= 5 && h < 12) h += 12; } else if (!parte) {
    if (h >= 1 && h <= 7) h += 12;
    else if (h >= 8 && h <= 11) ambiguous = true;
  }
  return { h, m, ambiguous };
}

function minutesOf(word) {
  if (word === 'media') return 30;
  if (word === 'cuarto') return 15;
  const v = num(word);
  return v == null || Number.isNaN(v) ? null : v;
}

function findTime(n, defaultHour) {
  const cands = [];
  const add = (r, t) => { if (r && t && t.h >= 0 && t.h <= 23 && t.m >= 0 && t.m <= 59) cands.push({ idx: r.idx, end: r.end, ...t }); };
  let r;
  r = find(/\b(?:al )?mediodia\b/, n); if (r) add(r, { h: 12, m: 0 });
  r = find(new RegExp(`\\ba (?:las|la) (${N})\\b(?::(\\d{2})| y (media|cuarto|${NM})\\b| menos (cuarto|${NM})\\b)?(?: ?(?:hs|horas|h)\\b)?(?: de la ${PARTE}\\b|${AMPM})?`), n);
  if (r) {
    let h = num(r.m[1]); let m = 0;
    if (r.m[2]) m = Number(r.m[2]);
    else if (r.m[3]) m = minutesOf(r.m[3]);
    else if (r.m[4]) { const x = minutesOf(r.m[4]); if (x != null) { m = 60 - x; h -= 1; } }
    if (h != null && m != null && !Number.isNaN(h)) add(r, adjust(h <= 0 ? h + 12 : h, m, r.m[5], r.m[6]));
  }
  r = find(new RegExp(`\\b(\\d{1,2}):(\\d{2})\\b(?: ?(?:hs|horas|h)\\b)?(?: de la ${PARTE}\\b|${AMPM})?`), n);
  if (r) add(r, adjust(Number(r.m[1]), Number(r.m[2]), r.m[3], r.m[4]));
  r = find(/\b(\d{1,2}) ?hs\b/, n);
  if (r) add(r, adjust(Number(r.m[1]), 0, null, null));
  r = find(new RegExp(`\\b(${N})(?::(\\d{2}))? de la ${PARTE}\\b`), n);
  if (r) { const h = num(r.m[1]); if (h != null && !Number.isNaN(h)) add(r, adjust(h, r.m[2] ? Number(r.m[2]) : 0, r.m[3], null)); }
  cands.sort((a, b) => a.idx - b.idx || (b.end - b.idx) - (a.end - a.idx));
  if (cands.length) return cands[0];
  // Momento del día sin hora
  r = find(new RegExp(`\\b(?:a|por|de) la ${PARTE}\\b|\\besta (tarde|noche)\\b`), n);
  if (r) {
    const p = r.m[1] || r.m[2];
    const dh = Number(String(defaultHour).split(':')[0]);
    const h = p === 'manana' ? (dh < 12 ? dh : 9) : p === 'madrugada' ? 6 : p === 'tarde' ? 15 : 21;
    const m = p === 'manana' && dh < 12 ? Number(String(defaultHour).split(':')[1] || 0) : 0;
    return { idx: r.idx, end: r.end, h, m, part: true };
  }
  return null;
}

function relative(n, now) {
  const r = find(new RegExp(`\\ben (${N}|media|un par de) (minutos?|min|horas?|hs)\\b( y media\\b)?`), n);
  if (!r) return null;
  const k = r.m[1] === 'un par de' ? 2 : r.m[1] === 'media' ? 0.5 : num(r.m[1]);
  if (k == null || Number.isNaN(k) || k <= 0) return null;
  const unit = r.m[2].startsWith('h') ? 60 : 1;
  const mins = (k + (r.m[3] ? 0.5 : 0)) * unit;
  const at = new Date(now + mins * 60000); at.setSeconds(0, 0);
  return { at: at.getTime(), spans: [[r.idx, r.end]] };
}

function phraseOf(text, spans) {
  spans.sort((a, b) => a[0] - b[0]);
  const parts = [];
  for (const [a, b] of spans) {
    const last = parts[parts.length - 1];
    if (last && a - last[1] <= 1 + (text.slice(last[1], a).trim() === '' ? 3 : 0)) last[1] = Math.max(last[1], b);
    else parts.push([a, b]);
  }
  return parts.map(([a, b]) => text.slice(a, b).trim()).join(' … ');
}

export function parseVoiceDate(text, { now = Date.now(), defaultHour = '09:00' } = {}) {
  if (!text) return null;
  const n = fold(String(text));
  const rel = relative(n, now);
  if (rel) return rel.at > now ? { at: rel.at, phrase: phraseOf(text, rel.spans), hasTime: true } : null;

  const today = startOfDay(now);
  const day = findDay(n, today);
  const time = findTime(n, defaultHour);
  if (!day && !time) return null;
  const spans = [];
  if (day) spans.push([day.idx, day.end]);
  if (time) spans.push([time.idx, time.end]);
  const at = (d, h, m) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x.getTime(); };

  let result;
  if (time) {
    const base = day ? day.date : today;
    result = at(base, time.h, time.m);
    if (result <= now && time.ambiguous && (!day || day.today)) {
      const pm = at(base, time.h + 12, time.m);
      if (pm > now) result = pm;
    }
    if (result <= now && !day) result = at(addDays(today, 1), time.h, time.m);
  } else {
    const [dh, dm] = String(defaultHour || '09:00').split(':').map(Number);
    result = at(day.date, Number.isFinite(dh) ? dh : 9, Number.isFinite(dm) ? dm : 0);
    if (result <= now && day.today) {
      const nx = new Date(now); nx.setHours(nx.getHours() + 1, 0, 0, 0);
      result = nx.getTime();
    }
  }
  if (result <= now) return null;
  return { at: result, phrase: phraseOf(text, spans), hasTime: !!time };
}

const KEYWORD = /^\s*(?:recordarme|recordame|recuerdame|recordatorio|recordar|recorda|acordate de|acordarme de)\b[\s,:;.\-–—]*(?:que\b\s*)?/;
export function splitKeyword(text) {
  const t = String(text || '');
  const m = fold(t).match(KEYWORD);
  if (!m) return { keyword: false, text: t };
  return { keyword: true, text: t.slice(m[0].length).trim() };
}
