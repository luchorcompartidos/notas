// Modo código (v0.7.0): resaltado de 6 lenguajes hecho a mano, sin bibliotecas.
// Funciones puras (texto → lista de tramos [inicio, fin, clase]); el editor las convierte en decoraciones.
// Solo expresiones regulares que andan en Chromium 62+ (lookbehind), así va igual en la web y en las WebView de las tablets.
// Clases: c comentario · s texto entre comillas · k palabra clave · l valor fijo (true, null…) · n número/color
//         f función · t etiqueta/selector · a atributo/propiedad/clave · d decorador/variable

export const LENGUAJES = [
  ['js', 'JavaScript'], ['html', 'HTML'], ['css', 'CSS'], ['json', 'JSON'], ['python', 'Python'], ['sql', 'SQL'],
];
export const nombreLenguaje = (k) => LENGUAJES.find(([x]) => x === k)?.[1] || '';
export const esLenguaje = (k) => LENGUAJES.some(([x]) => x === k);

const pal = (s) => s.trim().split(/\s+/).join('|');

const C_BLOQUE = String.raw`\/\*[\s\S]*?(?:\*\/|$)`;
const S_DOBLE = String.raw`"(?:[^"\\\n]|\\.)*"?`;
const S_SIMPLE = String.raw`'(?:[^'\\\n]|\\.)*'?`;

// Cada regla: [clase, expresión sin grupos de captura]. Se juntan en una sola expresión con un grupo por regla;
// en un mismo lugar gana la primera regla de la lista.
const REGLAS = {
  js: [
    ['c', String.raw`\/\/[^\n]*|` + C_BLOQUE],
    ['s', S_DOBLE + '|' + S_SIMPLE + '|' + String.raw`\x60(?:[^\x60\\]|\\[\s\S])*\x60?`],
    ['k', String.raw`\b(?:${pal(`break case catch class const continue debugger default delete do else export extends finally
      for function if import in instanceof let new of return static super switch this throw try typeof var void while with
      yield async await from as get set`)})\b`],
    ['l', String.raw`\b(?:true|false|null|undefined|NaN|Infinity)\b`],
    ['n', String.raw`\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?n?)\b|\.\d+(?:[eE][+-]?\d+)?\b`],
    ['f', String.raw`[A-Za-z_$][\w$]*(?=\s*\()`],
  ],
  python: [
    ['c', String.raw`#[^\n]*`],
    ['s', String.raw`(?:\b[rRbBuUfF]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|` + S_DOBLE + '|' + S_SIMPLE + ')'],
    ['d', String.raw`@[A-Za-z_][\w.]*`],
    ['k', String.raw`\b(?:${pal(`and as assert async await break class continue def del elif else except finally for from global
      if import in is lambda nonlocal not or pass raise return try while with yield match case`)})\b`],
    ['l', String.raw`\b(?:True|False|None|self|cls)\b`],
    ['n', String.raw`\b(?:0[xXoObB][\da-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?j?)\b|\.\d+\b`],
    ['f', String.raw`[A-Za-z_]\w*(?=\s*\()`],
  ],
  sql: [
    ['c', String.raw`--[^\n]*|` + C_BLOQUE],
    ['s', String.raw`'(?:[^']|'')*'?`],
    ['a', String.raw`"(?:[^"]|"")*"?|\x60[^\x60]*\x60?|\[[^\]\n]*\]`],
    ['l', String.raw`\b(?:null|true|false)\b`],
    ['k', String.raw`\b(?:${pal(`select from where and or not insert into values update set delete create table alter drop index
      view join inner left right full outer cross on using as group by order having limit offset fetch next rows only distinct
      union all except intersect exists in is like ilike between case when then else end primary key foreign references
      default unique check constraint asc desc top with recursive returning begin commit rollback transaction if procedure
      function returns return declare trigger database schema grant revoke cast add column rename to replace truncate merge
      matched over partition window int integer varchar char text date time datetime timestamp boolean bool decimal numeric
      float double real bigint smallint tinyint serial auto_increment identity`)})\b`],
    ['n', String.raw`\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b`],
    ['d', String.raw`@@?\w+|(?<!:):(?!:)\w+|\$\d+|\?`],
    ['f', String.raw`[a-z_][\w$]*(?=\s*\()`],
  ],
  json: [
    ['c', String.raw`\/\/[^\n]*|` + C_BLOQUE],
    ['a', S_DOBLE.slice(0, -1) + String.raw`(?=\s*:)`],
    ['s', S_DOBLE],
    ['l', String.raw`\b(?:true|false|null)\b`],
    ['n', String.raw`-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b`],
  ],
  css: [
    ['c', C_BLOQUE],
    ['s', S_DOBLE + '|' + S_SIMPLE],
    ['k', String.raw`@[\w-]+|!important\b`],
    // Selector: lo que viene antes de una «{» (sin «;» ni «}» en el medio); incluye :hover, ::before…
    ['t', String.raw`(?:[.#]?-?[A-Za-z_][\w-]*|\*)(?=[^{};]*\{)`],
    ['f', String.raw`-?[A-Za-z_][\w-]*(?=\()`],
    ['a', String.raw`-{0,2}[A-Za-z][\w-]*(?=\s*:)`],
    ['n', String.raw`#[\da-fA-F]{3,8}\b|-?(?:\d+\.?\d*|\.\d+)(?:%|[a-zA-Z]+)?`],
  ],
};

const LEX = {};
for (const [k, reglas] of Object.entries(REGLAS)) {
  LEX[k] = {
    re: new RegExp(reglas.map(([, s]) => `(${s})`).join('|'), k === 'sql' ? 'gi' : 'g'),
    cls: reglas.map(([c]) => c),
  };
}

function lexico(text, lang, base, out) {
  const L = LEX[lang];
  const re = L.re;
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) {
    if (!m[0]) { re.lastIndex++; continue; }
    let k = 1;
    while (m[k] === undefined) k++;
    out.push([base + m.index, base + m.index + m[0].length, L.cls[k - 1]]);
  }
}

// HTML: comentarios, <!DOCTYPE>, etiquetas con sus atributos, entidades (&amp;) y, dentro de <script> y <style>,
// JavaScript y CSS.
const RE_HTML = /<!--[\s\S]*?(?:-->|$)|<![^>]*>?|<\/?[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>?|&#?\w+;/g;
function etiqueta(s, base, out) {
  const nm = /^<\/?[A-Za-z][\w:.-]*/.exec(s);
  out.push([base, base + nm[0].length, 't']);
  const re = /([^\s"'>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>"']+))?/g;
  re.lastIndex = nm[0].length;
  let m;
  while ((m = re.exec(s))) {
    const at = base + m.index;
    out.push([at, at + m[1].length, 'a']);
    if (m[2]) { const v = at + m[0].length - m[2].length; out.push([v, v + m[2].length, 's']); }
  }
  if (s.endsWith('/>')) out.push([base + s.length - 2, base + s.length, 't']);
  else if (s.endsWith('>')) out.push([base + s.length - 1, base + s.length, 't']);
}
function html(text, base, out) {
  const low = text.toLowerCase();
  const re = new RegExp(RE_HTML.source, 'g');
  let m;
  while ((m = re.exec(text))) {
    const s = m[0]; const i = m.index;
    if (s.startsWith('<!--')) out.push([base + i, base + i + s.length, 'c']);
    else if (s.startsWith('<!')) out.push([base + i, base + i + s.length, 'k']);
    else if (s[0] === '&') out.push([base + i, base + i + s.length, 'n']);
    else {
      etiqueta(s, base + i, out);
      const nm = /^<([A-Za-z][\w:.-]*)/.exec(s);
      const name = nm?.[1].toLowerCase();
      if ((name === 'script' || name === 'style') && s.endsWith('>') && !s.endsWith('/>')) {
        const from = i + s.length;
        const close = low.indexOf(`</${name}`, from);
        const to = close < 0 ? text.length : close;
        const json = name === 'script' && /type\s*=\s*["']?application\/(?:ld\+)?json/i.test(s);
        lexico(text.slice(from, to), name === 'style' ? 'css' : json ? 'json' : 'js', base + from, out);
        re.lastIndex = to;
      }
    }
  }
}

// Tramos resaltados de un texto, ordenados y sin superponerse.
export function resaltar(text, lang) {
  const out = [];
  if (!text) return out;
  if (lang === 'html') html(text, 0, out);
  else if (LEX[lang]) lexico(text, lang, 0, out);
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

// Sangría para el renglón nuevo al apretar Enter: la del renglón actual, y una más si termina abriendo un bloque.
export function sangriaSiguiente(linea, lang) {
  const base = /^[ \t]*/.exec(linea)[0];
  const abre = /[{[(]\s*$/.test(linea) || (lang === 'python' && /:\s*(?:#.*)?$/.test(linea))
    || (lang === 'html' && /<(?!\/|!|(?:br|hr|img|input|meta|link|area|base|col|embed|source|track|wbr)\b)[A-Za-z][^>]*[^/]>\s*$/i.test(linea));
  if (!abre) return base;
  const usaEspacios = base.length > 0 && !base.includes('\t');
  return base + (usaEspacios ? '    ' : '\t');
}
