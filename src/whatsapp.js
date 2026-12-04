// Formato de texto de WhatsApp (v0.7.4). No es un lenguaje formal: es la marcación liviana que usa WhatsApp
// (parecida a Markdown): *negrita*, _cursiva_, ~tachado~, ```monoespaciado```, `código`, "> " cita y listas
// ("- ", "* ", "1. "). Funciones puras, sin bibliotecas:
// - resaltarWhatsApp(texto): tramos [inicio, fin, clase] para que el editor muestre el texto como en WhatsApp (en el
//   modo «Texto de WhatsApp» la nota guarda las marcas tal cual; se ven como formato y las marcas se esconden fuera
//   del renglón del cursor). A diferencia de los lenguajes del modo código, los tramos se pueden superponer
//   (*_negrita y cursiva_*).
// - aWhatsApp(fragmento): el contenido de una nota (o de lo elegido) pasado a texto de WhatsApp: la negrita, la
//   cursiva y el tachado de ANote pasan a marcas; los títulos, a negrita; las listas, a "- " / "1. "; las casillas, a
//   ☐ / ☑ (como «Enviar…»); las tablas, a renglones con " | ". Lo que ya está escrito con marcas queda igual.
// Solo expresiones regulares que andan en Chromium 64+ (lookbehind y \p{…}), igual en la web y en las tablets.

const ESTILOS = [['*', 'b'], ['_', 'i'], ['~', 's']];
const esc = (c) => (c === '*' ? '\\*' : c);  // con la bandera u, «\~» no vale
// WhatsApp solo toma la marca si no está pegada a una letra o número por fuera y si adentro empieza y termina con algo
// que no sea un espacio (así «snake_case» o «2*3*4» no se vuelven cursiva/negrita). No cruza renglones.
const RE_ESTILO = Object.fromEntries(ESTILOS.map(([c]) => {
  const e = esc(c);
  return [c, new RegExp(`(?<![\\p{L}\\p{N}${e}])${e}(?=[^\\s${e}])([^\\n]*?[^\\s${e}])${e}(?![\\p{L}\\p{N}${e}])`, 'gu')];
}));

export function resaltarWhatsApp(text) {
  const out = [];
  if (!text) return out;
  // Lo que va entre ``` (puede ocupar varios renglones) y entre ` no se formatea: se tapa para lo demás.
  let work = text;
  const tapar = (a, b) => { work = work.slice(0, a) + '\u0001'.repeat(b - a) + work.slice(b); };
  for (const m of text.matchAll(/```([\s\S]*?\S[\s\S]*?)```/g)) {
    const a = m.index; const b = a + m[0].length;
    out.push([a, a + 3, 'wa-m'], [a + 3, b - 3, 'wa-mono'], [b - 3, b, 'wa-m']);
    tapar(a, b);
  }
  for (const m of work.matchAll(/`([^`\n\u0001]+)`/g)) {
    const a = m.index; const b = a + m[0].length;
    out.push([a, a + 1, 'wa-m'], [a + 1, b - 1, 'wa-code'], [b - 1, b, 'wa-m']);
    tapar(a, b);
  }
  // Principio de cada renglón: cita y listas.
  for (const m of work.matchAll(/^(?:(> )(.*)|([*-] |\d{1,3}\. )(?=\S))/gm)) {
    const a = m.index;
    if (m[1]) { out.push([a, a + 2, 'wa-qm']); if (m[2]) out.push([a + 2, a + 2 + m[2].length, 'wa-q']); } else out.push([a, a + m[3].length - 1, 'wa-li']);
  }
  for (const [c, k] of ESTILOS) {
    const re = RE_ESTILO[c];
    re.lastIndex = 0;
    for (const m of work.matchAll(re)) {
      const a = m.index; const b = a + m[0].length;
      // «* algo» al principio del renglón es una viñeta, no negrita (ya lo descarta el espacio después de la marca).
      out.push([a, a + 1, 'wa-m'], [a + 1, b - 1, `wa-${k}`], [b - 1, b, 'wa-m']);
    }
  }
  out.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  return out;
}

// ---------- ANote → texto de WhatsApp ----------
const BIT = { bold: 1, italic: 2, strike: 4 };
const MARCA = [[1, '*'], [2, '_'], [4, '~']];

// Un renglón (bloque de texto) con sus marcas: cada tramo con una marca se envuelve con su signo, sin dejar espacios
// pegados a los signos por dentro (WhatsApp no los tomaría) y sin cruzar saltos de línea.
function renglon(node, todoNegrita) {
  let s = '';
  const mask = [];
  const kids = [];
  node.forEach((ch) => kids.push(ch));
  kids.forEach((ch, i) => {
    if (ch.isText) {
      let m = todoNegrita ? 1 : 0;
      let href = '';
      for (const mk of ch.marks) {
        if (BIT[mk.type.name]) m |= BIT[mk.type.name];
        if (mk.type.name === 'link') href = mk.attrs.href || '';
      }
      s += ch.text; for (let k = 0; k < ch.text.length; k++) mask.push(m);
      // Link con otro texto: se agrega la dirección al final del tramo (si el siguiente no sigue con el mismo link).
      const sig = kids[i + 1];
      const sigHref = sig?.isText ? sig.marks.find((x) => x.type.name === 'link')?.attrs.href : '';
      if (href && sigHref !== href) {
        let t = ''; for (let j = i; j >= 0 && kids[j].isText && kids[j].marks.some((x) => x.type.name === 'link' && x.attrs.href === href); j--) t = kids[j].text + t;
        if (t.trim() !== href && !href.startsWith('mailto:') && `https://${t.trim()}` !== href && `http://${t.trim()}` !== href) {
          const add = ` (${href})`; s += add; for (let k = 0; k < add.length; k++) mask.push(0);
        }
      }
    } else if (ch.type.name === 'hardBreak') { s += '\n'; mask.push(0); }
  });
  const abre = new Map(); const cierra = new Map();
  const push = (map, p, v) => { if (!map.has(p)) map.set(p, []); map.get(p).push(v); };
  for (const [bit, signo] of MARCA) {
    let i = 0;
    while (i < s.length) {
      if (!(mask[i] & bit) || s[i] === '\n') { i++; continue; }
      let j = i; while (j < s.length && (mask[j] & bit) && s[j] !== '\n') j++;
      let a = i; let b = j;
      while (a < b && /\s/.test(s[a])) a++;
      while (b > a && /\s/.test(s[b - 1])) b--;
      if (b > a) { push(abre, a, { signo, a, b }); push(cierra, b, { signo, a, b }); }
      i = j;
    }
  }
  let r = '';
  for (let p = 0; p <= s.length; p++) {
    // Primero se cierran los de adentro (los que empezaron después) y se abren primero los de afuera (los más largos).
    (cierra.get(p) || []).sort((x, y) => y.a - x.a).forEach((x) => { r += x.signo; });
    (abre.get(p) || []).sort((x, y) => y.b - x.b).forEach((x) => { r += x.signo; });
    if (p < s.length) r += s[p];
  }
  return r;
}

function bloques(frag, ctx, out) {
  frag.forEach((node) => {
    const t = node.type.name;
    if (node.isTextblock) {
      const txt = renglon(node, t === 'heading');
      const cita = ctx.cita ? '> ' : '';
      const sangria = ctx.marca != null ? '  '.repeat(Math.max(0, ctx.nivel - 1)) : '';
      const sigue = cita + (ctx.marca != null ? sangria + ' '.repeat(ctx.marca.length) : '');
      const pre = ctx.marca != null && ctx.primero ? cita + sangria + ctx.marca : sigue;
      if (ctx.marca != null) ctx.primero = false;
      // Los saltos de línea dentro del renglón siguen con la misma sangría (o la marca de cita).
      out.push(pre + txt.replace(/\n/g, `\n${sigue}`));
    } else if (t === 'bulletList' || t === 'orderedList' || t === 'taskList') {
      let n = node.attrs.start || 1;
      node.forEach((item) => {
        const marca = t === 'orderedList' ? `${n++}. ` : t === 'taskList' ? (item.attrs.checked ? '☑ ' : '☐ ') : '- ';
        bloques(item.content, { cita: ctx.cita, nivel: (ctx.nivel || 0) + 1, marca, primero: true }, out);
      });
    } else if (t === 'blockquote') {
      bloques(node.content, { ...ctx, cita: true }, out);
    } else if (t === 'table') {
      node.forEach((row) => {
        const celdas = [];
        row.forEach((cell) => { const sub = []; bloques(cell.content, {}, sub); celdas.push(sub.join(' ').trim()); });
        out.push((ctx.cita ? '> ' : '') + celdas.join(' | '));
      });
    } else if (t === 'horizontalRule') {
      out.push('———');
    } else if (node.content && node.content.size) {
      bloques(node.content, ctx, out);
    }
    // Imágenes y audios: no tienen texto (no se copian).
  });
}

// fragmento: un Fragment de ProseMirror (doc.content o doc.slice(a, b).content). titulo: se agrega en negrita arriba.
export function aWhatsApp(fragmento, titulo = '') {
  const out = [];
  // Lo elegido dentro de un solo renglón llega como texto suelto (sin el párrafo): es un renglón.
  if (fragmento.firstChild?.isInline) out.push(renglon(fragmento, false));
  else bloques(fragmento, {}, out);
  let txt = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '');
  const t = String(titulo || '').trim();
  if (t) txt = `*${t}*${txt ? `\n\n${txt}` : ''}`;
  return txt;
}

// Botones Negrita / Cursiva / Tachado en el modo «Texto de WhatsApp»: ponen o sacan las marcas alrededor de lo
// elegido (o de la palabra del cursor). Devuelve la transacción o null si no se puede. TextSelection: la de ProseMirror
// (se pasa de afuera para que este archivo no dependa del editor).
export function envolverWhatsApp(state, signo, TextSelection) {
  const sel = state.selection;
  const { $from, $to } = sel;
  if (!$from.parent.isTextblock || $from.parent !== $to.parent) return null;
  const blk = $from.parent;
  const base = $from.start();
  const texto = blk.textBetween(0, blk.content.size, '\n', '￼');
  let a = $from.parentOffset; let b = $to.parentOffset;
  if (a === b) {
    // Sin selección: la palabra del cursor; si no hay, dos marcas con el cursor en el medio.
    while (a > 0 && /[\p{L}\p{N}_'-]/u.test(texto[a - 1])) a--;
    while (b < texto.length && /[\p{L}\p{N}_'-]/u.test(texto[b])) b++;
    if (a === b) {
      const tr = state.tr.insertText(signo + signo, base + a);
      return tr.setSelection(TextSelection.create(tr.doc, base + a + 1));
    }
  }
  while (a < b && /\s/.test(texto[a])) a++;
  while (b > a && /\s/.test(texto[b - 1])) b--;
  const tr = state.tr;
  const Sel = TextSelection;
  if (texto[a - 1] === signo && texto[b] === signo) {
    // Ya está envuelto: se sacan las marcas de afuera.
    tr.delete(base + b, base + b + 1).delete(base + a - 1, base + a);
    return tr.setSelection(Sel.create(tr.doc, base + a - 1, base + b - 1));
  }
  if (b - a >= 2 && texto[a] === signo && texto[b - 1] === signo) {
    tr.delete(base + b - 1, base + b).delete(base + a, base + a + 1);
    return tr.setSelection(Sel.create(tr.doc, base + a, base + b - 2));
  }
  tr.insertText(signo, base + b).insertText(signo, base + a);
  return tr.setSelection(Sel.create(tr.doc, base + a + 1, base + b + 1));
}
