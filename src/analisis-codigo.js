// Modo código, Etapa 3 (v0.7.2): plegado de bloques y detección de errores de sintaxis, sin bibliotecas.
// Funciones puras sobre el mismo texto que resalta src/codigo.js (un renglón por «\n») y sus tramos [inicio, fin, clase].
// - regionesPlegado(text, lang, toks) → [[a, b], …]: el renglón a abre un bloque y se pueden ocultar los renglones a+1…b.
// - buscarErrores(text, lang, toks) → [{ a, b, msg, ref }]: tramo del texto con el error y el mensaje; «{r}» en el
//   mensaje se cambia por el número del renglón donde está la posición ref (lo hace el editor, que sabe la numeración).
// Solo sintaxis: signos sin cerrar, comillas y comentarios sin cerrar, JSON/XML mal formados, etiquetas HTML, sangría de
// Python/YAML y, en JavaScript, el propio motor del navegador (new Function: compila sin ejecutar nada).
// Ninguna búsqueda hacia adelante sin límite de renglón (regla de la v0.7.1) y nada más nuevo que Chromium 62.
import { RE_HTML } from './codigo.js';

const MAX_ERRORES = 100;
const ABRE = { '(': ')', '[': ']', '{': '}' };
const CIERRA = { ')': '(', ']': '[', '}': '{' };
const PALABRAS_BASH = { if: 'fi', case: 'esac', do: 'done' };
const CIERRE_BASH = { fi: 'if', esac: 'case', done: 'do' };

// ---------- Ayudas ----------
export function inicios(text) {
  const s = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) s.push(i + 1);
  return s;
}
export function renglonDe(starts, off) {
  let lo = 0; let hi = starts.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= off) lo = m; else hi = m - 1; }
  return lo;
}
// Tramo [a, b, clase] que contiene la posición off (lista ordenada por inicio y sin superposiciones), o null.
function tokEn(toks, off) {
  let lo = 0; let hi = toks.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (toks[m][1] <= off) lo = m + 1; else if (toks[m][0] > off) hi = m - 1; else return toks[m]; }
  return null;
}
const finDe = (text, starts, k) => (k + 1 < starts.length ? starts[k + 1] - 1 : text.length);
const sangriaDe = (line, tab = 4) => { let w = 0; for (const ch of line) { if (ch === ' ') w++; else if (ch === '\t') w += tab - (w % tab); else break; } return w; };

// Signos de un tramo del texto, salteando comentarios y textos entre comillas (y lo que diga «excluir»).
function signos(text, toks, desde, hasta, { pares = '()[]{}', excluir = 'cs', palabras = null } = {}) {
  const ev = [];
  let t = 0;
  while (t < toks.length && toks[t][1] <= desde) t++;
  let i = desde;
  while (i < hasta) {
    if (t < toks.length && toks[t][0] <= i) {
      const [a, b, c] = toks[t];
      t++;
      if (excluir.includes(c)) { i = Math.max(i, b); continue; }
      if (palabras && c === 'k') {
        const w = text.slice(a, b);
        if (palabras[w] || CIERRE_BASH[w]) { ev.push({ i: a, ch: w, fin: b }); i = b; continue; }
      }
      continue;
    }
    const lim = t < toks.length ? Math.min(hasta, toks[t][0]) : hasta;
    for (; i < lim; i++) { const ch = text[i]; if (pares.includes(ch)) ev.push({ i, ch, fin: i + 1 }); }
  }
  return ev;
}

// Empareja los signos: pares [abre, cierra] y errores (de más, sin cerrar, cruzados).
function parear(ev, errs) {
  const pares = [];
  const pila = [];
  const cierreDe = (ch) => ABRE[ch] || PALABRAS_BASH[ch];
  const aperturaDe = (ch) => CIERRA[ch] || CIERRE_BASH[ch];
  for (const e of ev) {
    if (cierreDe(e.ch)) { pila.push(e); continue; }
    const want = aperturaDe(e.ch);
    if (!pila.length) { errs?.push({ a: e.i, b: e.fin, msg: `«${e.ch}» de más: no hay un «${want}» abierto` }); continue; }
    const top = pila[pila.length - 1];
    if (top.ch === want) { pila.pop(); pares.push([top, e]); continue; }
    let k = pila.length - 1;
    while (k >= 0 && pila[k].ch !== want) k--;
    if (k >= 0) {
      for (let j = pila.length - 1; j > k; j--) errs?.push({ a: pila[j].i, b: pila[j].fin, msg: `«${pila[j].ch}» sin cerrar (falta «${cierreDe(pila[j].ch)}»)` });
      const o = pila[k];
      pila.length = k;
      pares.push([o, e]);
    } else {
      errs?.push({ a: e.i, b: e.fin, msg: `«${e.ch}» de más: se esperaba «${cierreDe(top.ch)}» para cerrar el «${top.ch}» del renglón {r}`, ref: top.i });
    }
  }
  for (const o of pila) errs?.push({ a: o.i, b: o.fin, msg: `«${o.ch}» sin cerrar (falta «${cierreDe(o.ch)}»)` });
  return pares;
}

const OPC_SIGNOS = {
  js: {}, ts: {}, java: {}, kotlin: {}, css: {}, ps: { excluir: 'csd' }, python: {}, json: { excluir: 'csa' },
  sql: { excluir: 'csa' }, bash: { pares: '[]{}', excluir: 'csd', palabras: PALABRAS_BASH },
};

// Tramos de comentarios y textos de varios renglones (se pliegan solos).
function tramosLargos(text, toks, starts, out, clases = 'cs') {
  for (const [a, b, c] of toks) {
    if (!clases.includes(c)) continue;
    const ra = renglonDe(starts, a); const rb = renglonDe(starts, Math.max(a, b - 1));
    if (rb > ra) out.push([ra, rb]);
  }
}

// ---------- Plegado ----------
export function regionesPlegado(text, lang, toks) {
  if (!text || !lang || lang === 'whatsapp') return [];  // v0.7.4: el texto de WhatsApp no se pliega
  const starts = inicios(text);
  const out = [];
  const porSignos = (desde, hasta, opc) => {
    for (const [o, c] of parear(signos(text, toks, desde, hasta, opc))) {
      const ra = renglonDe(starts, o.i); const rc = renglonDe(starts, c.i);
      // El renglón que cierra queda a la vista (como en VS Code); si tiene algo antes del signo, también.
      if (rc - ra >= 2) out.push([ra, rc - 1]);
    }
  };
  if (OPC_SIGNOS[lang]) { porSignos(0, text.length, OPC_SIGNOS[lang]); tramosLargos(text, toks, starts, out, lang === 'json' ? 'c' : 'cs'); }
  if (lang === 'python' || lang === 'yaml') porSangria(text, starts, lang, toks, out);
  if (lang === 'md') { porTitulos(text, starts, toks, out); tramosLargos(text, toks, starts, out, 's'); }
  if (lang === 'html' || lang === 'xml') {
    porEtiquetas(text, starts, lang === 'xml', out, null);
    tramosLargos(text, toks, starts, out, 'c');
    if (lang === 'html') for (const [d, h, l] of bloquesScript(text)) porSignos(d, h, OPC_SIGNOS[l]);
  }
  // Un solo bloque por renglón: el más largo.
  const mejor = new Map();
  for (const [a, b] of out) if (b > a && (!mejor.has(a) || mejor.get(a) < b)) mejor.set(a, b);
  return [...mejor].sort((x, y) => x[0] - y[0]);
}

function porSangria(text, starts, lang, toks, out) {
  const n = starts.length;
  const lines = []; const blank = []; const ind = [];
  const dentroDeTexto = renglonesDentroDe(toks, starts, 's');
  for (let k = 0; k < n; k++) {
    const l = text.slice(starts[k], finDe(text, starts, k));
    lines.push(l);
    const t = l.trim();
    blank.push(!t || (t[0] === '#' && !dentroDeTexto.has(k)));
    ind.push(sangriaDe(l, lang === 'python' ? 8 : 4));
  }
  for (let i = 0; i < n; i++) {
    if (blank[i] || dentroDeTexto.has(i)) continue;
    const seq = lang === 'yaml' && /:\s*(?:#.*)?$/.test(lines[i]);
    let last = i;
    for (let j = i + 1; j < n; j++) {
      if (blank[j] || dentroDeTexto.has(j)) continue;
      if (ind[j] > ind[i] || (seq && ind[j] === ind[i] && /^\s*-(?:\s|$)/.test(lines[j]))) { last = j; continue; }
      break;
    }
    if (last > i) out.push([i, last]);
  }
}

// Renglones que empiezan dentro de un tramo de la clase dada (texto o comentario de varios renglones).
function renglonesDentroDe(toks, starts, clases) {
  const set = new Set();
  for (const [a, b, c] of toks) {
    if (!clases.includes(c)) continue;
    let k = renglonDe(starts, a) + 1;
    while (k < starts.length && starts[k] < b) set.add(k++);
  }
  return set;
}

function porTitulos(text, starts, toks, out) {
  const enBloque = renglonesDentroDe(toks, starts, 's');
  const tit = [];
  for (let k = 0; k < starts.length; k++) {
    if (enBloque.has(k)) continue;
    const m = /^(#{1,6})[ \t]/.exec(text.slice(starts[k], starts[k] + 8));
    if (m) tit.push([k, m[1].length]);
  }
  for (let i = 0; i < tit.length; i++) {
    const [k, lvl] = tit[i];
    let fin = starts.length - 1;
    for (let j = i + 1; j < tit.length; j++) if (tit[j][1] <= lvl) { fin = tit[j][0] - 1; break; }
    while (fin > k && !text.slice(starts[fin], finDe(text, starts, fin)).trim()) fin--;
    if (fin > k) out.push([k, fin]);
  }
}

// Bloques <script>/<style> de un HTML: [desde, hasta, lenguaje] (sin los JSON ni los tipos que no son JavaScript).
function bloquesScript(text) {
  const out = [];
  const low = text.toLowerCase();
  const re = /<(script|style)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let m;
  while ((m = re.exec(text))) {
    const name = m[1].toLowerCase();
    const from = m.index + m[0].length;
    const close = low.indexOf(`</${name}`, from);
    const to = close < 0 ? text.length : close;
    const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(m[2])?.[1]?.toLowerCase() || '';
    if (name === 'style') out.push([from, to, 'css']);
    else if (!type || /javascript|ecmascript|module|jsx?$/.test(type)) out.push([from, to, 'js']);
    re.lastIndex = to;
  }
  return out;
}

// ---------- Etiquetas (HTML y XML) ----------
const VACIAS = new Set('area base br col embed hr img input link meta param source track wbr keygen command'.split(' '));
const OPCIONALES = new Set('html head body p li dt dd option optgroup rp rt rb rtc thead tbody tfoot tr td th colgroup'.split(' '));
const TEXTO_CRUDO = new Set(['script', 'style', 'textarea', 'title']);

function porEtiquetas(text, starts, xml, out, errs) {
  const re = new RegExp(RE_HTML.source, 'g');
  const low = xml ? text : text.toLowerCase();
  const pila = [];
  let raices = 0;
  let m;
  const err = (a, b, msg, ref) => errs?.push({ a, b, msg, ref });
  const cerrar = (o, fin) => {
    const ra = renglonDe(starts, o.i); const rc = renglonDe(starts, fin);
    if (rc - ra >= 2) out?.push([ra, rc - 1]);
  };
  let ultimo = 0;  // fin del último elemento procesado (para buscar «<» y «&» sueltos en XML)
  const textoSuelto = (desde, hasta) => {
    if (!xml || !errs) return;
    const seg = text.slice(desde, hasta);
    if (!pila.length && seg.trim()) {
      const k = seg.search(/\S/);
      err(desde + k, desde + k + 1, 'Texto fuera del elemento principal (en XML todo va dentro de un solo elemento)');
    }
    const r = /&(?!#\d+;|#x[\da-fA-F]+;|[A-Za-z_][\w.-]*;)|<(?![A-Za-z/!?])/g;
    let x;
    while ((x = r.exec(seg))) err(desde + x.index, desde + x.index + 1, x[0] === '&' ? '«&» suelto: en XML se escribe &amp;' : '«<» suelto: en XML se escribe &lt;');
  };
  while ((m = re.exec(text))) {
    const s = m[0]; const i = m.index;
    textoSuelto(ultimo, i);
    ultimo = i + s.length;
    if (s.startsWith('<!--')) { if (!s.endsWith('-->')) err(i, i + 4, 'Comentario sin cerrar (falta «-->»)'); continue; }
    if (s.startsWith('<![CDATA[')) { if (!s.endsWith(']]>')) err(i, i + 9, 'Bloque CDATA sin cerrar (falta «]]>»)'); continue; }
    if (s.startsWith('<?')) { if (!s.endsWith('?>')) err(i, i + 2, 'Instrucción «<?» sin cerrar (falta «?>»)'); continue; }
    if (s.startsWith('<!')) continue;
    if (s[0] === '&') continue;
    // Una etiqueta sin «>» se «come» lo que sigue hasta el próximo «>»: si adentro aparece otro «<», se corta ahí.
    let q = ''; let corte = -1;
    for (let k = 1; k < s.length; k++) {
      const ch = s[k];
      if (q) { if (ch === q) q = ''; continue; }
      if (ch === '"' || ch === "'") { if (/=\s*$/.test(s.slice(0, k))) q = ch; continue; }
      if (ch === '<') { corte = k; break; }
    }
    const nm = /^<(\/?)([A-Za-z][\w:.-]*)/.exec(s);
    const name = xml ? nm[2] : nm[2].toLowerCase();
    if (corte > 0 || !s.endsWith('>')) {
      err(i, i + nm[0].length, `Etiqueta «${nm[0]}» sin cerrar (falta «>»)`);
      if (corte > 0) { re.lastIndex = i + corte; ultimo = i + corte; }
      continue;
    }
    if (nm[1]) {  // </nombre>
      let k = pila.length - 1;
      while (k >= 0 && pila[k].name !== name) k--;
      if (k < 0) { err(i, i + s.length, `«</${nm[2]}>» de más: no hay un «<${nm[2]}>» abierto`); continue; }
      for (let j = pila.length - 1; j > k; j--) {
        if (!xml && OPCIONALES.has(pila[j].name)) continue;
        err(pila[j].i, pila[j].i + pila[j].len, `«<${pila[j].raw}>» sin cerrar (falta «</${pila[j].raw}>» antes de «</${nm[2]}>»)`);
      }
      cerrar(pila[k], i);
      pila.length = k;
      continue;
    }
    // <nombre …>
    atributos(s, i, nm[0].length, xml, err);
    if (xml && !pila.length) { if (raices++ > 0) err(i, i + nm[0].length, 'Más de un elemento principal (en XML todo va dentro de un solo elemento)'); }
    if (s.endsWith('/>') || (!xml && VACIAS.has(name))) continue;
    if (!xml && OPCIONALES.has(name) && pila.length && pila[pila.length - 1].name === name && name !== 'html') {
      // <li>…<li>: el segundo cierra al primero
      cerrar(pila.pop(), i);
    }
    pila.push({ name, raw: nm[2], i, len: nm[0].length });
    if (!xml && TEXTO_CRUDO.has(name)) {
      const close = low.indexOf(`</${name}`, i + s.length);
      re.lastIndex = close < 0 ? text.length : close;
      ultimo = re.lastIndex;
    }
  }
  textoSuelto(ultimo, text.length);
  for (const o of pila) {
    if (!xml && OPCIONALES.has(o.name)) continue;
    err(o.i, o.i + o.len, `«<${o.raw}>» sin cerrar (falta «</${o.raw}>»)`);
  }
  if (xml && errs && !raices && text.trim() && !errs.length) err(0, Math.min(text.length, 1), 'Falta el elemento principal');
}

function atributos(s, base, desde, xml, err) {
  const re = /([^\s"'>/=]+)(\s*=\s*("[^"]*"|'[^']*'|[^\s>"']+))?/g;
  re.lastIndex = desde;
  const vistos = new Set();
  let m;
  while ((m = re.exec(s))) {
    const at = base + m.index;
    const key = xml ? m[1] : m[1].toLowerCase();
    if (vistos.has(key)) err(at, at + m[1].length, `Atributo «${m[1]}» repetido`);
    vistos.add(key);
    if (!xml) continue;
    if (!m[2]) err(at, at + m[1].length, `Atributo «${m[1]}» sin valor (en XML: ${m[1]}="…")`);
    else if (!/^["']/.test(m[3])) { const v = at + m[0].length - m[3].length; err(v, v + m[3].replace(/\/$/, '').length, 'Valor sin comillas (en XML va entre comillas)'); }
  }
}

// ---------- Comillas y comentarios sin cerrar ----------
const ESCAPE_BARRA = new Set(['js', 'ts', 'java', 'kotlin', 'python', 'json', 'css', 'bash', 'yaml']);
function sinCerrar(text, toks, lang, errs) {
  for (const [a, b, c] of toks) {
    const s = text.slice(a, b);
    if (c === 'c') {
      const f = s.startsWith('/*') ? '*/' : s.startsWith('<!--') ? '-->' : s.startsWith('<#') ? '#>' : '';
      if (f && (s.length < 2 * f.length || !s.endsWith(f))) errs.push({ a, b: a + (f === '-->' ? 4 : 2), msg: `Comentario sin cerrar (falta «${f}»)` });
      continue;
    }
    if (c !== 's' || lang === 'md' || lang === 'html' || lang === 'xml') continue;
    const m = /^(?:[rRbBuUfF]{1,2}(?=["']))?("""|'''|"|'|`)/.exec(s);
    if (!m) continue;
    const q = m[1]; const ini = m[0].length;
    if (lang === 'yaml' && !/(?:^|[\n:\-[{,])[ \t]*$/.test(text.slice(Math.max(0, a - 40), a))) continue;  // un apóstrofo dentro de un texto común
    let ok = s.length >= ini + q.length && s.endsWith(q);
    if (ok && q.length === 1 && ESCAPE_BARRA.has(lang) && !(lang === 'bash' && q === "'")) {
      let k = s.length - 2; let barras = 0;
      while (k >= ini && s[k] === '\\') { barras++; k--; }
      if (barras % 2) ok = false;
    }
    if (ok) continue;
    const multi = q.length === 3 || q === '`' || (lang === 'bash') || lang === 'sql' || lang === 'ps';
    const fin = multi ? a + ini : b;
    errs.push({ a, b: Math.max(fin, a + 1), msg: q === '`' ? 'Texto con «`» sin cerrar' : `Texto entre comillas sin cerrar (falta ${q.length === 3 ? `«${q}»` : `la comilla ${q}`})` });
  }
}

// ---------- JSON (validador propio: mensajes en castellano y posición exacta) ----------
function validarJSON(s) {
  let i = 0;
  const n = s.length;
  class E { constructor(at, msg, fin) { this.at = at; this.msg = msg; this.fin = fin; } }
  const ws = () => { while (i < n && (s[i] === ' ' || s[i] === '\t' || s[i] === '\n' || s[i] === '\r')) i++; };
  const fin = (msg) => { throw new E(Math.max(0, n - 1), msg); };
  const str = () => {
    const ini = i++;
    while (i < n) {
      const ch = s[i];
      if (ch === '"') { i++; return; }
      if (ch === '\\') {
        const e = s[i + 1];
        if (e === 'u') { if (!/^[\da-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) throw new E(i, 'Escape «\\u» inválido (van 4 dígitos hexadecimales)', i + 2); i += 6; continue; }
        if (!e || !'"\\/bfnrt'.includes(e)) throw new E(i, `Escape inválido «\\${e || ''}»`, i + 2);
        i += 2; continue;
      }
      if (ch === '\n') throw new E(ini, 'Texto entre comillas sin cerrar', i);
      if (ch < ' ') throw new E(i, 'Carácter de control dentro del texto (usá \\t o \\n)');
      i++;
    }
    throw new E(ini, 'Texto entre comillas sin cerrar', n);
  };
  const val = (prof) => {
    ws();
    if (i >= n) fin('El JSON termina antes de tiempo (falta un valor)');
    if (prof > 500) throw new E(i, 'Demasiados niveles anidados');
    const ch = s[i];
    if (ch === '{' || ch === '[') {
      const cierre = ch === '{' ? '}' : ']';
      const abre = i++;
      ws();
      if (s[i] === cierre) { i++; return; }
      for (;;) {
        ws();
        if (i >= n) throw new E(abre, `«${ch}» sin cerrar (falta «${cierre}»)`);
        if (ch === '{') {
          if (s[i] !== '"') throw new E(i, s[i] === "'" ? 'En JSON las claves van entre comillas dobles (")' : s[i] === '}' ? 'Coma de más antes de «}»' : 'Se esperaba una clave entre comillas dobles');
          str(); ws();
          if (s[i] !== ':') throw new E(i < n ? i : n - 1, 'Falta «:» después de la clave');
          i++;
        }
        val(prof + 1); ws();
        if (s[i] === ',') {
          const coma = i++; ws();
          if (s[i] === cierre) throw new E(coma, `Coma de más antes de «${cierre}»`);
          continue;
        }
        if (s[i] === cierre) { i++; return; }
        if (i >= n) throw new E(abre, `«${ch}» sin cerrar (falta «${cierre}»)`);
        throw new E(i, `Falta «,» o «${cierre}»`);
      }
    }
    if (ch === '"') return str();
    if (ch === "'") throw new E(i, 'En JSON el texto va entre comillas dobles (")');
    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      const r = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
      r.lastIndex = i;
      const m = r.exec(s);
      if (!m || /[\w.]/.test(s[i + m[0].length] || '')) { const w = /^[-\w.+]+/.exec(s.slice(i))[0]; throw new E(i, `Número mal escrito «${w}»`, i + w.length); }
      i += m[0].length; return;
    }
    for (const w of ['true', 'false', 'null']) if (s.startsWith(w, i)) { i += w.length; return; }
    const w = /^[A-Za-z_]\w*/.exec(s.slice(i, i + 40))?.[0];
    if (w) throw new E(i, `«${w}» no es un valor de JSON (true, false, null, un número o un texto entre comillas)`, i + w.length);
    throw new E(i, `Signo inesperado «${ch}»`);
  };
  try {
    ws();
    if (i >= n) return null;
    val(0); ws();
    if (i < n) throw new E(i, 'Sobra contenido después del valor principal');
    return null;
  } catch (e) {
    if (e instanceof E) return { a: e.at, b: e.fin && e.fin > e.at ? e.fin : e.at + 1, msg: e.msg };
    throw e;
  }
}

// ---------- JavaScript (el motor del navegador como juez) ----------
// new Function solo compila (no ejecuta nada) y no deja «escaparse» del cuerpo de la función. Se usa la variante async
// para que valga «await» suelto; «import»/«export» se tapan con espacios (mismo largo: los renglones no cambian).
let FN = null;
function compilar(code) {
  if (FN === null) { try { FN = Object.getPrototypeOf(async () => {}).constructor; FN('1'); } catch (e) { FN = false; } }
  if (!FN) return undefined;  // el navegador no deja compilar (política de seguridad): no se revisa con el motor
  try { FN(code); return null; } catch (e) { return e instanceof SyntaxError ? e : null; }
}
const blancos = (s) => s.replace(/[^\n]/g, ' ');
function sinModulos(code) {
  return code
    .replace(/(^|\n)([ \t]*)(import\s*(?:[\w*{}\s,$]+from\s*)?(["'])[^"'\n]*\4[ \t]*;?)/g, (m, a, b, c) => a + b + blancos(c))
    .replace(/(^|\n)([ \t]*)(export\s*(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*(?:from\s*(["'])[^"'\n]*\4)?[ \t]*;?)/g, (m, a, b, c) => a + b + blancos(c))
    .replace(/(^|\n)([ \t]*)export\s+default\s+(?=[\w$({[])/g, (m, a, b) => a + b + blancos(m.slice(a.length + b.length)))
    .replace(/(^|\n)([ \t]*)export(?=\s+(?:async\s+)?(?:function|class|const|let|var)\b)/g, (m, a, b) => `${a}${b}      `)
    .replace(/\bimport\.meta\b/g, 'Object.meta');
}

const MENSAJES_JS = [
  [/^Unexpected end of input/, () => 'El código termina antes de tiempo (falta cerrar algo)'],
  [/^Unexpected token '?(.+?)'?$/, (m) => `Signo o palabra inesperada «${m[1]}»`],
  [/^Unexpected identifier(?: '(.+)')?/, (m) => `Nombre inesperado${m[1] ? ` «${m[1]}»` : ''} (¿falta un signo antes: «,», «;», un operador?)`],
  [/^Unexpected string/, () => 'Texto entre comillas inesperado (¿falta «,» o un operador antes?)'],
  [/^Unexpected number/, () => 'Número inesperado (¿falta «,» o un operador antes?)'],
  [/^Unexpected template string/, () => 'Texto con «`» inesperado'],
  [/^Invalid or unexpected token/, () => 'Carácter inválido o texto sin cerrar'],
  [/^Unterminated template literal/, () => 'Texto con «`» sin cerrar'],
  [/^Unterminated regular expression/, () => 'Expresión regular sin cerrar (falta «/»)'],
  [/^Invalid regular expression/, () => 'Expresión regular inválida'],
  [/^missing \) after argument list/, () => 'Falta «)» después de los argumentos'],
  [/^Identifier '(.+)' has already been declared/, (m) => `«${m[1]}» ya está declarado`],
  [/^Invalid left-hand side in assignment/, () => 'No se puede asignar a eso (lado izquierdo inválido)'],
  [/^Invalid destructuring assignment target/, () => 'Desestructuración inválida'],
  [/^Missing initializer in (?:const|destructuring) declaration/, () => 'Falta el valor inicial («= …»)'],
  [/^Unexpected (?:strict mode )?reserved word/, () => 'Palabra reservada inesperada'],
  [/^Illegal (break|continue) statement/, (m) => `«${m[1]}» fuera de un ciclo`],
  [/^Unexpected eval or arguments in strict mode/, () => '«eval» o «arguments» no se pueden usar así'],
  [/^Rest element must be last element/, () => '«...» tiene que ir al final'],
];
function mensajeJS(msg) {
  for (const [re, f] of MENSAJES_JS) { const m = re.exec(msg); if (m) return f(m); }
  return `Error de sintaxis: ${msg}`;
}
const esFinDeTexto = (msg) => /^Unexpected end of input|^Unterminated template|^missing \) after argument list/.test(msg);

// Busca el renglón del error: prueba el código hasta ciertos renglones «de corte» (que terminan en ; { } o , y sin
// paréntesis abiertos), cerrando lo que quede abierto con lo justo para que sea válido. El primer corte que falla
// tiene el error entre el corte anterior y él.
function erroresJS(text, toks, desde, hasta, errs) {
  const code = sinModulos(text.slice(desde, hasta));
  const e = compilar(code);
  if (!e) return e === undefined ? 'sin-motor' : 'ok';
  const propios = [];
  sinCerrar(text, toks.filter((t) => t[0] >= desde && t[1] <= hasta), 'js', propios);
  const ev = signos(text, toks, desde, hasta);
  parear(ev, propios);
  if (esFinDeTexto(e.message) && propios.length) { errs.push(...propios); return 'error'; }
  const starts = inicios(code);
  const lineas = code.split('\n');
  // Estado al final de cada renglón: pila de signos abiertos y si el renglón termina dentro de un texto o comentario.
  const rel = toks.filter((t) => t[0] >= desde && t[1] <= hasta && (t[2] === 'c' || t[2] === 's')).map(([a, b, c]) => [a - desde, b - desde, c]);
  const cands = [];
  const pila = [];
  let p = 0;
  for (let k = 0; k < lineas.length; k++) {
    const finR = finDe(code, starts, k);
    while (p < ev.length && ev[p].i - desde < finR) {
      const x = ev[p++];
      if (ABRE[x.ch]) {
        const antes = code.slice(Math.max(0, x.i - desde - 40), x.i - desde);
        const tipo = /\btry\s*$/.test(antes) ? 'try' : /\bdo\s*$/.test(antes) ? 'do' : /\b(?:const|let|var)\s*$/.test(antes) ? 'decl' : '';
        pila.push({ ch: x.ch, tipo });
      } else if (pila.length && pila[pila.length - 1].ch === CIERRA[x.ch]) pila.pop();
    }
    const t0 = tokEn(rel, finR);
    if ((t0 && t0[0] < finR) || pila.some((o) => o.ch === '(')) continue;
    // último signo del renglón (sin espacios ni comentario final)
    let j = finR - 1;
    while (j >= starts[k]) {
      if (/\s/.test(code[j])) { j--; continue; }
      const t = tokEn(rel, j);
      if (t && t[2] === 'c') { j = t[0] - 1; continue; }
      break;
    }
    if (j < starts[k]) continue;
    const ult = code[j];
    if (!';{},'.includes(ult) || (ult === ',' && !pila.length)) continue;
    const cierre = pila.slice().reverse().map((o) => (o.ch === '{'
      ? (o.tipo === 'try' ? '}finally{}' : o.tipo === 'do' ? '}while(0)' : o.tipo === 'decl' ? '}=0' : '}')
      : (o.tipo === 'decl' ? ']=0' : ']'))).join('\n');
    cands.push({ k, cierre });
  }
  const falla = (c) => !!compilar(lineas.slice(0, c.k + 1).join('\n') + '\n' + c.cierre);
  let lo = 0; let hi = cands.length;  // primer candidato que falla
  while (lo < hi) { const m = (lo + hi) >> 1; if (falla(cands[m])) hi = m; else lo = m + 1; }
  const r0 = lo > 0 ? cands[lo - 1].k + 1 : 0;
  let r1 = lo < cands.length ? cands[lo].k : lineas.length - 1;
  // El motor envuelve el código en una función: lo que queda abierto al final aparece como «)» o «}» inesperado.
  // Si todos los cortes compilan, el problema está al final: se usa el diagnóstico propio de signos sin cerrar.
  if (lo === cands.length && propios.length) { errs.push(...propios); return 'error'; }
  if (lo === cands.length && esFinDeTexto(e.message)) {
    const n = code.trimEnd().length;
    errs.push({ a: desde + Math.max(0, n - 1), b: desde + Math.max(1, n), msg: mensajeJS(e.message) });
    return 'error';
  }
  let a0 = r0;
  while (a0 < r1 && !lineas[a0].trim()) a0++;
  while (r1 > a0 && !lineas[r1].trim()) r1--;
  // Un signo de más o sin cerrar dentro del tramo: el diagnóstico propio es más claro que el del motor.
  const dentroTramo = propios.filter((x) => x.a - desde >= starts[a0] && x.a - desde <= finDe(code, starts, r1));
  if (dentroTramo.length) { errs.push(...dentroTramo); return 'error'; }
  // Si el mensaje nombra un signo o una palabra y aparece una sola vez en el tramo, se marca eso.
  const w = /^Unexpected (?:token|identifier|strict mode reserved word) '(.+)'/.exec(e.message)?.[1];
  if (w) {
    const seg = code.slice(starts[a0], finDe(code, starts, r1));
    const re = new RegExp((/^\w/.test(w) ? '\\b' : '') + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (/\w$/.test(w) ? '\\b' : ''), 'g');
    const hits = [];
    let x;
    while ((x = re.exec(seg))) { const off = starts[a0] + x.index; if (!tokEn(rel, off)) hits.push(off); if (!x[0]) re.lastIndex++; }
    if (hits.length === 1) { errs.push({ a: desde + hits[0], b: desde + hits[0] + w.length, msg: mensajeJS(e.message) }); return 'error'; }
  }
  if (r1 - a0 > 2) a0 = r1;  // tramo largo: el último renglón (el que hizo fallar el corte)
  const ini = starts[a0] + (lineas[a0].length - lineas[a0].trimStart().length);
  errs.push({ a: desde + ini, b: desde + Math.max(ini + 1, finDe(code, starts, r1)), msg: mensajeJS(e.message) });
  return 'error';
}

// ---------- Sangría de Python ----------
function sangriaPython(text, starts, toks, errs) {
  const ev = signos(text, toks, 0, text.length);
  const dentro = renglonesDentroDe(toks, starts, 's');
  const prof = new Array(starts.length).fill(0);  // signos abiertos al empezar cada renglón
  let p = 0; let d = 0;
  for (let k = 0; k < starts.length; k++) {
    prof[k] = d;
    const fin = finDe(text, starts, k);
    while (p < ev.length && ev[p].i < fin) { d += ABRE[ev[p].ch] ? 1 : -1; if (d < 0) d = 0; p++; }
  }
  const comentario = new Map();  // renglón → dónde empieza su comentario
  for (const [a, , c] of toks) if (c === 'c') comentario.set(renglonDe(starts, a), a);
  const niveles = [0];
  let abre = -1;      // renglón anterior que terminó en «:»
  let barra = false;  // el renglón anterior terminó en «\»
  for (let k = 0; k < starts.length; k++) {
    const fin = finDe(text, starts, k);
    const l = text.slice(starts[k], fin);
    const t = l.trim();
    const cont = barra || prof[k] > 0 || dentro.has(k);
    const sinCom = text.slice(starts[k], comentario.has(k) ? comentario.get(k) : fin).trimEnd();
    barra = sinCom.endsWith('\\');
    if (!t || t[0] === '#') continue;
    const profSig = k + 1 < starts.length ? prof[k + 1] : 0;
    const terminaBloque = !dentro.has(k) && /:$/.test(sinCom) && profSig === 0 && !barra;
    if (cont) { if (terminaBloque) abre = k; else if (profSig === 0 && !barra) abre = -1; continue; }
    const pre = /^[ \t]*/.exec(l)[0];
    const at = starts[k] + pre.length;
    const marca = (msg, ref) => errs.push({ a: at, b: at + Math.max(1, /^\S+/.exec(t)[0].length), msg, ref });
    if (pre.includes(' ') && pre.includes('\t')) marca('Sangría mezclada: tabulaciones y espacios en el mismo renglón');
    const w = sangriaDe(l, 8);
    const top = niveles[niveles.length - 1];
    if (abre >= 0) {
      if (w > top) niveles.push(w);
      else marca('Se esperaba sangría (el renglón {r} termina en «:»)', starts[abre]);
    } else if (w > top) {
      marca('Sangría inesperada');
      niveles.push(w);
    } else if (w < top) {
      while (niveles.length > 1 && niveles[niveles.length - 1] > w) niveles.pop();
      if (niveles[niveles.length - 1] !== w) { marca('La sangría no coincide con ningún nivel anterior'); niveles.push(w); }
    }
    abre = terminaBloque ? k : -1;
  }
  if (abre >= 0) {
    const l = text.slice(starts[abre], finDe(text, starts, abre));
    errs.push({ a: starts[abre] + l.length - l.trimStart().length, b: finDe(text, starts, abre), msg: 'Falta el bloque después de «:»' });
  }
}

// ---------- Sangría de YAML ----------
const CLAVE_YAML = /^[ \t]*((?:-[ \t]+)*)(?:"[^"\n]*"|'[^'\n]*'|[^\s#'"\-:[\]{},&*!|>%@`][^:\n#]*?|-[^\s:][^:\n#]*?)[ \t]*:(?=[ \t]|$)/;
function sangriaYaml(text, starts, toks, errs) {
  const dentro = renglonesDentroDe(toks, starts, 'sd');
  const pila = [];   // { ind, col }
  let prev = null;   // { ind, col, escalar }
  let bloque = -1;   // sangría del renglón con «|» o «>»: los más corridos son su texto
  let flujo = 0;     // «[» o «{» abiertos de renglones anteriores
  for (let k = 0; k < starts.length; k++) {
    const l = text.slice(starts[k], finDe(text, starts, k));
    const t = l.trim();
    const pre = /^[ \t]*/.exec(l)[0];
    const ind = pre.replace(/\t/g, '    ').length;
    if (bloque >= 0) { if (!t || ind > bloque) continue; bloque = -1; }
    if (!t || t[0] === '#') continue;
    if (dentro.has(k)) continue;
    if (flujo > 0) { flujo += cuentaFlujo(l); if (flujo < 0) flujo = 0; continue; }
    if (/^(?:---|\.\.\.)(?:\s|$)/.test(l)) { pila.length = 0; prev = null; continue; }
    const at = starts[k] + pre.length;
    const marca = (msg) => errs.push({ a: at, b: at + Math.max(1, /^\S+/.exec(t)[0].length), msg });
    if (pre.includes('\t')) marca('YAML no admite tabulaciones en la sangría (usá espacios)');
    const guiones = /^[ \t]*((?:-(?:[ \t]+|$))*)/.exec(l)[1];
    const col = ind + guiones.replace(/\t/g, '    ').length;
    const clave = CLAVE_YAML.exec(l);
    // Continuación de un texto común de varios renglones (no es clave ni elemento de lista): es parte del valor.
    if (prev?.escalar && !clave && !guiones && ind > prev.ind) continue;
    if (prev?.escalar && clave && ind > prev.col) {
      marca(prev.guion ? 'Esta clave tiene más sangría que el elemento de arriba, que ya tiene un valor' : 'Esta clave tiene más sangría que la de arriba, que ya tiene un valor');
    }
    const dedent = prev && ind < prev.ind;
    while (pila.length && pila[pila.length - 1].ind > ind) pila.pop();
    if (pila.length && pila[pila.length - 1].ind === ind) pila.pop();
    else if (dedent && !(pila.length ? pila[pila.length - 1].col === ind : ind === 0)) marca('La sangría no coincide con ningún nivel anterior');
    pila.push({ ind, col });
    // ¿Qué deja este renglón?
    const resto = clave ? l.slice(clave[0].length) : l.slice(pre.length + guiones.length);
    const valor = resto.replace(/(^|\s)#.*$/, '').trim();
    if (/^[|>][-+0-9]*$/.test(valor) || /^(?:[&!][^\s]+\s+)*[|>][-+0-9]*$/.test(valor)) { bloque = ind; prev = { ind, col, escalar: false, guion: !!guiones }; continue; }
    const f = cuentaFlujo(resto);
    if (f > 0) { flujo = f; prev = { ind, col, escalar: false, guion: !!guiones }; continue; }
    const escalar = clave ? !!valor && !/^[&!][^\s]*$/.test(valor) : !!valor && !!guiones;
    prev = { ind, col, escalar, guion: !!guiones && !clave };
  }
}
function cuentaFlujo(s) {
  let d = 0; let q = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === q) q = ''; continue; }
    if ((ch === '"' || ch === "'") && /(?:^|[\s:[{,])$/.test(s.slice(0, i))) { q = ch; continue; }
    if (ch === '#' && (i === 0 || /\s/.test(s[i - 1]))) break;
    if (ch === '[' || ch === '{') d++;
    else if (ch === ']' || ch === '}') d--;
  }
  return d;
}

// ---------- Errores ----------
export function buscarErrores(text, lang, toks) {
  if (!text || !lang || lang === 'whatsapp' || !text.trim()) return [];  // v0.7.4: ni errores
  const errs = [];
  const starts = inicios(text);
  if (lang === 'json') {
    // Los comentarios se permiten (como en los ajustes de VS Code): se tapan con espacios antes de validar.
    let limpio = text;
    for (const [a, b, c] of toks) if (c === 'c') limpio = limpio.slice(0, a) + blancos(text.slice(a, b)) + limpio.slice(b);
    const e = validarJSON(limpio);
    if (e) errs.push(e);
    sinCerrar(text, toks.filter((t) => t[2] === 'c'), lang, errs);
  } else if (lang === 'js') {
    const r = erroresJS(text, toks, 0, text.length, errs);
    if (r === 'sin-motor') { sinCerrar(text, toks, lang, errs); parear(signos(text, toks, 0, text.length), errs); }
  } else if (lang === 'html' || lang === 'xml') {
    porEtiquetas(text, starts, lang === 'xml', null, errs);
    if (lang === 'html') {
      for (const [d, h, l] of bloquesScript(text)) {
        const tk = toks.filter((t) => t[0] >= d && t[1] <= h);
        if (l === 'js') {
          const r = erroresJS(text, tk, d, h, errs);
          if (r === 'sin-motor') { sinCerrar(text, tk, 'js', errs); parear(signos(text, tk, d, h), errs); }
        } else { sinCerrar(text, tk, 'css', errs); parear(signos(text, tk, d, h), errs); }
      }
    }
  } else if (lang === 'md') {
    for (const [a, b, c] of toks) {
      if (c !== 's') continue;
      const s = text.slice(a, b);
      const m = /^[ \t]*(`{3,}|~{3,})/.exec(s);
      if (m && !new RegExp(`\\n[ \\t]*${m[1][0] === '`' ? '`' : '~'}{${m[1].length},}[ \\t]*$`).test(s)) {
        errs.push({ a: a + m[0].length - m[1].length, b: a + m[0].length, msg: `Bloque de código sin cerrar (falta «${m[1]}»)` });
      }
    }
  } else if (lang === 'yaml') {
    sinCerrar(text, toks, lang, errs);
    sangriaYaml(text, starts, toks, errs);
  } else if (OPC_SIGNOS[lang]) {
    sinCerrar(text, toks, lang, errs);
    parear(signos(text, toks, 0, text.length, OPC_SIGNOS[lang]), errs);
    if (lang === 'python') sangriaPython(text, starts, toks, errs);
  }
  // Ordenados, sin repetidos y dentro del texto.
  const vistos = new Set();
  return errs
    .map((e) => ({ ...e, a: Math.max(0, Math.min(e.a, text.length - 1)), b: Math.max(Math.min(e.b, text.length), Math.min(e.a, text.length - 1) + 1) }))
    .sort((x, y) => x.a - y.a || x.b - y.b)
    .filter((e) => { const k = `${e.a}:${e.msg}`; if (vistos.has(k)) return false; vistos.add(k); return true; })
    .slice(0, MAX_ERRORES);
}
