// Modo código (v0.7.0): resaltado de 6 lenguajes hecho a mano, sin bibliotecas.
// Funciones puras (texto → lista de tramos [inicio, fin, clase]); el editor las convierte en decoraciones.
// Solo expresiones regulares que andan en Chromium 62+ (lookbehind), así va igual en la web y en las WebView de las tablets.
// Clases: c comentario · s texto entre comillas · k palabra clave · l valor fijo (true, null…) · n número/color
//         f función · t etiqueta/selector · a atributo/propiedad/clave · d decorador/variable

import { resaltarWhatsApp } from './whatsapp.js';

// En orden alfabético (así aparecen en el menú). v0.7.0: js, html, css, json, python, sql; v0.7.1: el resto; v0.7.4: whatsapp.
export const LENGUAJES = [
  ['bash', 'Bash (shell)'], ['css', 'CSS'], ['html', 'HTML'], ['java', 'Java'], ['js', 'JavaScript'], ['json', 'JSON'],
  ['kotlin', 'Kotlin'], ['md', 'Markdown'], ['ps', 'PowerShell'], ['python', 'Python'], ['sql', 'SQL'],
  ['ts', 'TypeScript'], ['whatsapp', 'WhatsApp (texto con formato)'], ['xml', 'XML'], ['yaml', 'YAML'],
];
// v0.7.4: «WhatsApp» no es código: es el modo «Texto de WhatsApp» (botón propio en la barra). Usa lo mismo que el modo
// código (las marcas quedan en el texto, se ven como formato con decoraciones, sin reglas de escritura, pegar y copiar
// como texto), pero con la letra común, con corrector y sin plegado ni errores.
export const esWhatsApp = (k) => k === 'whatsapp';
export const nombreLenguaje = (k) => LENGUAJES.find(([x]) => x === k)?.[1] || '';
export const esLenguaje = (k) => LENGUAJES.some(([x]) => x === k);

const pal = (s) => s.trim().split(/\s+/).join('|');

const C_BLOQUE = String.raw`\/\*[\s\S]*?(?:\*\/|$)`;
const S_DOBLE = String.raw`"(?:[^"\\\n]|\\.)*"?`;
const S_SIMPLE = String.raw`'(?:[^'\\\n]|\\.)*'?`;

// Cada regla: [clase, expresión sin grupos de captura]. Se juntan en una sola expresión con un grupo por regla;
// en un mismo lugar gana la primera regla de la lista.
// Comentario con # solo al principio del renglón o después de un espacio (en Bash, $# o ${#x} no son comentarios).
const C_NUMERAL = String.raw`(?<![^\s;(|&])#[^\n]*`;
const AL_INICIO = String.raw`(?<=(?:^|\n)[ \t]*)`;  // al principio del renglón (después de la sangría)
const TRIPLE = '"""' + String.raw`[\s\S]*?(?:` + '"""' + '|$)';
const NUM_C = String.raw`\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[fFdDlLuU]{0,2})\b|\.\d+[fFdD]?\b`;

const JS_KW = `break case catch class const continue debugger default delete do else export extends finally
      for function if import in instanceof let new of return static super switch this throw try typeof var void while with
      yield async await from as get set`;

const REGLAS = {
  js: [
    ['c', String.raw`\/\/[^\n]*|` + C_BLOQUE],
    ['s', S_DOBLE + '|' + S_SIMPLE + '|' + String.raw`\x60(?:[^\x60\\]|\\[\s\S])*\x60?`],
    ['k', String.raw`\b(?:${pal(JS_KW)})\b`],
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
    ['t', String.raw`(?:[.#]?-?[A-Za-z_][\w-]*|\*)(?=[^{};\n]*\{)`],
    ['f', String.raw`-?[A-Za-z_][\w-]*(?=\()`],
    ['a', String.raw`-{0,2}[A-Za-z][\w-]*(?=\s*:)`],
    ['n', String.raw`#[\da-fA-F]{3,8}\b|-?(?:\d+\.?\d*|\.\d+)(?:%|[a-zA-Z]+)?`],
  ],
  ts: [
    ['c', String.raw`\/\/[^\n]*|` + C_BLOQUE],
    ['s', S_DOBLE + '|' + S_SIMPLE + '|' + String.raw`\x60(?:[^\x60\\]|\\[\s\S])*\x60?`],
    ['d', String.raw`@[A-Za-z_$][\w$.]*`],
    ['k', String.raw`\b(?:${pal(JS_KW + ` interface type enum implements private public protected readonly declare namespace
      module abstract keyof infer is asserts satisfies override`)})\b`],
    ['t', String.raw`\b(?:string|number|boolean|any|unknown|never|void|object|symbol|bigint)\b`],
    ['l', String.raw`\b(?:true|false|null|undefined|NaN|Infinity)\b`],
    ['n', String.raw`\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?n?)\b|\.\d+(?:[eE][+-]?\d+)?\b`],
    ['f', String.raw`[A-Za-z_$][\w$]*(?=\s*(?:<[\w\s,.<>[\]|]{0,80}>\s*)?\()`],
  ],
  java: [
    ['c', String.raw`\/\/[^\n]*|` + C_BLOQUE],
    ['s', TRIPLE + '|' + S_DOBLE + '|' + S_SIMPLE],
    ['d', String.raw`@[A-Za-z_][\w.]*`],
    ['k', String.raw`\b(?:${pal(`abstract assert break case catch class continue default do else enum extends final finally for
      if implements import instanceof interface native new package private protected public return static strictfp
      super switch synchronized this throw throws transient try volatile while var record yield sealed permits`)})\b`],
    ['t', String.raw`\b(?:boolean|byte|char|short|int|long|float|double|void)\b|\b[A-Z][A-Za-z\d_]*\b`],
    ['l', String.raw`\b(?:true|false|null)\b`],
    ['n', NUM_C],
    ['f', String.raw`[A-Za-z_]\w*(?=\s*\()`],
  ],
  kotlin: [
    ['c', String.raw`\/\/[^\n]*|` + C_BLOQUE],
    ['s', TRIPLE + '|' + S_DOBLE + '|' + S_SIMPLE],
    ['d', String.raw`@[A-Za-z_][\w.:]*`],
    ['k', String.raw`\b(?:${pal(`as break class continue do else for fun if in interface is object package return super this
      throw try typealias typeof val var when while by catch constructor delegate dynamic field file finally get import
      init param property receiver set setparam where abstract annotation companion const crossinline data enum expect
      external final infix inline inner internal lateinit noinline open operator out override private protected public
      reified sealed suspend tailrec vararg value`)})\b`],
    ['t', String.raw`\b[A-Z][A-Za-z\d_]*\b`],
    ['l', String.raw`\b(?:true|false|null)\b`],
    ['n', NUM_C],
    ['f', String.raw`[A-Za-z_]\w*(?=\s*\()`],
  ],
  bash: [
    ['c', C_NUMERAL],
    ['s', String.raw`"(?:[^"\\]|\\[\s\S])*"?|'[^']*'?`],
    ['d', String.raw`\$\{[^}\n]*\}?|\$\(\(?|\$[\w@#?$!*-]+`],
    ['k', String.raw`\b(?:${pal(`if then else elif fi for while until do done case esac in function return local export
      readonly declare select break continue exit source alias unset shift set trap eval exec`)})\b`],
    ['l', String.raw`\b(?:true|false)\b`],
    ['f', String.raw`[A-Za-z_][\w-]*(?=\s*\(\))|\b(?:${pal(`echo printf cd ls cp mv rm mkdir cat grep sed awk find chmod chown
      curl wget git sudo apt npm node python3 pip tar unzip read test xargs sort head tail`)})\b`],
    ['n', String.raw`\b\d+\b`],
    ['a', String.raw`(?<=\s)--?[A-Za-z][\w-]*`],
  ],
  ps: [
    ['c', String.raw`<#[\s\S]*?(?:#>|$)|#[^\n]*`],
    ['s', String.raw`"(?:[^"\x60]|\x60[\s\S]|"")*"?|'(?:[^']|'')*'?`],
    ['l', String.raw`\$(?:true|false|null)\b`],
    ['d', String.raw`\$\{[^}\n]*\}?|\$[\w:]+|\$_`],
    ['t', String.raw`\[[A-Za-z_][\w.]*(?:\[\])?\]`],
    ['k', String.raw`\b(?:${pal(`if else elseif switch foreach for while do until function filter param begin process end
      return try catch finally throw break continue in trap exit class enum using`)})\b|-(?:${pal(`eq ne gt ge lt le like notlike
      match notmatch contains notcontains in notin replace split join and or not xor is isnot as f`)})\b`],
    ['f', String.raw`\b[A-Za-z]+-[A-Za-z]+\b`],
    ['a', String.raw`(?<=\s)-[A-Za-z]\w*`],
    ['n', String.raw`\b\d+(?:\.\d+)?(?:[kKmMgGtT][bB])?\b`],
  ],
  yaml: [
    ['c', String.raw`(?<![^\s])#[^\n]*`],
    ['d', String.raw`\$\{\{[\s\S]*?(?:\}\}|$)|[&*][\w-]+|!![\w]+`],
    ['s', S_DOBLE + '|' + S_SIMPLE],
    ['a', AL_INICIO + String.raw`(?:-[ \t]+)?[^\s#'"\-:][^:\n#]*?(?=:(?:[ \t]|\n|$))`],
    ['k', AL_INICIO + String.raw`(?:---|\.\.\.)(?=\s|$)|` + AL_INICIO + String.raw`-(?=[ \t]|\n|$)|[|>][-+]?(?=[ \t]*(?:#[^\n]*)?(?:\n|$))`],
    ['l', String.raw`\b(?:true|false|yes|no|on|off|null|True|False|Yes|No|On|Off|Null|TRUE|FALSE|NULL)\b|~`],
    ['n', String.raw`(?<![\w.-])-?\d+(?:\.\d+)?(?![\w.-])`],
  ],
  md: [
    ['s', String.raw`(?<=^|\n)[ \t]*(?:\x60{3,}|~{3,})[\s\S]*?(?:\n[ \t]*(?:\x60{3,}|~{3,})|$)|\x60[^\x60\n]+\x60`],
    ['c', String.raw`<!--[\s\S]*?(?:-->|$)|(?<=^|\n)[ \t]*>[^\n]*`],
    ['k', String.raw`(?<=^|\n)#{1,6}[ \t][^\n]*|(?<=^|\n)(?:[-*_][ \t]*){3,}(?=\n|$)`],
    ['n', AL_INICIO + String.raw`(?:[-*+]|\d+[.)])(?=[ \t])`],
    ['t', String.raw`!?\[[^\]\n]*\]\([^)\n]*\)|<https?:\/\/[^>\s]+>`],
    ['a', String.raw`\*\*[^*\n]+\*\*|(?<!\w)__[^_\n]+__(?!\w)`],
    ['d', String.raw`(?<![*\w])\*[^*\s][^*\n]*\*(?!\*)|(?<!\w)_[^_\s][^_\n]*_(?!\w)`],
  ],
};

const LEX = {};
for (const [k, reglas] of Object.entries(REGLAS)) {
  LEX[k] = {
    re: new RegExp(reglas.map(([, s]) => `(${s})`).join('|'), k === 'sql' || k === 'ps' ? 'gi' : 'g'),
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
export const RE_HTML = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<![^>]*>?|<\/?[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>?|&#?\w+;/g;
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
function html(text, base, out, xml = false) {
  const low = text.toLowerCase();
  const re = new RegExp(RE_HTML.source, 'g');
  let m;
  while ((m = re.exec(text))) {
    const s = m[0]; const i = m.index;
    if (s.startsWith('<!--')) out.push([base + i, base + i + s.length, 'c']);
    else if (s.startsWith('<![CDATA[')) out.push([base + i, base + i + s.length, 's']);
    else if (s.startsWith('<!') || s.startsWith('<?')) out.push([base + i, base + i + s.length, 'k']);
    else if (s[0] === '&') out.push([base + i, base + i + s.length, 'n']);
    else {
      etiqueta(s, base + i, out);
      const nm = /^<([A-Za-z][\w:.-]*)/.exec(s);
      const name = nm?.[1].toLowerCase();
      if (!xml && (name === 'script' || name === 'style') && s.endsWith('>') && !s.endsWith('/>')) {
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
  if (lang === 'whatsapp') return resaltarWhatsApp(text);  // tramos que se pueden superponer (*_x_*)
  if (lang === 'html' || lang === 'xml') html(text, 0, out, lang === 'xml');
  else if (LEX[lang]) lexico(text, lang, 0, out);
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

// Sangría para el renglón nuevo al apretar Enter: la del renglón actual, y una más si termina abriendo un bloque.
// Unidad de sangría (botones ⇤/⇥ y Tab): YAML no admite tabulaciones, ahí son 2 espacios.
export const unidadSangria = (lang) => (lang === 'yaml' ? '  ' : '\t');
export function sangriaSiguiente(linea, lang) {
  const base = /^[ \t]*/.exec(linea)[0];
  if (lang === 'md') return base;
  if (lang === 'whatsapp') {
    // Listas de WhatsApp: Enter en «- algo» sigue con «- »; en «3. algo», con «4. ».
    const li = /^([ \t]*)(?:([*-]) |(\d{1,3})\. )\S/.exec(linea);
    if (!li) return base;
    return li[2] ? `${li[1]}${li[2]} ` : `${li[1]}${Number(li[3]) + 1}. `;
  }
  const abre = /[{[(]\s*$/.test(linea) || (lang === 'python' && /:\s*(?:#.*)?$/.test(linea))
    || (lang === 'yaml' && (/:\s*(?:#.*)?$/.test(linea) || /[|>][-+]?\s*$/.test(linea)))
    || (lang === 'bash' && (/\b(?:then|do|else)\s*$/.test(linea) || /^\s*case\b.*\bin\s*$/.test(linea)))
    || ((lang === 'html' || lang === 'xml') && /<(?!\/|!|\?|(?:br|hr|img|input|meta|link|area|base|col|embed|source|track|wbr)\b)[A-Za-z](?:[^>]*[^>/?])?>\s*$/i.test(linea));
  if (!abre) return base;
  if (lang === 'yaml') return base + '  ';
  const usaEspacios = base.length > 0 && !base.includes('\t');
  return base + (usaEspacios ? '    ' : '\t');
}
