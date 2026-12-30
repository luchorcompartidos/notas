import { Editor, Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import Collaboration from '@tiptap/extension-collaboration';
import Link from '@tiptap/extension-link';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import { TableMap, CellSelection, addRow, addColumn, removeRow, removeColumn } from '@tiptap/pm/tables';
import { ySyncPluginKey, yUndoPluginKey } from 'y-prosemirror';
import { Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { findWrapping } from '@tiptap/pm/transform';
import { Slice, Fragment } from '@tiptap/pm/model';
import * as Sel from './seleccion.js';
import { resaltar, sangriaSiguiente, unidadSangria, esWhatsApp } from './codigo.js';
import { aWhatsApp, envolverWhatsApp } from './whatsapp.js';
import { regionesPlegado, buscarErrores, inicios, renglonDe } from './analisis-codigo.js';

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const reminderKey = new PluginKey('casillasConRecordatorio');

// Cada casilla lleva un id fijo (para poder ponerle un recordatorio) y se marca si tiene uno.
const TaskItemConId = TaskItem.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      id: {
        default: null,
        keepOnSplit: false,
        parseHTML: (el) => el.getAttribute('data-id'),
        renderHTML: (attrs) => (attrs.id ? { 'data-id': attrs.id } : {}),
      },
    };
  },
  addProseMirrorPlugins() {
    const getIds = this.options.reminderIds;
    return [
      ...(this.parent?.() || []),
      new Plugin({
        key: new PluginKey('idsDeCasillas'),
        appendTransaction: (trs, _old, state) => {
          if (!trs.some((t) => t.docChanged)) return null;
          let tr = null; const seen = new Set();
          state.doc.descendants((node, pos) => {
            if (node.type.name !== 'taskItem') return;
            const id = node.attrs.id;
            if (!id || seen.has(id)) { tr = tr || state.tr; tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: rid() }); } else seen.add(id);
          });
          return tr;
        },
      }),
      new Plugin({
        key: reminderKey,
        props: {
          decorations: (state) => {
            const ids = getIds?.() || new Set();
            if (!ids.size) return null;
            const decos = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name === 'taskItem' && ids.has(node.attrs.id)) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'has-reminder' }));
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

// Vuelve a dibujar las marcas de recordatorio de las casillas
export function refreshReminderMarks(editor) {
  if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(reminderKey, true));
}

// Casilla en la que está el cursor (o null)
export function currentTaskItem(editor) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === 'taskItem') return { id: node.attrs.id, text: node.textContent.trim(), checked: !!node.attrs.checked };
  }
  return null;
}

// Estado de las casillas de la nota: id → { checked, text }
export function taskItems(editor) {
  const map = new Map();
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'taskItem' && node.attrs.id) map.set(node.attrs.id, { checked: !!node.attrs.checked, text: node.textContent.trim() });
  });
  return map;
}

// Tildar una casilla por su id (desde la notificación "Hecho")
export function checkTaskItem(editor, id) {
  let done = false;
  editor.state.doc.descendants((node, pos) => {
    if (!done && node.type.name === 'taskItem' && node.attrs.id === id) {
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: true }));
      done = true;
    }
  });
  return done;
}

// Imagen que puede venir guardada aparte ("img:<nota>/<imagen>"): se resuelve al mostrarla.
// Audio del dictado (v0.6.2): es un nodo «image» con src "aud:…" (y alt «Audio del dictado», title "ms|fecha"), así las
// versiones viejas de ANote... que no lo conocen lo dejan en la nota (con un tipo de nodo nuevo, y-prosemirror lo
// borraría al abrirla) y lo muestran como una imagen rota. Acá se dibuja un reproductor.
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/* v0.7.9: corrector ortográfico (el del navegador o el teclado del equipo), apagable por dispositivo en «Ajustes».
   Marca las palabras que no existen en ninguno de los idiomas activados en el equipo (p. ej. español e inglés).
   Después de cambiarlo, refrescarCorrector(editor) vuelve a calcular los atributos del editor. */
export const CORRECTOR_KEY = 'notas-corrector';
export function correctorActivo() { try { return localStorage.getItem(CORRECTOR_KEY) !== 'off'; } catch { return true; } }
export function refrescarCorrector(editor) {
  if (!editor || editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta('addToHistory', false));
  // Chrome vuelve a revisar todo el texto recién al salir y volver a entrar al editor
  const dom = editor.view.dom;
  if (document.activeElement === dom && correctorActivo()) { dom.blur(); dom.focus({ preventScroll: true }); }
}

export const AUDIO_ALT = 'Audio del dictado';
export const isAudioSrc = (src) => typeof src === 'string' && (src.startsWith('aud:') || src.startsWith('data:audio/'));
export const audioInfo = (attrs) => {
  const [ms, at] = String(attrs?.title || '').split('|').map(Number);
  return { ms: ms > 0 ? ms : 0, at: at > 0 ? at : null };
};
export const formatDuration = (ms) => { const t = Math.round((ms || 0) / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// Chrome graba WebM sin la duración: el reproductor muestra 0:00 hasta el final. Saltar al final y volver la calcula.
export function fixAudioDuration(audio) {
  audio.addEventListener('loadedmetadata', () => {
    if (audio.duration !== Infinity) return;
    const back = () => { audio.removeEventListener('timeupdate', back); audio.currentTime = 0; };
    audio.addEventListener('timeupdate', back);
    audio.currentTime = 1e101;
  });
}

function audioView(node, getPos, editor, resolve) {
  const box = document.createElement('div');
  box.className = 'nota-audio';
  box.contentEditable = 'false';
  box.innerHTML = '<span class="nota-audio-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5.3-3c0 3-2.5 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.4 2.7 6.2 6 6.7V21h2v-3.3c3.3-.5 6-3.3 6-6.7h-1.7z"/></svg></span>'
    + '<div class="nota-audio-main"><small class="nota-audio-label"></small><audio controls preload="metadata"></audio></div>'
    + '<button type="button" class="nota-audio-del" aria-label="Quitar el audio de la nota" title="Quitar el audio"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg></button>';
  const audio = box.querySelector('audio');
  fixAudioDuration(audio);
  const label = box.querySelector('.nota-audio-label');
  const del = box.querySelector('.nota-audio-del');
  let current = null;
  const show = (n) => {
    const { ms, at } = audioInfo(n.attrs);
    const when = at ? new Date(at).toLocaleString('es-AR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
    label.textContent = [AUDIO_ALT, ms ? formatDuration(ms) : '', when].filter(Boolean).join(' · ');
    const src = n.attrs.src;
    if (src === current) return;
    current = src;
    box.classList.remove('nota-audio-missing');
    if (src && src.startsWith('aud:')) {
      box.classList.add('nota-audio-loading');
      (resolve ? resolve(src) : Promise.resolve(null)).then((d) => {
        if (current !== src) return;
        box.classList.remove('nota-audio-loading');
        if (d) audio.src = d; else { box.classList.add('nota-audio-missing'); label.textContent = `${AUDIO_ALT}: no se pudo cargar`; }
      });
    } else audio.src = src || '';
  };
  del.addEventListener('click', (e) => {
    e.preventDefault();
    if (!editor?.isEditable || typeof getPos !== 'function') return;
    const pos = getPos();
    const n = editor.state.doc.nodeAt(pos);
    if (!n || n.type.name !== 'image') return;
    editor.view.dispatch(editor.state.tr.delete(pos, pos + n.nodeSize));
    box.dispatchEvent(new CustomEvent('anote-audio-removed', { bubbles: true }));
  });
  show(node);
  del.hidden = !editor?.isEditable;
  return {
    dom: box,
    update: (n) => { if (n.type.name !== 'image' || !isAudioSrc(n.attrs.src)) return false; show(n); del.hidden = !editor?.isEditable; return true; },
    stopEvent: (e) => box.contains(e.target) && e.target !== box, // los controles del reproductor no los toma el editor
    ignoreMutation: () => true,
    destroy: () => { try { audio.pause(); } catch { /* nada */ } },
  };
}

export const ImagenAparte = Image.extend({
  addNodeView() {
    const resolve = this.options.resolve;
    return ({ node, getPos, editor }) => {
      if (isAudioSrc(node.attrs.src)) return audioView(node, getPos, editor, resolve);
      const img = document.createElement('img');
      let current = null;
      const show = (src) => {
        if (src === current) return;
        current = src;
        if (src && src.startsWith('img:')) {
          img.src = PIXEL; img.classList.add('img-loading');
          (resolve ? resolve(src) : Promise.resolve(null)).then((d) => {
            if (current !== src) return;
            img.classList.remove('img-loading');
            if (d) img.src = d; else img.classList.add('img-missing');
          });
        } else { img.src = src || ''; img.classList.remove('img-loading', 'img-missing'); }
      };
      show(node.attrs.src);
      return { dom: img, update: (n) => { if (n.type.name !== 'image' || isAudioSrc(n.attrs.src)) return false; show(n.attrs.src); return true; } };
    };
  },
});

// Agrega el audio del dictado como un bloque justo después del renglón que contiene «pos» (o al final de la nota).
export function insertAudioAfter(editor, pos, { src, ms, at }) {
  const st = editor.state;
  const node = st.schema.nodes.image.create({ src, alt: AUDIO_ALT, title: `${Math.round(ms || 0)}|${at || Date.now()}` });
  const tr = st.tr;
  let where = st.doc.content.size;
  try {
    const $p = st.doc.resolve(Math.max(0, Math.min(pos ?? where, st.doc.content.size)));
    for (let d = $p.depth; d > 0; d--) {
      const after = $p.after(d);
      if ($p.node(d - 1).canReplaceWith($p.index(d - 1) + 1, $p.index(d - 1) + 1, node.type)) { where = after; break; }
    }
  } catch { where = st.doc.content.size; }
  try { tr.insert(where, node); } catch { tr.insert(st.doc.content.size, node); }
  editor.view.dispatch(tr);
  return true;
}

/* ---------- Tablas ---------- */
// Alineación de cada celda: horizontal (izquierda por defecto) y vertical (arriba por defecto).
const H_ALIGN = ['left', 'center', 'right', 'justify'];
const V_ALIGN = ['top', 'middle', 'bottom'];
const alignAttrs = {
  align: {
    default: null,
    parseHTML: (el) => { const v = el.style.textAlign || el.getAttribute('align'); return H_ALIGN.includes(v) && v !== 'left' ? v : null; },
    renderHTML: (a) => (a.align ? { style: `text-align:${a.align}` } : {}),
  },
  valign: {
    default: null,
    parseHTML: (el) => { const v = el.style.verticalAlign || el.getAttribute('valign'); return V_ALIGN.includes(v) && v !== 'top' ? v : null; },
    renderHTML: (a) => (a.valign ? { style: `vertical-align:${a.valign}` } : {}),
  },
};
// Color de fondo de la celda: se guarda la clave de la paleta (los colores reales cambian con el tema claro/oscuro).
export const CELL_BG = [
  ['yellow', 'Amarillo'], ['orange', 'Naranja'], ['red', 'Rojo'], ['pink', 'Rosa'], ['purple', 'Violeta'],
  ['blue', 'Azul'], ['cyan', 'Celeste'], ['green', 'Verde'], ['gray', 'Gris'],
];
const BG_KEYS = CELL_BG.map(([k]) => k);
const cellAttrs = {
  ...alignAttrs,
  bg: {
    default: null,
    parseHTML: (el) => { const v = el.getAttribute('data-bg'); return BG_KEYS.includes(v) ? v : null; },
    renderHTML: (a) => (a.bg ? { 'data-bg': a.bg } : {}),
  },
};
const Celda = TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cellAttrs }; } });
const CeldaEncabezado = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cellAttrs }; } });

// Alto de fila (px). Funciona como alto mínimo: si el contenido ocupa más, la fila crece. null = automático.
const Fila = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      height: {
        default: null,
        parseHTML: (el) => { const h = parseInt(el.style.height || el.getAttribute('height'), 10); return h > 0 ? h : null; },
        renderHTML: (a) => (a.height ? { style: `height:${a.height}px` } : {}),
      },
    };
  },
});

// Ancho de columnas de la tabla: colMode 'auto' = según el contenido; null = fijo (iguales o con los anchos de colwidth).
// En el editor la tabla se dibuja con una vista propia (TableView), así que el modo se marca con una decoración
// en el contenedor (.tableWrapper.tbl-auto). En las vistas sin editor (versiones, exportar) va como data-cols.
const tablaModoKey = new PluginKey('tablaModo');
const decoTablas = (doc) => {
  const decos = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'table') {
      if (node.attrs.colMode === 'auto') decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'tbl-auto' }));
      return false;
    }
    return !node.isTextblock;
  });
  return DecorationSet.create(doc, decos);
};
const Tabla = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      colMode: {
        default: null,
        parseHTML: (el) => (el.getAttribute('data-cols') === 'auto' ? 'auto' : null),
        renderHTML: (a) => (a.colMode ? { 'data-cols': a.colMode } : {}),
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() || []),
      new Plugin({
        key: tablaModoKey,
        state: {
          init: (_c, state) => decoTablas(state.doc),
          apply: (tr, old) => (tr.docChanged ? decoTablas(tr.doc) : old),
        },
        props: { decorations(state) { return tablaModoKey.getState(state); } },
        // Si en modo automático se arrastra el borde de una columna (PC), la tabla pasa a anchos manuales.
        appendTransaction: (trs, _old, state) => {
          if (!trs.some((t) => t.docChanged)) return null;
          let tr = null;
          state.doc.descendants((node, pos) => {
            if (node.type.name !== 'table') return !node.isTextblock;
            if (node.attrs.colMode === 'auto') {
              let has = false;
              node.descendants((c) => { if (c.attrs.colwidth?.some((w) => w > 0)) has = true; return !has && (c.type.name === 'tableRow'); });
              if (has) { tr = tr || state.tr; tr.setNodeMarkup(pos, null, { ...node.attrs, colMode: null }); }
            }
            return false;
          });
          return tr;
        },
      }),
    ];
  },
});

/* ---------- Pegar texto con tabulaciones: texto o tabla, y «Convertir en tabla» (v0.8.4) ---------- */
// Lo pegado con tabulaciones entra como texto, tal cual (las tabulaciones no alcanzan para saber si era una tabla), y
// una barra deja pasarlo a tabla, a tabla sin las columnas vacías o de vuelta a texto. Si se sabe que era una tabla
// (trae HTML con <table>, o son celdas copiadas en ANote), entra como tabla, con la misma barra.
// Estado del plugin: null, o { base (estado de antes de pegar), arma: { texto, tabla, sinVacias }, modo }. Cada opción de
// «arma» parte de `base`, así cambiar de una a otra no pierde nada. Se cierra con el primer cambio que no sea de la barra.
const pegadoKey = new PluginKey('pegadoTabulado');
const HAY_COLUMNAS = /\S[^\n]*\t[^\n]*\S/; // una tabulación entre dos valores (no solo sangría)
let celdasCopiadas = null; // último texto con celdas que ANote dejó en el portapapeles (el del APK va sin HTML)

// Renglones del texto. Lo copiado de un editor puede traer un renglón vacío entre cada dos: esos no van.
function renglonesDeTexto(text) {
  const l = normText(text).split('\n');
  return l.length > 2 && l.length % 2 && l.every((x, i) => i % 2 === 0 || x === '') ? l.filter((_, i) => i % 2 === 0) : l;
}
const nodosDe = (schema, t) => (t ? [schema.text(t)] : []);

// Celdas de un bloque de texto, con su formato: una fila por renglón (salto de línea) y una celda por tabulación.
function celdasDeBloque(block) {
  const rows = [[[]]];
  block.forEach((n) => {
    if (n.type.name === 'hardBreak') { rows.push([[]]); return; }
    const row = rows[rows.length - 1];
    if (!n.isText) { row[row.length - 1].push(n); return; }
    n.text.split('\t').forEach((t, i) => {
      if (i) row.push([]);
      if (t) row[row.length - 1].push(block.type.schema.text(t, n.marks));
    });
  });
  return rows.map((row) => row.map(recortar));
}
// Sin los espacios de las puntas.
function recortar(nodes) {
  const out = nodes.slice();
  while (out.length && out[0].isText) {
    const t = out[0].text.replace(/^\s+/, '');
    if (t) { out[0] = out[0].type.schema.text(t, out[0].marks); break; }
    out.shift();
  }
  while (out.length && out[out.length - 1].isText) {
    const n = out[out.length - 1]; const t = n.text.replace(/\s+$/, '');
    if (t) { out[out.length - 1] = n.type.schema.text(t, n.marks); break; }
    out.pop();
  }
  return out;
}
function filasDeBloques(content) {
  const rows = [];
  content.descendants((n) => { if (!n.isTextblock) return true; rows.push(...celdasDeBloque(n)); return false; });
  return rows;
}
// Los renglones vacíos no son filas; todas las filas quedan con la misma cantidad de celdas.
function emparejar(rows) {
  const out = rows.filter((r) => r.length > 1 || r[0]?.length);
  const w = Math.max(0, ...out.map((r) => r.length));
  return out.map((r) => [...r, ...Array.from({ length: w - r.length }, () => [])]);
}
function quitarVacias(rows) {
  const usa = (rows[0] || []).map((_, c) => rows.some((r) => r[c].length));
  return usa.every(Boolean) || !usa.some(Boolean) ? null : rows.map((r) => r.filter((_, c) => usa[c]));
}
function tablaDeFilas(schema, rows) {
  const { table, tableRow, tableCell, paragraph } = schema.nodes;
  return table.create(null, rows.map((r) => tableRow.create(null, r.map((c) => tableCell.create(null, paragraph.create(null, c))))));
}
// La tabla que trae el HTML pegado, si es lo único que trae (Excel, Sheets, celdas de ANote): entera, filas o celdas.
function tablaDelSlice(schema, slice) {
  const kids = []; slice.content.forEach((n) => kids.push(n));
  const son = (...t) => kids.length > 0 && kids.every((n) => t.includes(n.type.name));
  if (kids.length === 1 && son('table')) return kids[0];
  if (son('tableRow')) return schema.nodes.table.create(null, kids);
  if (son('tableCell', 'tableHeader')) return schema.nodes.table.create(null, schema.nodes.tableRow.create(null, kids));
  return null;
}
// La misma tabla sin las columnas vacías (null si no hay ninguna, o si tiene celdas combinadas).
function tablaSinVacias(table) {
  const usa = []; let simple = true;
  table.forEach((row) => row.forEach((cell, _o, c) => {
    if (cell.attrs.colspan > 1 || cell.attrs.rowspan > 1) simple = false;
    let lleno = !!cell.textContent.trim();
    cell.descendants((n) => { if (n.isLeaf && !n.isText && n.type.name !== 'hardBreak') lleno = true; });
    usa[c] = usa[c] || lleno;
  }));
  if (!simple || usa.every(Boolean) || !usa.some(Boolean)) return null;
  const rows = [];
  table.forEach((row) => { const cells = []; row.forEach((cell, _o, c) => { if (usa[c]) cells.push(cell); }); rows.push(row.copy(Fragment.from(cells))); });
  return table.copy(Fragment.from(rows));
}

const ponerSlice = (slice) => (tr) => {
  const solo = slice.openStart === 0 && slice.openEnd === 0 && slice.content.childCount === 1 ? slice.content.firstChild : null;
  return solo ? tr.replaceSelectionWith(solo) : tr.replaceSelection(slice);
};
const ponerRenglones = (lines) => (tr) => {
  const { schema } = tr.doc.type;
  const marks = tr.selection.$from.marks();
  const ps = lines.map((l) => schema.nodes.paragraph.create(null, l ? schema.text(l, marks) : null));
  return tr.replaceSelection(new Slice(Fragment.from(ps), 1, 1));
};
const ponerNodo = (node) => (tr) => tr.replaceSelectionWith(node);

// Deshacer: `nuevo` abre un paso propio (no se junta con lo escrito justo antes); si no, el cambio se suma al paso
// anterior, así un solo Deshacer saca lo pegado aunque se haya cambiado de opción en la barra.
function conDeshacer(state, nuevo, fn) {
  const um = yUndoPluginKey.getState(state)?.undoManager;
  if (!um) { fn(); return; }
  if (nuevo) { um.stopCapturing(); fn(); return; }
  const antes = um.captureTimeout;
  um.captureTimeout = Infinity;
  try { fn(); } finally { um.captureTimeout = antes; }
}
function empezarPegado(view, arma, modo) {
  const base = view.state;
  conDeshacer(base, true, () => view.dispatch(arma[modo](base.tr).setMeta(pegadoKey, { base, arma, modo }).setMeta('paste', true).scrollIntoView()));
}

// Lo que muestra la barra: { modo, vacias } (vacias = hay columnas vacías para sacar), o null si no va.
export function pegadoDe(state) {
  const p = pegadoKey.getState(state);
  return p ? { modo: p.modo, vacias: !!p.arma.sinVacias } : null;
}
export function cerrarPegado(editor) {
  if (pegadoKey.getState(editor.state)) editor.view.dispatch(editor.state.tr.setMeta(pegadoKey, null));
}
// Cambia lo pegado a 'texto', 'tabla' o 'sinVacias': arma cómo quedaría la nota y reemplaza solo los bloques distintos.
export function cambiarPegado(editor, modo) {
  const { state, view } = editor;
  const p = pegadoKey.getState(state);
  if (!p || p.modo === modo || !p.arma[modo]) return false;
  const quiero = p.arma[modo](p.base.tr);
  const a = state.doc; const b = quiero.doc;
  let i = 0; let from = 0;
  while (i < a.childCount && i < b.childCount && a.child(i).eq(b.child(i))) { from += a.child(i).nodeSize; i++; }
  let ea = a.childCount; let eb = b.childCount; let to = a.content.size;
  while (ea > i && eb > i && a.child(ea - 1).eq(b.child(eb - 1))) { ea--; eb--; to -= a.child(ea).nodeSize; }
  const nodes = [];
  for (let k = i; k < eb; k++) nodes.push(b.child(k));
  const tr = state.tr.replaceWith(from, to, nodes);
  try { tr.setSelection(Selection.fromJSON(tr.doc, quiero.selection.toJSON())); } catch { /* queda la que calculó el editor */ }
  conDeshacer(state, false, () => view.dispatch(tr.setMeta(pegadoKey, { ...p, modo }).scrollIntoView()));
  return true;
}

const PegarTabulado = Extension.create({
  name: 'pegarTabulado',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: pegadoKey,
      state: {
        init: () => null,
        apply: (tr, v) => {
          const meta = tr.getMeta(pegadoKey);
          if (meta !== undefined) return meta;
          if (!v || !tr.docChanged) return v;
          // Lo que agregan otros plugins a raíz de lo pegado (renglón final, ids de casillas) no la cierra.
          return tr.getMeta('appendedTransaction')?.getMeta(pegadoKey) ? v : null;
        },
      },
      props: {
        handlePaste: (view, event, slice) => {
          const dt = event.clipboardData;
          const text = dt?.getData('text/plain');
          if (!text || !text.includes('\t')) return false;
          const { state } = view;
          if (tableContext(state) || enCodigo(state)) return false;
          const { schema } = state;
          // Ctrl + Shift + V: siempre texto, sin barra.
          if (view.input?.shiftKey && view.input.lastKeyCode !== 45) {
            conDeshacer(state, true, () => view.dispatch(ponerRenglones(renglonesDeTexto(text))(state.tr).setMeta('paste', true).scrollIntoView()));
            return true;
          }
          const conTabla = /<table/i.test(dt.getData('text/html') || '');
          const tabla = conTabla ? tablaDelSlice(schema, slice) : null;
          if (conTabla && !tabla) return false; // una tabla con otras cosas alrededor (una página web): lo resuelve el editor
          const propias = celdasCopiadas != null && normText(text) === celdasCopiadas;
          if (tabla || propias) {
            const vals = Sel.parseTSV(text);
            const rows = vals.map((r) => r.map((v) => nodosDe(schema, v.trim().replace(/\s*\n\s*/g, ' '))));
            const sin = tabla ? tablaSinVacias(tabla) : quitarVacias(rows);
            empezarPegado(view, {
              texto: ponerRenglones(vals.map((r) => r.map((v) => v.replace(/\s*\n\s*/g, ' ')).join('\t'))),
              tabla: tabla ? ponerSlice(slice) : ponerNodo(tablaDeFilas(schema, rows)),
              sinVacias: sin && ponerNodo(tabla ? sin : tablaDeFilas(schema, sin)),
            }, 'tabla');
            return true;
          }
          // El HTML trae el formato (negrita, links), pero al leerlo se pueden perder las tabulaciones: se usa si están todas.
          const lines = renglonesDeTexto(text);
          const tabs = (t) => t.split('\t').length;
          const conFormato = !!dt.getData('text/html') && !!slice?.content.size && tabs(slice.content.textBetween(0, slice.content.size, '\n', '')) === tabs(text);
          const texto = conFormato ? ponerSlice(slice) : ponerRenglones(lines);
          if (!HAY_COLUMNAS.test(text)) { // solo sangría: no hay columnas para ofrecer
            conDeshacer(state, true, () => view.dispatch(texto(state.tr).setMeta('paste', true).scrollIntoView()));
            return true;
          }
          const rows = emparejar(conFormato ? filasDeBloques(slice.content) : lines.map((l) => l.split('\t').map((v) => nodosDe(schema, v.trim()))));
          const sin = quitarVacias(rows);
          empezarPegado(view, { texto, tabla: ponerNodo(tablaDeFilas(schema, rows)), sinVacias: sin && ponerNodo(tablaDeFilas(schema, sin)) }, 'texto');
          return true;
        },
      },
    })];
  },
});

// «Convertir en tabla»: los renglones elegidos o, sin nada elegido, el del cursor y los de al lado que también tengan
// columnas. Solo renglones sueltos (no los de listas, casillas o tablas). Devuelve { from, to, rows, sin } o null.
export function renglonesParaTabla(state) {
  const { doc, selection: sel } = state;
  if (enCodigo(state) || sel instanceof CellSelection || sel.node || tableContext(state)) return null;
  const texto = (n) => n.textBetween(0, n.content.size, '\n', (l) => (l.type.name === 'hardBreak' ? '\n' : '\ufffc'));
  const sirve = (n) => n.isTextblock && HAY_COLUMNAS.test(texto(n));
  let a = sel.$from.index(0); let b = sel.$to.index(0);
  if (a >= doc.childCount) return null;
  b = Math.min(b, doc.childCount - 1);
  if (sel.empty) {
    if (!sirve(doc.child(a))) return null;
    while (a > 0 && sirve(doc.child(a - 1))) a--;
    while (b < doc.childCount - 1 && sirve(doc.child(b + 1))) b++;
  } else if (b > a && sel.$to.parentOffset === 0) b--; // termina justo al principio de un renglón: ese no cuenta
  const blocks = []; let from = 0; let to = 0;
  doc.forEach((n, off, i) => {
    if (i === a) from = off;
    if (i >= a && i <= b) { blocks.push(n); to = off + n.nodeSize; }
  });
  if (!blocks.every((n) => n.isTextblock) || !blocks.some(sirve)) return null;
  const rows = emparejar(blocks.flatMap(celdasDeBloque));
  return { from, to, rows, sin: quitarVacias(rows) };
}
// Los convierte y deja la misma barra que al pegar, para cambiar de opción o volver al texto.
export function convertirEnTabla(editor, sinVacias = false) {
  const r = renglonesParaTabla(editor.state);
  if (!r) return false;
  const poner = (rows) => (tr) => {
    tr.replaceWith(r.from, r.to, tablaDeFilas(tr.doc.type.schema, rows));
    return tr.setSelection(Selection.near(tr.doc.resolve(r.from + 1)));
  };
  empezarPegado(editor.view, { texto: (tr) => tr, tabla: poner(r.rows), sinVacias: r.sin && poner(r.sin) }, sinVacias && r.sin ? 'sinVacias' : 'tabla');
  editor.view.focus();
  return true;
}

// Tabla en la que está el cursor: nodo, posición, mapa y celda actual (o null si no hay tabla).
export function tableContext(state) {
  const { $from } = state.selection;
  let cellDepth = 0; let tableDepth = 0;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (!cellDepth && (name === 'tableCell' || name === 'tableHeader')) cellDepth = d;
    if (name === 'table') { tableDepth = d; break; }
  }
  if (!tableDepth) return null;
  const table = $from.node(tableDepth);
  const tableStart = $from.start(tableDepth);
  const tablePos = $from.before(tableDepth);
  const map = TableMap.get(table);
  const cellPos = cellDepth ? $from.before(cellDepth) : null;
  const rect = cellPos != null ? map.findCell(cellPos - tableStart) : { left: 0, top: 0, right: 1, bottom: 1 };
  const cell = cellDepth ? $from.node(cellDepth) : null;
  let headerRow = true;
  table.firstChild?.forEach((c) => { if (c.type.name !== 'tableHeader') headerRow = false; });
  let headerCol = true;
  table.forEach((row) => { if (row.firstChild?.type.name !== 'tableHeader') headerCol = false; });
  return {
    table, tableStart, tablePos, map, rect, cellPos,
    align: cell?.attrs.align || 'left', valign: cell?.attrs.valign || 'top', bg: cell?.attrs.bg || null,
    rows: map.height, cols: map.width, row: rect.top + 1, col: rect.left + 1, headerRow, headerCol,
  };
}

export const ALIGN_H = H_ALIGN;
export const ALIGN_V = V_ALIGN;

// Aplica atributos (alineación, color de fondo) a la celda, la fila, la columna o la tabla entera.
// "cell" respeta la selección de varias celdas (arrastrando con el mouse).
export function setCellsAttrs(editor, scope, attrs) {
  const st = editor.state;
  const ctx = tableContext(st);
  if (!ctx) return false;
  let positions = [];
  if (scope === 'cell') {
    if (st.selection instanceof CellSelection) st.selection.forEachCell((_n, pos) => positions.push(pos));
    else if (ctx.cellPos != null) positions = [ctx.cellPos];
  } else {
    const { map, rect } = ctx;
    const r = scope === 'row' ? { left: 0, right: map.width, top: rect.top, bottom: rect.bottom }
      : scope === 'col' ? { left: rect.left, right: rect.right, top: 0, bottom: map.height }
        : { left: 0, right: map.width, top: 0, bottom: map.height };
    positions = map.cellsInRect(r).map((p) => p + ctx.tableStart);
  }
  const clean = {};
  Object.entries(attrs).forEach(([k, v]) => { clean[k] = (k === 'align' && v === 'left') || (k === 'valign' && v === 'top') || (k === 'bg' && !BG_KEYS.includes(v)) ? null : v; });
  const tr = st.tr;
  positions.forEach((pos) => { const n = tr.doc.nodeAt(pos); if (n) tr.setNodeMarkup(pos, null, { ...n.attrs, ...clean }); });
  if (tr.docChanged) editor.view.dispatch(tr);
  return true;
}

// Inserta una tabla nueva de columnas × filas
export function insertTable(editor, { rows, cols, header }) {
  return editor.chain().focus().insertTable({ rows, cols, withHeaderRow: !!header }).run();
}

// Comandos de tabla (barra de tabla y panel "Tabla"). focus = false cuando se usan desde el panel.
export function runTableCommand(editor, cmd, { focus = true } = {}) {
  const st = editor.state;
  const ctx = tableContext(st);
  if (!ctx) return false;
  const c = focus ? editor.chain().focus() : editor.chain();
  switch (cmd) {
    case 'rowBefore': return c.addRowBefore().run();
    case 'rowAfter': return c.addRowAfter().run();
    case 'colBefore': return c.addColumnBefore().run();
    case 'colAfter': return c.addColumnAfter().run();
    case 'deleteRow': return ctx.rows <= 1 ? c.deleteTable().run() : c.deleteRow().run();
    case 'deleteCol': return ctx.cols <= 1 ? c.deleteTable().run() : c.deleteColumn().run();
    case 'deleteTable': return c.deleteTable().run();
    case 'headerRow': return c.toggleHeaderRow().run();
    case 'headerCol': return c.toggleHeaderColumn().run();
    case 'duplicate': {
      const end = ctx.tablePos + ctx.table.nodeSize;
      editor.view.dispatch(st.tr.insert(end, ctx.table.type.create(ctx.table.attrs, ctx.table.content)).scrollIntoView());
      return true;
    }
    case 'textAfter':
    case 'textBefore': {
      const at = cmd === 'textAfter' ? ctx.tablePos + ctx.table.nodeSize : ctx.tablePos;
      // Si al lado ya hay un renglón vacío (por ejemplo, el que queda siempre al final), se usa ese.
      const $at = st.doc.resolve(at);
      const near = cmd === 'textAfter' ? $at.nodeAfter : $at.nodeBefore;
      const tr = st.tr;
      if (near && near.type.name === 'paragraph' && near.content.size === 0) {
        tr.setSelection(TextSelection.create(tr.doc, cmd === 'textAfter' ? at + 1 : at - 1));
      } else {
        tr.insert(at, st.schema.nodes.paragraph.create());
        tr.setSelection(TextSelection.create(tr.doc, at + 1));
      }
      tr.scrollIntoView();
      editor.view.dispatch(tr);
      if (focus) editor.view.focus();
      return true;
    }
    default: return false;
  }
}

/* ---------- Tablas: ancho de columnas, alto de filas, copiar e insertar ---------- */
export const CELL_MIN = 64;
const COL_MAX = 1200;
const ROW_MIN = 24;
const ROW_MAX = 800;

// Posición (en el documento) de la fila r de la tabla del contexto.
function rowPos(ctx, r) {
  let p = ctx.tableStart;
  for (let i = 0; i < r; i++) p += ctx.table.child(i).nodeSize;
  return p;
}
function domAt(editor, pos) {
  try { const d = editor.view.nodeDOM(pos); return d && d.nodeType === 1 ? d : null; } catch { return null; }
}
// Ancho que se ve hoy de la columna col (medido en pantalla).
// Con celdas combinadas (v0.3.8): se mide en una fila donde la columna tenga una celda propia (no combinada a lo
// ancho); si en todas está combinada, vale el ancho guardado de esa columna antes que el promedio.
function measureCol(editor, ctx, col, row = ctx.rect.top) {
  const { map, table } = ctx;
  const at = (r) => map.map[r * map.width + col];
  let rr = row;
  if ((table.nodeAt(at(rr))?.attrs.colspan || 1) > 1) {
    for (let r = 0; r < map.height; r++) if ((table.nodeAt(at(r))?.attrs.colspan || 1) === 1) { rr = r; break; }
  }
  const p = at(rr);
  const cell = table.nodeAt(p);
  const span = cell?.attrs.colspan || 1;
  const el = domAt(editor, ctx.tableStart + p);
  const w = el ? el.offsetWidth / span : 0;
  const attr = cell?.attrs.colwidth?.[col - map.colCount(p)];
  return Math.round((span > 1 && attr) || w || attr || CELL_MIN);
}
function measureRow(editor, ctx, r) {
  const el = domAt(editor, rowPos(ctx, r));
  return Math.round(el ? el.offsetHeight : (ctx.table.child(r).attrs.height || 0));
}

// Estado de los tamaños para el panel "Tabla".
export function tableSizes(editor) {
  const ctx = tableContext(editor.state);
  if (!ctx) return null;
  let anyWidth = false;
  ctx.table.descendants((c) => { if (c.attrs.colwidth?.some((w) => w > 0)) anyWidth = true; return c.type.name === 'tableRow'; });
  const colMode = ctx.table.attrs.colMode === 'auto' ? 'auto' : anyWidth ? 'manual' : 'equal';
  const heights = [];
  ctx.table.forEach((row) => heights.push(row.attrs.height || null));
  const rowMode = heights.every((h) => !h) ? 'auto' : heights.every((h) => h && h === heights[0]) ? 'equal' : 'manual';
  return {
    colMode, rowMode,
    colWidth: measureCol(editor, ctx, ctx.rect.left),
    rowHeight: measureRow(editor, ctx, ctx.rect.top),
  };
}

// Pone colwidth = width en todas las celdas de la columna col (o la borra con width = null).
function setColAttr(tr, ctx, col, width) {
  const { map, table, tableStart } = ctx;
  for (let row = 0; row < map.height; row++) {
    const idx = row * map.width + col;
    if (row && map.map[idx] === map.map[idx - map.width]) continue;
    const p = map.map[idx];
    const attrs = table.nodeAt(p).attrs;
    const i = attrs.colspan === 1 ? 0 : col - map.colCount(p);
    const cw = attrs.colwidth ? attrs.colwidth.slice() : new Array(attrs.colspan).fill(0);
    if ((cw[i] || null) === (width || null)) continue;
    cw[i] = width || 0;
    tr.setNodeMarkup(tableStart + p, null, { ...attrs, colwidth: cw.some((w) => w > 0) ? cw : null });
  }
}

// Ancho manual de la columna en la que está el cursor (también sirve en el celular, sin arrastrar).
export function setColumnWidth(editor, width) {
  const ctx = tableContext(editor.state);
  if (!ctx) return false;
  const w = Math.max(CELL_MIN, Math.min(COL_MAX, Math.round(Number(width) || CELL_MIN)));
  const tr = editor.state.tr;
  // Al fijar una columna, las demás quedan con el ancho que se ve ahora (si no, se reparten el resto y "saltan").
  const widths = [];
  for (let c = 0; c < ctx.map.width; c++) widths.push(c === ctx.rect.left ? w : measureCol(editor, ctx, c));
  if (ctx.table.attrs.colMode) tr.setNodeMarkup(ctx.tablePos, null, { ...ctx.table.attrs, colMode: null });
  widths.forEach((cw, c) => setColAttr(tr, ctx, c, cw));
  if (tr.docChanged) editor.view.dispatch(tr);
  return true;
}

// Ancho de todas las columnas: 'auto' (según el contenido), 'equal' (todas iguales) o 'manual' (fija los anchos actuales).
export function setColumnsMode(editor, mode) {
  const ctx = tableContext(editor.state);
  if (!ctx) return false;
  const tr = editor.state.tr;
  const widths = [];
  for (let c = 0; c < ctx.map.width; c++) widths.push(mode === 'manual' ? measureCol(editor, ctx, c) : null);
  tr.setNodeMarkup(ctx.tablePos, null, { ...ctx.table.attrs, colMode: mode === 'auto' ? 'auto' : null });
  widths.forEach((w, c) => setColAttr(tr, ctx, c, w));
  if (tr.docChanged) editor.view.dispatch(tr);
  return true;
}

// Alto manual de la fila en la que está el cursor (null = automático).
export function setRowHeight(editor, height) {
  const ctx = tableContext(editor.state);
  if (!ctx) return false;
  const h = height == null ? null : Math.max(ROW_MIN, Math.min(ROW_MAX, Math.round(Number(height) || ROW_MIN)));
  const r = ctx.rect.top;
  const row = ctx.table.child(r);
  if ((row.attrs.height || null) === h) return true;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(rowPos(ctx, r), null, { ...row.attrs, height: h }));
  return true;
}

// Alto de todas las filas: 'auto', 'equal' (todas como la más alta) o 'manual' (fija los altos actuales).
export function setRowsMode(editor, mode) {
  const ctx = tableContext(editor.state);
  if (!ctx) return false;
  const measured = [];
  for (let r = 0; r < ctx.map.height; r++) measured.push(measureRow(editor, ctx, r));
  const max = Math.max(ROW_MIN, ...measured);
  const tr = editor.state.tr;
  for (let r = 0; r < ctx.table.childCount; r++) {
    const row = ctx.table.child(r);
    const h = mode === 'auto' ? null : mode === 'equal' ? max : Math.max(ROW_MIN, measured[r] || ROW_MIN);
    if ((row.attrs.height || null) !== h) tr.setNodeMarkup(tr.mapping.map(rowPos(ctx, r)), null, { ...row.attrs, height: h });
  }
  if (tr.docChanged) editor.view.dispatch(tr);
  return true;
}

// "Portapapeles" de filas y columnas: se guarda como JSON para poder insertarlo también en otra nota.
let tableClip = null;
export function getTableClip() { return tableClip; }

export function copyTablePart(editor, kind) {
  const ctx = tableContext(editor.state);
  if (!ctx) return null;
  const { map, table, rect } = ctx;
  const seen = new Set();
  const cells = [];
  const n = kind === 'row' ? map.width : map.height;
  for (let i = 0; i < n; i++) {
    const p = kind === 'row' ? map.map[rect.top * map.width + i] : map.map[i * map.width + rect.left];
    if (seen.has(p)) { cells.push(null); continue; } // parte de una celda combinada: va vacía
    seen.add(p);
    // Una combinada que empieza en otra fila (o columna) tiene su contenido allá: acá va vacía (como Excel; v0.3.8).
    const cr = map.findCell(p);
    if ((kind === 'row' ? cr.top !== rect.top : cr.left !== rect.left)) { cells.push(null); continue; }
    cells.push(table.nodeAt(p).toJSON());
  }
  // v0.8.3: también como texto para el portapapeles del sistema (fila: una al lado de la otra; columna: una por renglón)
  const texts = cells.map((j) => (j ? cellText(table.type.schema.nodeFromJSON(j)) : ''));
  tableClip = {
    kind, cells,
    text: Sel.toTSV(kind === 'row' ? [texts] : texts.map((t) => [t])),
    index: (kind === 'row' ? rect.top : rect.left) + 1,
    rowAttrs: kind === 'row' ? { ...table.child(rect.top).attrs } : null,
    width: kind === 'col' ? columnWidths(table, map)[rect.left] || null : null,
  };
  celdasCopiadas = normText(tableClip.text);
  return tableClip;
}

// Ancho guardado de cada columna (0 si no tiene): el de la primera celda que la cubre con ancho.
function columnWidths(table, map) {
  const out = new Array(map.width).fill(0);
  for (let c = 0; c < map.width; c++) {
    for (let r = 0; r < map.height; r++) {
      const rel = map.map[r * map.width + c];
      const v = table.nodeAt(rel).attrs.colwidth?.[c - map.colCount(rel)];
      if (v > 0) { out[c] = v; break; }
    }
  }
  return out;
}
const tableManual = (table) => {
  let m = false;
  table.descendants((c) => { if (c.attrs.colwidth?.some((w) => w > 0)) m = true; return c.type.name === 'tableRow'; });
  return m && table.attrs.colMode !== 'auto';
};
// La tabla en tablePos como el "rect" de prosemirror-tables (addRow, removeRow, …), leída del documento actual.
function tableRectAt(doc, tablePos) {
  const table = doc.nodeAt(tablePos);
  const map = TableMap.get(table);
  return { table, map, tableStart: tablePos + 1, left: 0, top: 0, right: map.width, bottom: map.height };
}
// Una casilla que es una celda sola (1 × 1) en la posición (r, c).
const soloAt = (map, r, c) => {
  const cr = map.findCell(map.map[r * map.width + c]);
  return cr.top === r && cr.left === c && cr.bottom === r + 1 && cr.right === c + 1;
};

// Pone en celdas ya creadas (posiciones relativas a la tabla) el contenido y el formato copiados (JSON de una celda).
// El tipo y el ancho de la celda de destino no cambian, salvo `colwidth` si se indica.
function fillCells(tr, tablePos, jobs, schema) {
  jobs.slice().sort((a, b) => b.rel - a.rel).forEach(({ rel, json, colwidth }) => {
    const pos = tablePos + 1 + rel;
    const cell = tr.doc.nodeAt(pos);
    if (!cell) return;
    let content = null; let fmt = {};
    if (json) {
      try {
        const src = schema.nodeFromJSON(json);
        content = src.content;
        fmt = { align: src.attrs.align || null, valign: src.attrs.valign || null, bg: src.attrs.bg || null };
      } catch { content = null; }
    }
    const attrs = { ...cell.attrs, ...fmt };
    if (colwidth !== undefined) attrs.colwidth = colwidth;
    tr.setNodeMarkup(pos, null, attrs);
    if (content && content.size) tr.replaceWith(pos + 1, pos + cell.nodeSize - 1, content);
  });
}

// Inserta la fila o columna copiada arriba/abajo (fila) o a la izquierda/derecha (columna) de la celda actual.
// Desde la v0.3.8 primero se agrega la fila o columna vacía con addRow/addColumn de prosemirror-tables (agrandan las
// celdas combinadas que cruza) y después se llenan las celdas nuevas. Si la nueva cae dentro de una combinada, esa
// casilla no existe (la ocupa la combinada) y su contenido se descarta. Las combinadas a lo ancho de la fila copiada
// (o a lo alto de la columna copiada) se vuelven a combinar, si las casillas de destino están libres.
export function insertCopied(editor, where, { focus = true } = {}) {
  const st = editor.state;
  const ctx = tableContext(st);
  if (!ctx || !tableClip) return false;
  const { map, table, tableStart, rect, tablePos } = ctx;
  const s = st.schema;
  const manual = tableManual(table);
  const tr = st.tr;
  const R0 = { table, map, tableStart, left: 0, top: 0, right: map.width, bottom: map.height };
  const jobs = []; const spans = [];
  if (tableClip.kind === 'row') {
    const widths = columnWidths(table, map);
    const target = where === 'before' ? rect.top : rect.bottom;
    addRow(tr, R0, target);
    const t = tr.doc.nodeAt(tablePos);
    const m = TableMap.get(t);
    for (let c = 0; c < m.width; c++) {
      if (!soloAt(m, target, c)) continue;
      const rel = m.map[target * m.width + c];
      const cr = m.findCell(rel);
      if (cr.top !== target) continue;
      const json = tableClip.cells[c] || null;
      jobs.push({ rel, json, colwidth: manual && widths[c] ? [widths[c]] : null });
      const span = json?.attrs?.colspan > 1 ? json.attrs.colspan : 1;
      if (span > 1) spans.push({ top: target, bottom: target, left: c, right: Math.min(m.width - 1, c + span - 1) });
    }
    const h = tableClip.rowAttrs?.height || null;
    let rp = tablePos + 1;
    for (let i = 0; i < target; i++) rp += t.child(i).nodeSize;
    if (h) tr.setNodeMarkup(rp, null, { ...t.child(target).attrs, height: h });
  } else {
    const t0 = where === 'before' ? rect.left : rect.right;
    addColumn(tr, R0, t0);
    const t = tr.doc.nodeAt(tablePos);
    const m = TableMap.get(t);
    for (let r = 0; r < m.height; r++) {
      if (!soloAt(m, r, t0)) continue;
      const rel = m.map[r * m.width + t0];
      const json = tableClip.cells[r] || null;
      jobs.push({ rel, json, colwidth: null });
      const span = json?.attrs?.rowspan > 1 ? json.attrs.rowspan : 1;
      if (span > 1) spans.push({ left: t0, right: t0, top: r, bottom: Math.min(m.height - 1, r + span - 1) });
    }
  }
  fillCells(tr, tablePos, jobs, s);
  // Combinadas de lo copiado: solo si todas las casillas de destino son celdas sueltas.
  spans.forEach((R) => {
    const m = TableMap.get(tr.doc.nodeAt(tablePos));
    for (let r = R.top; r <= R.bottom; r++) for (let c = R.left; c <= R.right; c++) if (!soloAt(m, r, c)) return;
    mergeRectTr(tr, tablePos, R);
  });
  // Columna nueva en una tabla con anchos manuales: el ancho copiado (o uno por defecto), también en las combinadas que cruza.
  if (tableClip.kind === 'col' && manual) {
    const x = tableRectAt(tr.doc, tablePos);
    setColAttr(tr, x, where === 'before' ? rect.left : rect.right, tableClip.width || CELL_MIN * 2);
  }
  editor.view.dispatch(tr.scrollIntoView());
  if (focus) editor.view.focus();
  return true;
}

// Duplicar la fila o la columna actual (sin tocar lo que haya copiado).
export function duplicateTablePart(editor, kind, opts) {
  const prev = tableClip;
  copyTablePart(editor, kind);
  const ok = insertCopied(editor, 'after', opts);
  tableClip = prev;
  return ok;
}

/* ---------- Tablas: ordenar por una columna ---------- */
// Número escrito como en Argentina (1.234,56) o con punto decimal (1234.56); también con $, % o espacios.
// Un solo punto seguido de exactamente 3 cifras se toma como separador de miles (1.234 = 1234).
export function parseCellNumber(text) {
  const m = String(text || '').replace(/\s/g, '').match(/-?[\d.,]*\d/);
  if (!m) return null;
  let t = m[0];
  const lastDot = t.lastIndexOf('.'); const lastComma = t.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    t = lastComma > lastDot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (lastComma >= 0) {
    t = t.match(/,/g).length > 1 ? t.replace(/,/g, '') : t.replace(',', '.'); // 1,234,567 o 12,5
  } else if (lastDot >= 0) {
    if (t.match(/\./g).length > 1 || /^-?\d{1,3}\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
  }
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

let collator = null;
const compareText = (a, b) => {
  if (!collator) { try { collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' }); } catch { collator = { compare: (x, y) => (x < y ? -1 : x > y ? 1 : 0) }; } }
  return collator.compare(a, b);
};

// Ordena las filas de la tabla por la columna del cursor. dir: 'asc' | 'desc'; kind: 'text' | 'number'.
// La fila de encabezado (si la hay) no se mueve. Las celdas vacías (o sin número) van siempre al final.
// Devuelve { ok, moved, reason } (reason: 'mergedV' si hay celdas combinadas a lo alto, 'few' si hay menos de 2 filas para ordenar).
export function sortTable(editor, dir = 'asc', kind = 'text', { focus = false } = {}) {
  const st = editor.state;
  const ctx = tableContext(st);
  if (!ctx) return { ok: false, reason: 'none' };
  const { table, map, tablePos, rect } = ctx;
  // Con celdas combinadas (v0.3.8): se ordena si son solo a lo ancho (cada fila se mueve entera, con sus combinadas);
  // si hay alguna a lo alto (abarca varias filas), no.
  let vertical = false;
  table.descendants((c) => { if (c.attrs.rowspan > 1) vertical = true; return c.type.name === 'tableRow'; });
  if (vertical) return { ok: false, reason: 'mergedV' };
  const col = rect.left;
  const first = ctx.headerRow ? 1 : 0;
  const rows = [];
  for (let r = first; r < table.childCount; r++) {
    const text = table.nodeAt(map.map[r * map.width + col]).textContent.trim();
    rows.push({ r, node: table.child(r), text, num: kind === 'number' ? parseCellNumber(text) : null });
  }
  if (rows.length < 2) return { ok: false, reason: 'few' };
  const sign = dir === 'desc' ? -1 : 1;
  const sorted = rows.slice().sort((a, b) => {
    const ea = kind === 'number' ? a.num == null : !a.text; const eb = kind === 'number' ? b.num == null : !b.text;
    if (ea || eb) return ea === eb ? a.r - b.r : ea ? 1 : -1;
    const d = kind === 'number' ? a.num - b.num : compareText(a.text, b.text);
    return d ? d * sign : a.r - b.r; // a igual valor se mantiene el orden que tenían
  });
  const moved = sorted.filter((x, i) => x.r !== rows[i].r).length;
  if (!moved) return { ok: true, moved: 0 };
  const kids = [];
  for (let r = 0; r < first; r++) kids.push(table.child(r));
  sorted.forEach((x) => kids.push(x.node));
  const tr = st.tr.replaceWith(tablePos, tablePos + table.nodeSize, table.type.create(table.attrs, kids));
  // El cursor queda en la misma columna, en la primera fila ordenada.
  const nt = tr.doc.nodeAt(tablePos);
  const nmap = TableMap.get(nt);
  const cell = tablePos + 1 + nmap.map[first * nmap.width + col];
  tr.setSelection(TextSelection.near(tr.doc.resolve(cell + 1)));
  editor.view.dispatch(tr.scrollIntoView());
  if (focus) editor.view.focus();
  return { ok: true, moved };
}

// Mantener apretada una celda (o clic derecho): ubica el cursor en esa celda, salvo que ya esté dentro
// de una selección de varias celdas. Devuelve true si el punto está en una tabla.
export function placeCursorAt(editor, x, y) {
  const view = editor.view;
  const hit = view.posAtCoords({ left: x, top: y });
  if (!hit) return false;
  const st = view.state;
  if (st.selection instanceof CellSelection) {
    let inside = false;
    st.selection.forEachCell((n, pos) => { if (hit.pos > pos && hit.pos < pos + n.nodeSize) inside = true; });
    if (inside) return true;
  }
  const sel = TextSelection.near(st.doc.resolve(hit.pos));
  view.dispatch(st.tr.setSelection(sel));
  return !!tableContext(view.state);
}

/* ---------- Tablas: selección de celdas sueltas, filas y columnas ---------- */
// Es una selección propia (la de ProseMirror solo admite un rectángulo): un conjunto de celdas "fila,columna"
// de una tabla, que se marca en pantalla con decoraciones. No toca la nota: no se guarda ni se sincroniza.
const selKey = new PluginKey('seleccionCeldas');
const tableAt = (doc, pos) => { const n = pos == null ? null : doc.nodeAt(pos); return n && n.type.name === 'table' ? n : null; };

const SeleccionCeldas = Extension.create({
  name: 'seleccionCeldas',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: selKey,
      state: {
        init: () => null,
        apply: (tr, cur, _old, state) => {
          const meta = tr.getMeta(selKey);
          if (meta !== undefined) return meta;
          if (!cur || !tr.docChanged) return cur;
          // Un cambio que llega de otro dispositivo puede reemplazar todo el documento: se busca la tabla en el mismo lugar.
          const remote = tr.getMeta(ySyncPluginKey)?.isChangeOrigin;
          let pos = cur.tablePos;
          let table = remote ? tableAt(state.doc, pos) : null;
          if (!table) { pos = tr.mapping.map(cur.tablePos, 1); table = tableAt(state.doc, pos); }
          if (!table) return null;
          const m = TableMap.get(table);
          const cells = new Set([...cur.cells].filter((k) => { const p = Sel.parseKey(k); return p.r < m.height && p.c < m.width; }));
          const anchor = cur.anchor && cur.anchor.r < m.height && cur.anchor.c < m.width ? cur.anchor : null;
          return { ...cur, tablePos: pos, cells, anchor };
        },
      },
      props: {
        decorations(state) {
          const s = selKey.getState(state);
          const table = s && tableAt(state.doc, s.tablePos);
          if (!table) return null;
          const map = TableMap.get(table);
          const start = s.tablePos + 1;
          const cls = new Map();
          const add = (p, c) => cls.set(p, `${cls.get(p) || ''} ${c}`);
          s.cells.forEach((k) => {
            const { r, c } = Sel.parseKey(k);
            if (r < map.height && c < map.width) add(map.map[r * map.width + c], 'cell-sel');
          });
          if (s.anchor && s.anchor.r < map.height && s.anchor.c < map.width) add(map.map[s.anchor.r * map.width + s.anchor.c], 'cell-anchor');
          const decos = [Decoration.node(s.tablePos, s.tablePos + table.nodeSize, { class: 'tbl-selecting' })];
          cls.forEach((c, p) => { const n = table.nodeAt(p); if (n) decos.push(Decoration.node(start + p, start + p + n.nodeSize, { class: c.trim() })); });
          return DecorationSet.create(state.doc, decos);
        },
      },
    })];
  },
});

// Estado de la selección (o null si no se está seleccionando).
export function selState(editor) {
  if (!editor || editor.isDestroyed) return null;
  const s = selKey.getState(editor.state);
  const table = s && tableAt(editor.state.doc, s.tablePos);
  if (!table) return null;
  const map = TableMap.get(table);
  return { ...s, table, map, rows: map.height, cols: map.width, spans: tableSpans(table, map) };
}
function setSel(editor, value) { editor.view.dispatch(editor.state.tr.setMeta(selKey, value)); }

// Celda de la tabla a la que pertenece un elemento de la pantalla (td/th): { tablePos, r, c }.
export function cellAtDom(editor, el) {
  const view = editor.view;
  const cellEl = el?.closest?.('td, th');
  if (!cellEl || !view.dom.contains(cellEl)) return null;
  let pos;
  try { pos = view.posAtDOM(cellEl, 0); } catch { return null; }
  const $p = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
  let cellPos = null;
  for (let d = $p.depth; d > 0; d--) {
    const name = $p.node(d).type.name;
    if (cellPos == null && (name === 'tableCell' || name === 'tableHeader')) cellPos = $p.before(d);
    if (name === 'table') {
      if (cellPos == null) return null;
      const map = TableMap.get($p.node(d));
      const rect = map.findCell(cellPos - $p.start(d));
      return { tablePos: $p.before(d), r: rect.top, c: rect.left };
    }
  }
  return null;
}

// Empieza a seleccionar: con la celda indicada, o con la del cursor (y las de una selección hecha con el mouse).
export function startSelection(editor, hit = null) {
  const st = editor.state;
  if (hit) {
    const t = tableAt(st.doc, hit.tablePos);
    const cells = Sel.normalizeSpans(new Set([Sel.cellKey(hit.r, hit.c)]), t ? tableSpans(t) : []);
    setSel(editor, { tablePos: hit.tablePos, cells, anchor: { r: hit.r, c: hit.c } });
    return true;
  }
  const ctx = tableContext(st);
  if (!ctx) return false;
  const cells = new Set();
  if (st.selection instanceof CellSelection) {
    st.selection.forEachCell((_n, pos) => { const r = ctx.map.findCell(pos - ctx.tableStart); cells.add(Sel.cellKey(r.top, r.left)); });
  } else if (ctx.cellPos != null) cells.add(Sel.cellKey(ctx.rect.top, ctx.rect.left));
  setSel(editor, { tablePos: ctx.tablePos, cells: Sel.normalizeSpans(cells, tableSpans(ctx.table, ctx.map)), anchor: { r: ctx.rect.top, c: ctx.rect.left } });
  return true;
}
export function endSelection(editor) { if (selKey.getState(editor.state)) setSel(editor, null); }

// Cambios de la selección. op: 'toggle' (celda), 'range' (desde la última celda tocada), 'row', 'col', 'all', 'invert', 'none'.
export function updateSelection(editor, op, hit = null) {
  const s = selState(editor);
  if (!s) return false;
  // Tocar una celda de otra tabla empieza una selección nueva en esa tabla.
  if (hit && hit.tablePos !== s.tablePos) return startSelection(editor, hit);
  let cells = new Set(s.cells); let anchor = s.anchor;
  const at = hit || anchor || { r: 0, c: 0 };
  switch (op) {
    // Una celda combinada se suma o se quita entera (normalizeSpans, al final).
    case 'toggle': { const k = Sel.cellKey(at.r, at.c); if (cells.has(k)) cells.delete(k); else cells.add(k); anchor = { r: at.r, c: at.c }; break; }
    case 'range': cells = Sel.addRangeSpans(cells, anchor || at, at, s.spans); anchor = { r: at.r, c: at.c }; break;
    case 'row': cells = Sel.toggleLine(cells, 'row', at.r, s.rows, s.cols); anchor = { r: at.r, c: anchor?.c ?? 0 }; break;
    case 'col': cells = Sel.toggleLine(cells, 'col', at.c, s.rows, s.cols); anchor = { r: anchor?.r ?? 0, c: at.c }; break;
    case 'all': cells = Sel.allKeys(s.rows, s.cols); break;
    case 'invert': cells = Sel.invertKeys(cells, s.rows, s.cols); break;
    case 'none': cells = new Set(); break;
    default: return false;
  }
  cells = Sel.normalizeSpans(cells, s.spans, s.cells);
  setSel(editor, { tablePos: s.tablePos, cells, anchor });
  return true;
}

// Arrastre (v0.3.6): la selección que había al empezar (base) más el rectángulo desde la celda inicial
// hasta la que está debajo del dedo o del mouse. Se recalcula en cada movimiento (achicar el rectángulo también sirve).
export function dragSelection(editor, base, from, to) {
  const s = selState(editor);
  if (!s || !to || to.tablePos !== s.tablePos) return false;
  // El rectángulo se agranda para no cortar celdas combinadas (v0.3.7).
  setSel(editor, { tablePos: s.tablePos, cells: Sel.addRangeSpans(new Set(base), from, to, s.spans), anchor: { r: to.r, c: to.c } });
  return true;
}

// Resumen para la barra y el menú: cuántas celdas, filas y columnas completas, y las que toca.
export function selectionInfo(editor) {
  const s = selState(editor);
  if (!s) return null;
  // count = celdas (una combinada cuenta una vez); slots = casillas de la grilla.
  return {
    count: selCellPositions(s).length, slots: s.cells.size, nRows: s.rows, nCols: s.cols, anchor: s.anchor,
    merged: s.spans.length > 0, merge: Sel.mergeInfo(s.cells, s.spans), ...Sel.lines(s.cells, s.rows, s.cols),
  };
}

// Posiciones (en el documento) de las celdas seleccionadas, de la última a la primera (así no se corren al cambiarlas).
function selCellPositions(s) {
  const start = s.tablePos + 1;
  const set = new Set();
  s.cells.forEach((k) => { const { r, c } = Sel.parseKey(k); if (r < s.rows && c < s.cols) set.add(start + s.map.map[r * s.cols + c]); });
  return [...set].sort((a, b) => b - a);
}

// Color de fondo y alineación de las celdas seleccionadas.
export function selApplyAttrs(editor, attrs) {
  const s = selState(editor);
  if (!s || !s.cells.size) return false;
  const clean = {};
  Object.entries(attrs).forEach(([k, v]) => { clean[k] = (k === 'align' && v === 'left') || (k === 'valign' && v === 'top') || (k === 'bg' && !BG_KEYS.includes(v)) ? null : v; });
  const tr = editor.state.tr;
  selCellPositions(s).forEach((pos) => { const n = tr.doc.nodeAt(pos); if (n) tr.setNodeMarkup(pos, null, { ...n.attrs, ...clean }); });
  if (tr.docChanged) editor.view.dispatch(tr);
  return true;
}

// Valores actuales (si todas las celdas coinciden) para marcar los botones del panel.
export function selCommonAttrs(editor) {
  const s = selState(editor);
  if (!s || !s.cells.size) return {};
  const out = {};
  ['align', 'valign', 'bg'].forEach((k) => {
    const vals = new Set(selCellPositions(s).map((p) => editor.state.doc.nodeAt(p)?.attrs[k] || null));
    out[k] = vals.size === 1 ? [...vals][0] : undefined;
  });
  out.align = out.align === undefined ? undefined : out.align || 'left';
  out.valign = out.valign === undefined ? undefined : out.valign || 'top';
  return out;
}

// Negrita, cursiva o subrayado en todo el texto de las celdas: si ya lo tiene todo, se quita; si no, se pone.
export function selToggleMark(editor, markName) {
  const s = selState(editor);
  const type = editor.schema.marks[markName];
  if (!s || !s.cells.size || !type) return null;
  const doc = editor.state.doc;
  const ranges = selCellPositions(s).map((p) => ({ from: p + 1, to: p + doc.nodeAt(p).nodeSize - 1 }));
  let any = false; let all = true;
  ranges.forEach(({ from, to }) => doc.nodesBetween(from, to, (n) => {
    if (!n.isText) return;
    any = true;
    if (!type.isInSet(n.marks)) all = false;
  }));
  if (!any) return 'empty';
  const tr = editor.state.tr;
  ranges.forEach(({ from, to }) => (all ? tr.removeMark(from, to, type) : tr.addMark(from, to, type.create())));
  editor.view.dispatch(tr);
  return all ? 'removed' : 'added';
}

// Borra el contenido (deja el formato de la celda: color y alineación).
export function selClear(editor) {
  const s = selState(editor);
  if (!s || !s.cells.size) return 0;
  const tr = editor.state.tr;
  const p0 = editor.state.schema.nodes.paragraph;
  let n = 0;
  selCellPositions(s).forEach((pos) => {
    const cell = tr.doc.nodeAt(pos);
    if (!cell) return;
    if (cell.childCount === 1 && cell.firstChild.type === p0 && !cell.firstChild.content.size) return;
    tr.replaceWith(pos + 1, pos + cell.nodeSize - 1, p0.create());
    n++;
  });
  if (tr.docChanged) editor.view.dispatch(tr);
  return n;
}

// Texto de una celda: un renglón por párrafo (o casilla, o ítem de lista).
function cellText(node) {
  const parts = [];
  node.descendants((n) => { if (n.isTextblock) { parts.push(n.textContent); return false; } return true; });
  return parts.join('\n').replace(/\n+$/, '');
}

// v0.8.3: lo elegido arrastrando el mouse sobre varias celdas (CellSelection, fuera del modo Seleccionar) va al
// portapapeles del sistema como texto separado por tabulaciones (como Excel), con el modo por defecto (bloque o lista).
// Antes el editor ponía cada celda en su propio renglón, con un renglón vacío entre una y otra, y al pegarlo en una
// planilla (Planillas, Excel, Sheets) quedaba todo en una columna. El HTML con la tabla sigue yendo igual.
let copyModeGetter = () => 'block';
export function setCellCopyModeGetter(fn) { if (typeof fn === 'function') copyModeGetter = fn; }
export function cellSelectionText(state, mode = copyModeGetter()) {
  const sel = state.selection;
  if (!(sel instanceof CellSelection)) return null;
  const table = sel.$anchorCell.node(-1);
  const start = sel.$anchorCell.start(-1);
  const map = TableMap.get(table);
  const R = map.rectBetween(sel.$anchorCell.pos - start, sel.$headCell.pos - start);
  const rows = [];
  for (let r = R.top; r < R.bottom; r++) {
    const row = [];
    for (let c = R.left; c < R.right; c++) {
      const p = map.map[r * map.width + c];
      const cr = map.findCell(p);
      // Una celda combinada lleva su contenido en la casilla de arriba a la izquierda; las otras van vacías (como Excel).
      const first = cr.top === r && cr.left === c;
      row.push(first ? cellText(table.nodeAt(p)) : '');
    }
    rows.push(row);
  }
  if (mode === 'list') return Sel.toTSV(rows.flat().map((t) => [t]));
  return Sel.toTSV(rows);
}

// "Portapapeles" de celdas de ANote: conserva el formato (negrita, color, alineación) al pegar dentro de la app.
// Si lo que hay en el portapapeles del sistema es lo mismo que se copió acá, se pega desde este.
let cellClip = null;
const normText = (t) => String(t ?? '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
export function getCellClip() { return cellClip; }

// Copia la selección como bloque ('block') o como lista ('list'). Devuelve el texto para el portapapeles del sistema.
export function selCopy(editor, mode = 'block') {
  const s = selState(editor);
  if (!s || !s.cells.size) return null;
  const layout = Sel.copyLayout(s.cells, mode);
  const node = ({ r, c }) => s.table.nodeAt(s.map.map[r * s.cols + c]);
  // Una celda combinada lleva su contenido en la casilla de arriba a la izquierda; las otras van vacías (como Excel).
  const covered = ({ r, c }) => { const sp = Sel.spanAt(s.spans, r, c); return !!sp && (sp.top !== r || sp.left !== c); };
  const texts = layout.map((row) => row.map((p) => (p && !covered(p) ? cellText(node(p)) : '')));
  const grid = layout.map((row) => row.map((p) => {
    if (!p) return null;
    const j = node(p).toJSON();
    return covered(p) ? { ...j, content: [{ type: 'paragraph' }] } : j;
  }));
  // Un valor con varios renglones va entre comillas (como Excel), para que siga siendo un solo valor.
  const text = Sel.toTSV(texts);
  const count = selCellPositions(s).length;
  celdasCopiadas = normText(text);
  cellClip = { text: normText(text), grid, mode, count, h: layout.length, w: layout[0]?.length || 0 };
  return { text, mode, count, h: cellClip.h, w: cellClip.w };
}

// Agrega columnas a la derecha y filas abajo hasta llegar a rows × cols. Sirve también con celdas combinadas (v0.3.8):
// las celdas que se agregan al final de cada fila caen en las primeras casillas libres, después de las tapadas.
function growTable(tr, tablePos, rows, cols, schema) {
  let table = tr.doc.nodeAt(tablePos);
  let map = TableMap.get(table);
  if (cols > map.width) {
    const headerRow = table.firstChild && Array.from({ length: table.firstChild.childCount }, (_, i) => table.firstChild.child(i)).every((c) => c.type.name === 'tableHeader');
    let manual = false;
    table.descendants((c) => { if (c.attrs.colwidth?.some((w) => w > 0)) manual = true; return c.type.name === 'tableRow'; });
    manual = manual && table.attrs.colMode !== 'auto';
    let rp = tablePos + 1; const ends = [];
    for (let r = 0; r < table.childCount; r++) { rp += table.child(r).nodeSize; ends.push(rp - 1); }
    for (let r = table.childCount - 1; r >= 0; r--) {
      const type = r === 0 && headerRow ? schema.nodes.tableHeader : schema.nodes.tableCell;
      const cells = [];
      for (let c = map.width; c < cols; c++) cells.push(type.createAndFill({ colwidth: manual ? [CELL_MIN * 2] : null }));
      tr.insert(ends[r], cells);
    }
    table = tr.doc.nodeAt(tablePos);
    map = TableMap.get(table);
  }
  if (rows > map.height) {
    let headerCol = true;
    table.forEach((row) => { if (row.firstChild?.type.name !== 'tableHeader') headerCol = false; });
    const last = table.lastChild;
    const newRows = [];
    // Cada celda nueva, con el ancho guardado de su columna (también si arriba hay una combinada; v0.3.8).
    const widths = columnWidths(table, map);
    for (let r = map.height; r < rows; r++) {
      const cells = [];
      for (let c = 0; c < map.width; c++) {
        const cw = widths[c] ? [widths[c]] : null;
        cells.push((c === 0 && headerCol ? schema.nodes.tableHeader : schema.nodes.tableCell).createAndFill({ colwidth: cw }));
      }
      newRows.push(schema.nodes.tableRow.create({ ...last.attrs, height: null }, cells));
    }
    tr.insert(tablePos + table.nodeSize - 1, newRows);
  }
}

// Pega sobre la selección. text = lo que hay en el portapapeles del sistema (null = usar lo copiado en ANote).
// Devuelve { ok, reason?, plan, grew, fromClip, skipped } (reason: 'empty' | 'nosel').
export function selPaste(editor, text) {
  const s = selState(editor);
  if (!s || !s.cells.size) return { ok: false, reason: 'nosel' };
  const schema = editor.state.schema;
  const useClip = cellClip && (text == null || normText(text) === cellClip.text);
  let src;
  if (useClip) src = cellClip.grid.map((row) => row.map((j) => (j ? { json: j } : null)));
  else {
    const rows = Sel.parseTSV(text || '');
    src = rows.map((row) => row.map((v) => ({ text: v })));
  }
  // Con celdas combinadas, una selección que no es un rectángulo usa una casilla por celda (la de arriba a la izquierda).
  const plan = Sel.pastePlan(src, s.spans.length && !Sel.isRect(s.cells) ? Sel.anchorKeys(s.cells, s.spans) : s.cells);
  if (!plan.cells.length) return { ok: false, reason: 'empty', plan };
  const tr = editor.state.tr;
  let grew = false;
  if (plan.rows > s.rows || plan.cols > s.cols) {
    growTable(tr, s.tablePos, plan.rows, plan.cols, schema);
    grew = true;
  }
  const table = tr.doc.nodeAt(s.tablePos);
  const map = TableMap.get(table);
  const start = s.tablePos + 1;
  const para = (t) => schema.nodes.paragraph.create(null, t ? schema.text(t) : null);
  const jobs = new Map();
  // Un valor que cae en una casilla tapada por una celda combinada (no la de arriba a la izquierda) no se pega;
  // se cuenta (skipped) si es distinto del que va en esa celda.
  const dropped = [];
  plan.cells.forEach(({ r, c, v }) => {
    if (r >= map.height || c >= map.width) return;
    const rel = map.map[r * map.width + c];
    const cr = map.findCell(rel);
    if (cr.top !== r || cr.left !== c) { dropped.push([start + rel, v]); return; }
    jobs.set(start + rel, v);
  });
  const same = (a, b) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
  const skipped = dropped.filter(([p, v]) => !same(jobs.get(p), v)).length;
  [...jobs.keys()].sort((a, b) => b - a).forEach((pos) => {
    const v = jobs.get(pos);
    const cell = tr.doc.nodeAt(pos);
    let content; let attrs = cell.attrs;
    if (v.json) {
      try {
        const n = schema.nodeFromJSON(v.json);
        content = n.content;
        attrs = { ...cell.attrs, align: n.attrs.align || null, valign: n.attrs.valign || null, bg: n.attrs.bg || null };
      } catch { content = null; }
    } else {
      const ls = String(v.text).split('\n');
      content = ls.map(para);
    }
    if (!content || content.size === 0) content = para('');
    tr.replaceWith(pos + 1, pos + cell.nodeSize - 1, content);
    if (attrs !== cell.attrs) tr.setNodeMarkup(pos, null, attrs);
  });
  // Queda seleccionado lo que se pegó.
  const cells = Sel.normalizeSpans(new Set(plan.cells.map(({ r, c }) => Sel.cellKey(r, c))), tableSpans(table, map));
  const first = plan.cells[0];
  tr.setMeta(selKey, { tablePos: s.tablePos, cells, anchor: { r: first.r, c: first.c } });
  editor.view.dispatch(tr);
  return { ok: true, plan, grew, fromClip: useClip, skipped };
}

// Elimina las filas ('rows') o columnas ('cols') que toca la selección. Si son todas, elimina la tabla.
// También con celdas combinadas (v0.3.8).
export function selDeleteLines(editor, kind) {
  const s = selState(editor);
  if (!s || !s.cells.size) return { ok: false };
  const info = Sel.lines(s.cells, s.rows, s.cols);
  const list = kind === 'rows' ? info.rows : info.cols;
  const total = kind === 'rows' ? s.rows : s.cols;
  const tr = editor.state.tr;
  tr.setMeta(selKey, null);
  if (list.length >= total) {
    tr.delete(s.tablePos, s.tablePos + s.table.nodeSize);
    editor.view.dispatch(tr);
    return { ok: true, table: true, list };
  }
  // Desde la v0.3.8, con removeRow/removeColumn de prosemirror-tables, de la última a la primera y releyendo la tabla
  // cada vez: una celda combinada que cruza la fila o columna se achica (si empieza en la fila borrada, baja a la siguiente).
  const fn = kind === 'rows' ? removeRow : removeColumn;
  list.slice().sort((a, b) => b - a).forEach((i) => fn(tr, tableRectAt(tr.doc, s.tablePos), i));
  // El cursor queda en la tabla (al principio de la primera celda).
  const t = tr.doc.nodeAt(s.tablePos);
  if (t) tr.setSelection(TextSelection.near(tr.doc.resolve(s.tablePos + 2)));
  editor.view.dispatch(tr);
  return { ok: true, list };
}

/* ---------- Tablas: combinar y separar celdas (v0.3.7) ---------- */
// Celdas combinadas de la tabla como rectángulos inclusive { top, left, bottom, right } (para seleccion.js).
function tableSpans(table, map = TableMap.get(table)) {
  const out = []; const seen = new Set();
  map.map.forEach((p) => {
    if (seen.has(p)) return;
    seen.add(p);
    const r = map.findCell(p);
    if (r.right - r.left > 1 || r.bottom - r.top > 1) out.push({ top: r.top, left: r.left, bottom: r.bottom - 1, right: r.right - 1 });
  });
  return out;
}
const isMergedCell = (n) => !!n && (n.attrs.colspan > 1 || n.attrs.rowspan > 1);
const cellEmpty = (cell) => cell.childCount === 1 && cell.firstChild.isTextblock && cell.firstChild.childCount === 0;

// Combina el rectángulo R (inclusive, sin cortar combinadas) de la tabla en tablePos. Como Word y Google Docs:
// queda la celda de arriba a la izquierda (tipo, color y alineación) con el contenido de todas, una debajo de la otra
// (las vacías no suman renglones). Los anchos de las columnas se conservan en `colwidth`. Devuelve cuántas celdas se juntaron.
function mergeRectTr(tr, tablePos, R) {
  const table = tr.doc.nodeAt(tablePos);
  const map = TableMap.get(table);
  const start = tablePos + 1; const w = map.width;
  const widths = []; let anyW = false;
  for (let c = R.left; c <= R.right; c++) {
    const rel = map.map[R.top * w + c];
    const v = table.nodeAt(rel).attrs.colwidth?.[c - map.findCell(rel).left] || 0;
    widths.push(v);
    if (v) anyW = true;
  }
  const seen = new Set(); const others = [];
  let first = null;
  for (let r = R.top; r <= R.bottom; r++) {
    for (let c = R.left; c <= R.right; c++) {
      const rel = map.map[r * w + c];
      if (seen.has(rel)) continue;
      seen.add(rel);
      const cell = table.nodeAt(rel);
      if (!first) first = { rel, cell }; else others.push({ rel, cell });
    }
  }
  if (!first || !others.length) return 0;
  const extra = [];
  others.forEach(({ cell }) => { if (!cellEmpty(cell)) cell.content.forEach((n) => extra.push(n)); });
  // La de arriba a la izquierda es la primera del documento: se borran las otras de la última a la primera.
  others.slice().sort((a, b) => b.rel - a.rel).forEach(({ rel, cell }) => tr.delete(start + rel, start + rel + cell.nodeSize));
  const fpos = start + first.rel;
  if (extra.length) {
    if (cellEmpty(first.cell)) tr.replaceWith(fpos + 1, fpos + first.cell.nodeSize - 1, extra);
    else tr.insert(fpos + first.cell.nodeSize - 1, extra);
  }
  tr.setNodeMarkup(fpos, null, {
    ...first.cell.attrs, colspan: R.right - R.left + 1, rowspan: R.bottom - R.top + 1, colwidth: anyW ? widths : null,
  });
  return others.length + 1;
}

// Separa las celdas combinadas (posiciones relativas a la tabla). Como prosemirror-tables (splitCell): el contenido
// queda en la de arriba a la izquierda y las nuevas heredan el tipo, el color y la alineación; cada una con el ancho
// de su columna. Se recorren de la última a la primera (las inserciones quedan siempre después). Devuelve cuántas.
function splitCellsTr(tr, tablePos, rels) {
  let n = 0;
  [...new Set(rels)].sort((a, b) => b - a).forEach((rel) => {
    const table = tr.doc.nodeAt(tablePos);
    const map = TableMap.get(table);
    const start = tablePos + 1;
    const cell = table.nodeAt(rel);
    if (!isMergedCell(cell)) return;
    const R = map.findCell(rel);
    const cw = cell.attrs.colwidth;
    const base = { ...cell.attrs, colspan: 1, rowspan: 1 };
    const attrs = [];
    for (let i = 0; i < R.right - R.left; i++) attrs.push({ ...base, colwidth: cw && cw[i] ? [cw[i]] : null });
    const m0 = tr.mapping.maps.length;
    for (let row = R.top; row < R.bottom; row++) {
      let pos = map.positionAt(row, R.left, table);
      if (row === R.top) pos += cell.nodeSize;
      for (let col = R.left, i = 0; col < R.right; col++, i++) {
        if (row === R.top && col === R.left) continue;
        tr.insert(tr.mapping.slice(m0).map(start + pos, 1), cell.type.createAndFill(attrs[i]));
      }
    }
    tr.setNodeMarkup(start + rel, null, attrs[0]);
    n++;
  });
  return n;
}

// Modo selección: ¿se puede combinar o separar? { canMerge, canSplit, splitCount, rect, reason }.
export function selMergeInfo(editor) {
  const s = selState(editor);
  return s ? Sel.mergeInfo(s.cells, s.spans) : null;
}

export function selMerge(editor) {
  const s = selState(editor);
  if (!s) return { ok: false };
  const info = Sel.mergeInfo(s.cells, s.spans);
  if (!info.canMerge) return { ok: false, reason: info.reason };
  const tr = editor.state.tr;
  const n = mergeRectTr(tr, s.tablePos, info.rect);
  if (!n) return { ok: false, reason: 'Elegí dos celdas o más' };
  // Queda seleccionada la celda combinada (las mismas casillas).
  tr.setMeta(selKey, { tablePos: s.tablePos, cells: new Set(s.cells), anchor: { r: info.rect.top, c: info.rect.left } });
  editor.view.dispatch(tr);
  return { ok: true, count: n, rows: info.rect.bottom - info.rect.top + 1, cols: info.rect.right - info.rect.left + 1 };
}

export function selSplit(editor) {
  const s = selState(editor);
  if (!s) return { ok: false };
  const rels = [];
  s.cells.forEach((k) => {
    const { r, c } = Sel.parseKey(k);
    if (r >= s.rows || c >= s.cols) return;
    const rel = s.map.map[r * s.cols + c];
    if (isMergedCell(s.table.nodeAt(rel))) rels.push(rel);
  });
  if (!rels.length) return { ok: false, reason: 'No hay celdas combinadas en la selección' };
  const tr = editor.state.tr;
  const n = splitCellsTr(tr, s.tablePos, rels);
  // Quedan seleccionadas todas las celdas que salieron (las mismas casillas).
  tr.setMeta(selKey, { tablePos: s.tablePos, cells: new Set(s.cells), anchor: s.anchor });
  editor.view.dispatch(tr);
  return { ok: true, count: n };
}

// Fuera del modo selección: la celda del cursor o la selección rectangular hecha con el mouse.
function cursorRect(state) {
  const ctx = tableContext(state);
  if (!ctx) return null;
  const sel = state.selection;
  if (sel instanceof CellSelection) {
    const r = ctx.map.rectBetween(sel.$anchorCell.pos - ctx.tableStart, sel.$headCell.pos - ctx.tableStart);
    return { ctx, R: { top: r.top, left: r.left, bottom: r.bottom - 1, right: r.right - 1 }, multi: true };
  }
  if (ctx.cellPos == null) return null;
  const r = ctx.rect;
  return { ctx, R: { top: r.top, left: r.left, bottom: r.bottom - 1, right: r.right - 1 }, multi: false };
}

export function cellMergeInfo(editor) {
  const x = editor && !editor.isDestroyed ? cursorRect(editor.state) : null;
  if (!x) return null;
  return { ...Sel.mergeInfo(new Set(Sel.rectKeys(x.R)), tableSpans(x.ctx.table, x.ctx.map)), multi: x.multi };
}

// Pone el cursor al final del contenido de la celda (relativa a la tabla).
function cursorInCell(tr, tablePos, rel) {
  const cell = tr.doc.nodeAt(tablePos + 1 + rel);
  if (cell) tr.setSelection(TextSelection.near(tr.doc.resolve(tablePos + 1 + rel + cell.nodeSize - 1), -1));
}

export function mergeCursor(editor) {
  const x = cursorRect(editor.state);
  if (!x) return { ok: false };
  const info = Sel.mergeInfo(new Set(Sel.rectKeys(x.R)), tableSpans(x.ctx.table, x.ctx.map));
  if (!info.canMerge) return { ok: false, reason: info.reason };
  const tr = editor.state.tr;
  const n = mergeRectTr(tr, x.ctx.tablePos, info.rect);
  if (!n) return { ok: false, reason: 'Elegí dos celdas o más' };
  const table = tr.doc.nodeAt(x.ctx.tablePos);
  const map = TableMap.get(table);
  cursorInCell(tr, x.ctx.tablePos, map.map[info.rect.top * map.width + info.rect.left]);
  editor.view.dispatch(tr);
  return { ok: true, count: n, rows: info.rect.bottom - info.rect.top + 1, cols: info.rect.right - info.rect.left + 1 };
}

export function splitCursor(editor) {
  const x = cursorRect(editor.state);
  if (!x) return { ok: false };
  const { ctx, R } = x;
  const rels = ctx.map.cellsInRect({ left: R.left, top: R.top, right: R.right + 1, bottom: R.bottom + 1 })
    .filter((rel) => isMergedCell(ctx.table.nodeAt(rel)));
  if (!rels.length) return { ok: false, reason: 'La celda no está combinada' };
  const tr = editor.state.tr;
  const n = splitCellsTr(tr, ctx.tablePos, rels);
  cursorInCell(tr, ctx.tablePos, Math.min(...rels));
  editor.view.dispatch(tr);
  return { ok: true, count: n };
}

// Extensiones del contenido (las mismas para mostrar versiones y exportar)
export function contentExtensions({ resolveImage, reminderIds } = {}) {
  return [
    StarterKit.configure({ heading: { levels: [1, 2] }, codeBlock: false, code: false, history: false }),
    Underline,
    TaskList,
    TaskItemConId.configure({ nested: true, reminderIds }),
    ImagenAparte.configure({ inline: false, allowBase64: true, resolve: resolveImage }),
    Link.configure({ autolink: true, linkOnPaste: true, openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }),
    // Tablas: en pantallas chicas cada columna mide al menos 64 px y la tabla se desplaza de costado.
    Tabla.configure({ resizable: true, cellMinWidth: CELL_MIN, lastColumnResizable: true, allowTableNodeSelection: false, HTMLAttributes: { class: 'nota-tabla' } }),
    Fila,
    CeldaEncabezado,
    Celda,
  ];
}

// Renglón final: si la nota termina en una tabla o una imagen, siempre queda un renglón vacío debajo
// para seguir escribiendo (en el celular no hay otra forma de poner el cursor después de la tabla).
const FIN_SIN_TEXTO = new Set(['table', 'image']);
export function needsTrailingParagraph(doc) {
  const last = doc.lastChild;
  return !!last && FIN_SIN_TEXTO.has(last.type.name);
}
const RenglonFinal = Extension.create({
  name: 'renglonFinal',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey('renglonFinal'),
      appendTransaction: (trs, _old, state) => {
        if (!trs.some((t) => t.docChanged)) return null;
        // Solo ante cambios hechos en este dispositivo: si lo agregaran todos a la vez, al fusionarse quedarían varios renglones.
        if (trs.some((t) => t.getMeta(ySyncPluginKey)?.isChangeOrigin)) return null;
        if (!needsTrailingParagraph(state.doc)) return null;
        return state.tr.insert(state.doc.content.size, state.schema.nodes.paragraph.create());
      },
    })];
  },
});

// Al principio no se deja un renglón fijo (separaría el título de la tabla y saldría en la vista previa):
// se crea al tocar entre el título y la tabla, o con Enter en el título.
export function needsLeadingParagraph(doc) {
  const first = doc.firstChild;
  return !!first && FIN_SIN_TEXTO.has(first.type.name);
}
export function writeAtStart(editor) {
  const st = editor.state;
  const tr = st.tr;
  if (needsLeadingParagraph(st.doc)) tr.insert(0, st.schema.nodes.paragraph.create());
  tr.setSelection(TextSelection.atStart(tr.doc)).scrollIntoView();
  editor.view.dispatch(tr);
  editor.view.focus();
}

// Tocar debajo del final de la nota: si termina en tabla o imagen, agrega el renglón y pone el cursor ahí.
export function writeAtEnd(editor) {
  const st = editor.state;
  const tr = st.tr;
  if (needsTrailingParagraph(st.doc)) tr.insert(st.doc.content.size, st.schema.nodes.paragraph.create());
  tr.setSelection(TextSelection.atEnd(tr.doc)).scrollIntoView();
  editor.view.dispatch(tr);
  editor.view.focus();
}

// Dictado por voz (v0.6.0): agrega el texto dictado en una sola transacción (un solo «Deshacer»).
// atEnd: en un renglón nuevo al final de la nota (o en el último, si está vacío); si no, donde está el cursor,
// con un espacio antes o después si hace falta y mayúscula al empezar un renglón o una oración.
export function insertDictation(editor, text, { atEnd = false } = {}) {
  let s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return false;
  const st = editor.state;
  const tr = st.tr;
  const para = st.schema.nodes.paragraph;
  if (atEnd) {
    const last = tr.doc.lastChild;
    if (!last || last.type !== para || last.content.size > 0) tr.insert(tr.doc.content.size, para.create());
    tr.setSelection(TextSelection.atEnd(tr.doc));
  } else if (!tr.selection.$from.parent.isTextblock || !(tr.selection instanceof TextSelection)) {
    // Imagen u otra cosa seleccionada: justo después.
    tr.setSelection(TextSelection.near(tr.doc.resolve(tr.selection.to)));
  }
  const { $from, $to, from, to } = tr.selection;
  if (!$from.parent.isTextblock) return false;
  const before = $from.parent.textBetween(0, $from.parentOffset, ' ', ' ');
  const after = $to.parent.textBetween($to.parentOffset, Math.min($to.parent.content.size, $to.parentOffset + 1), ' ', ' ');
  if (!before.trim() || /[.!?¡¿]\s*$/.test(before)) s = s.charAt(0).toLocaleUpperCase('es') + s.slice(1);
  if (before && !/\s$/.test(before)) s = ` ${s}`;
  if (after && !/^[\s.,;:!?)\]]/.test(after)) s = `${s} `;
  tr.insertText(s, from, to);
  tr.scrollIntoView();
  editor.view.dispatch(tr);
  return true;
}

/* ---------- Elegir texto con las manijas de Android (v0.7.7) ---------- */
// Chrome de Android saca las manijas de la selección (y la deja quieta, «a mitad de camino») apenas la página cambia la
// selección por su cuenta: para Chrome ya no la está eligiendo el dedo. ProseMirror lo hacía cada vez que una manija
// caía en un lugar que no es texto (al lado de una imagen, entre renglones de una lista o casilla, en el margen):
// la corría al texto más cercano y la volvía a escribir en la pantalla. En Android, con algo elegido, el extremo queda
// donde lo puso el dedo (aunque sea entre dos bloques); dentro de las tablas sigue mandando la extensión de tablas.
const ES_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
const enTabla = ($p) => { for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.spec.tableRole) return true; return false; };
// Con un cambio en la nota (p. ej. Negrita sobre lo elegido) pasa al texto más cercano sin achicarse (ProseMirror la
// dejaría en un cursor).
class SeleccionManijas extends TextSelection {
  map(doc, mapping) { return TextSelection.between(doc.resolve(mapping.map(this.anchor)), doc.resolve(mapping.map(this.head))); }
}
export function seleccionDeManijas($anchor, $head) {
  if ($anchor.pos === $head.pos) return null;
  if ($anchor.parent.inlineContent && $head.parent.inlineContent) return null;
  if (enTabla($anchor) || enTabla($head)) return null;
  return new SeleccionManijas($anchor, $head);
}
const SeleccionTactil = Extension.create({
  name: 'seleccionTactil',
  addProseMirrorPlugins() {
    if (!ES_ANDROID) return [];
    return [new Plugin({ key: new PluginKey('seleccionTactil'), props: { createSelectionBetween: (_view, $anchor, $head) => seleccionDeManijas($anchor, $head) } })];
  },
});

// El contenido vive en el documento Yjs de la nota (fusión de cambios entre dispositivos).
export function createEditor(element, { ydoc, onUpdate, onState, onCreate, reminderIds, resolveImage }) {
  return new Editor({
    element,
    extensions: [
      ...contentExtensions({ resolveImage, reminderIds }),
      Placeholder.configure({ placeholder: 'Escribí tu nota…' }),
      PegarTabulado,
      RenglonFinal,
      Tabulacion,
      SeleccionCeldas,
      SeleccionTactil,
      ModosNota,
      Collaboration.configure({ document: ydoc, field: 'default' }),
    ],
    editorProps: {
      // spellcheck, autocapitalize y autocorrect los pone ModosNota (cambian en el modo código).
      // scrollMargin/scrollThreshold los pone ModosNota (v0.7.3): margen abajo para que la barra de formato no tape el
      // cursor y, con «renglones sin cortar», a la izquierda el ancho de los números (que quedan fijos encima del texto).
    },
    // remote = el cambio llegó de otro dispositivo (no hace falta volver a guardar el resumen)
    onUpdate: ({ editor, transaction }) => onUpdate(editor, !!transaction.getMeta(ySyncPluginKey)?.isChangeOrigin),
    onCreate: ({ editor }) => onCreate?.(editor),
    onTransaction: ({ editor, transaction }) => onState(editor, transaction),
  });
}

/* ---------- Tabulación y casillas por renglón (v0.6.3) ---------- */
// Renglones que toca la selección: cada bloque de texto y, dentro de él, cada tramo separado por un salto de línea
// (Shift + Enter). Si la selección termina justo al principio de un renglón, ese renglón no cuenta (como en Notepad++).
export function selectedLines(doc, from, to) {
  const out = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    const start = pos + 1;
    let s = start;
    const segs = [];
    node.forEach((child, off) => {
      if (child.type.name === 'hardBreak') { segs.push([s, start + off, start + off]); s = start + off + 1; }
    });
    segs.push([s, pos + node.nodeSize - 1, null]);
    for (const [a, b, br] of segs) {
      if (b < from || a > to) continue;
      if (from < to && a === to && a > from) continue;
      out.push({ start: a, end: b, br, block: node, blockPos: pos });
    }
    return false;
  });
  return out;
}

// Tab: agrega una tabulación (en la PC). Con el cursor, donde está; con varios renglones elegidos (o parte de uno),
// al principio de cada renglón con texto. Las listas (sangría) y las tablas (celda siguiente) lo atienden antes.
// alInicio (botón ⇥, v0.7.1): también con el cursor, al principio del renglón. En el modo código YAML, 2 espacios.
export function indentLines(state, dispatch, alInicio = false) {
  const sel = state.selection;
  if (sel instanceof CellSelection || !sel.$from.parent.isTextblock) return false;
  const unit = unidadSangria(modosKey.getState(state)?.lang);
  const tr = state.tr;
  if (sel.empty && !alInicio) tr.insertText(unit);
  else {
    let lines = selectedLines(state.doc, sel.from, sel.to);
    if (lines.length > 1) lines = lines.filter((l) => l.end > l.start);
    for (const l of lines.reverse()) tr.insertText(unit, l.start);
  }
  dispatch?.(tr.scrollIntoView());
  return true;
}

// Shift + Tab: saca una tabulación (o hasta 4 espacios) del principio de cada renglón tocado.
export function outdentLines(state, dispatch) {
  const sel = state.selection;
  if (sel instanceof CellSelection || !sel.$from.parent.isTextblock) return false;
  const unit = unidadSangria(modosKey.getState(state)?.lang);
  const max = unit === '\t' ? 4 : unit.length;
  const tr = state.tr;
  for (const l of selectedLines(state.doc, sel.from, sel.to).reverse()) {
    const head = state.doc.textBetween(l.start, Math.min(l.end, l.start + max), '', '');
    const n = head.startsWith('\t') ? 1 : (head.match(/^ +/) || [''])[0].length;
    if (n) tr.delete(l.start, l.start + n);
  }
  if (tr.docChanged) dispatch?.(tr.scrollIntoView());
  return true;
}

const Tabulacion = Extension.create({
  name: 'tabulacion',
  priority: 10,  // después de las listas y las tablas
  addKeyboardShortcuts() {
    return {
      Tab: () => indentLines(this.editor.state, this.editor.view.dispatch),
      'Shift-Tab': () => outdentLines(this.editor.state, this.editor.view.dispatch),
    };
  },
});

const ancestor = ($p, names) => { for (let d = $p.depth; d > 0; d--) if (names.includes($p.node(d).type.name)) return $p.node(d).type.name; return null; };

// Botón «Casillas»: pone una casilla al principio de cada renglón tocado (el texto sigue a la derecha, en el mismo
// renglón). Con varios renglones elegidos, solo los que tienen texto; los renglones de un párrafo con saltos de línea
// se separan. Si todos ya son casillas, las saca. En listas con viñetas/numeradas, títulos o celdas elegidas: como antes.
export function toggleCasillas(editor) {
  const st = editor.state;
  const sel = st.selection;
  const plain = () => editor.chain().focus().toggleTaskList().run();
  if (sel instanceof CellSelection || !sel.$from.parent.isTextblock) return plain();
  let lines = selectedLines(st.doc, sel.from, sel.to);
  if (!lines.length) return plain();
  if (lines.length > 1) lines = lines.filter((l) => l.end > l.start);
  if (!lines.length) return plain();
  const where = (l) => ancestor(st.doc.resolve(l.start), ['taskItem', 'listItem']);
  if (lines.every((l) => where(l) === 'taskItem')) return plain();
  if (lines.some((l) => where(l) === 'listItem')) return plain();
  const para = st.schema.nodes.paragraph;
  const todo = lines.filter((l) => !where(l) && l.block.type === para);
  if (!todo.length) return plain();
  const tr = st.tr;
  // 1) Separar en párrafos los renglones con salto de línea (de atrás para adelante).
  const breaks = new Set();
  for (const l of todo) {
    const segs = selectedLines(st.doc, l.blockPos + 1, l.blockPos + l.block.nodeSize - 1);
    const i = segs.findIndex((x) => x.start === l.start);
    if (segs[i]?.br != null) breaks.add(segs[i].br);
    if (i > 0 && segs[i - 1].br != null) breaks.add(segs[i - 1].br);
  }
  for (const h of [...breaks].sort((a, b) => b - a)) { tr.delete(h, h + 1); tr.split(h); }
  // 2) Envolver cada párrafo en una casilla (de atrás para adelante).
  const paras = [...new Set(todo.map((l) => tr.doc.resolve(tr.mapping.map(l.start, 1)).before()))].sort((a, b) => b - a);
  const list = st.schema.nodes.taskList;
  for (const p of paras) {
    const range = tr.doc.resolve(p + 1).blockRange();
    const wrap = range && findWrapping(range, list);
    if (wrap) tr.wrap(range, wrap);
  }
  // 3) Unir listas de casillas que quedaron pegadas.
  const joins = [];
  const scan = (node, start) => node.forEach((child, off, i) => {
    if (i > 0 && child.type === list && node.child(i - 1).type === list) joins.push(start + off);
    if (!child.isTextblock && !child.isLeaf) scan(child, start + off + 1);
  });
  scan(tr.doc, 0);
  for (const j of joins.sort((a, b) => b - a)) tr.join(j);
  if (!tr.docChanged) return plain();
  editor.view.dispatch(tr.scrollIntoView());
  editor.view.focus();
  return true;
}

/* ---------- Numeración de renglones y modo código (v0.7.0) ---------- */
// Se prenden por nota desde main.js con setModos(editor, { lang, nros }). El contenido no cambia: el resaltado y los
// números son decoraciones (los otros dispositivos y las versiones viejas de la app ven el mismo texto de siempre).
export const modosKey = new PluginKey('modosNota');
const MAX_RESALTAR = 200000;  // caracteres; más allá no se resalta
const GRANDE = 30000;         // desde este tamaño, el resaltado espera a que se deje de escribir

// Texto para resaltar: cada bloque de texto es un renglón, y cada salto de línea (Shift + Enter) también; las tablas
// cortan y no se resaltan. pos[i] = posición en el documento del carácter i del texto. lineas[k] (v0.7.2, plegado y
// errores) = bloque del renglón k del texto ({ blk, size }), si es el último renglón de su bloque (ultima) y su número
// tal como lo muestra la numeración (nro: las tablas no cuentan).
function textoParaResaltar(doc) {
  let text = '';
  const pos = [];
  const lineas = [];
  let n = 0;
  doc.descendants((node, p) => {
    if (text.length > MAX_RESALTAR) return false;
    if (node.type.name === 'table') {
      text += '\n'; pos.push(p);
      lineas.push({ blk: p, size: node.nodeSize, ultima: true, nro: Math.max(1, n), tabla: true });
      return false;
    }
    if (!node.isTextblock) return true;
    lineas.push({ blk: p, size: node.nodeSize, ultima: false, nro: ++n });
    node.forEach((ch, off) => {
      const at = p + 1 + off;
      if (ch.isText) { text += ch.text; for (let i = 0; i < ch.text.length; i++) pos.push(at + i); }
      else if (ch.type.name === 'hardBreak') { text += '\n'; pos.push(at); lineas.push({ blk: p, size: node.nodeSize, ultima: false, nro: ++n }); }
      else { text += '￼'; pos.push(at); }
    });
    lineas[lineas.length - 1].ultima = true;
    text += '\n';
    pos.push(p + node.nodeSize - 1);
    return false;
  });
  return { text, pos, lineas };
}

// Numeración: cada bloque de texto fuera de las tablas (párrafo, título, renglón de una lista o de una casilla) es un
// renglón, como en Notepad++ con el ajuste de línea activado (un renglón largo que se corta en pantalla lleva un solo
// número). Un salto de línea (Shift + Enter) empieza un renglón nuevo. Las imágenes y las tablas no cuentan.
const nroWidget = (n) => () => {
  const s = document.createElement('span');
  s.className = 'nro-br';
  s.textContent = String(n);
  s.contentEditable = 'false';
  return s;
};
function numerar(doc, decos) {
  let n = 0;
  doc.descendants((node, p) => {
    if (node.type.name === 'table') return false;
    if (!node.isTextblock) return true;
    decos.push(Decoration.node(p, p + node.nodeSize, { 'data-nro': String(++n) }));
    node.forEach((ch, off) => {
      if (ch.type.name === 'hardBreak') {
        n++;
        decos.push(Decoration.widget(p + 1 + off + 1, nroWidget(n), { side: -1, key: `nro${n}`, ignoreSelection: true, marks: [] }));
      }
    });
    return false;
  });
  return n;
}

function calcularModos(doc, lang, nros) {
  const decos = [];
  const total = nros ? numerar(doc, decos) : 0;
  let info = null;
  if (lang) {
    const r = textoParaResaltar(doc);
    const text = r.text.length > MAX_RESALTAR ? r.text.slice(0, MAX_RESALTAR) : r.text;
    const toks = resaltar(text, lang);
    for (const [a, b, c] of toks) {
      const from = r.pos[a];
      const to = r.pos[b - 1] + 1;
      if (to > from) decos.push(Decoration.inline(from, to, { class: `tk-${c}` }));
    }
    // Lo usan el plegado y los errores (v0.7.2), sin volver a recorrer la nota.
    info = { doc, lang, text, pos: r.pos, lineas: r.lineas, toks, grande: r.text.length > MAX_RESALTAR };
  }
  return { lang, nros, total, deco: DecorationSet.create(doc, decos), pend: false, info };
}

const enCodigo = (state) => !!modosKey.getState(state)?.lang;

// Enter en el modo código: el renglón nuevo empieza con la sangría del actual (y una más si el renglón abre un bloque:
// «{», «(», «[», «:» en Python, una etiqueta en HTML). En listas, casillas y tablas, Enter hace lo de siempre.
function enterConSangria(editor) {
  const { state, view } = editor;
  const st = modosKey.getState(state);
  if (!st?.lang) return false;
  const sel = state.selection;
  if (!(sel instanceof TextSelection) || sel.$from.parent.type.name !== 'paragraph' || sel.$from.parent !== sel.$to.parent) return false;
  if (ancestor(sel.$from, ['listItem', 'taskItem', 'tableCell', 'tableHeader'])) return false;
  const $f = sel.$from;
  const antes = $f.parent.textBetween(0, $f.parentOffset, '\n', '\n');
  const sangria = sangriaSiguiente(antes.slice(antes.lastIndexOf('\n') + 1), st.lang);
  if (!sangria) return false;
  const tr = state.tr;
  if (!sel.empty) tr.delete(sel.from, sel.to);
  tr.split(tr.mapping.map(sel.from));
  tr.insertText(sangria);
  view.dispatch(tr.scrollIntoView());
  return true;
}

// Las reglas de escritura de Tiptap («# » → título, «- » → lista, «**x**» → negrita…) molestan al escribir código
// (un comentario de Python se volvería título). En el modo código se saltean; al copiar, los renglones van separados
// por un solo salto de línea (no por un renglón vacío, como en el texto común).
function adaptarPlugins(editor) {
  for (const p of editor.state.plugins) {
    const props = p.props;
    if (props.__modos) continue;
    if (p.spec.isInputRules) {
      props.__modos = true;
      const { handleTextInput, handleKeyDown, handleDOMEvents } = props;
      if (handleTextInput) props.handleTextInput = (view, ...a) => (enCodigo(view.state) ? false : handleTextInput(view, ...a));
      if (handleKeyDown) props.handleKeyDown = (view, ...a) => (enCodigo(view.state) ? false : handleKeyDown(view, ...a));
      const ce = handleDOMEvents?.compositionend;
      if (ce) props.handleDOMEvents = { ...handleDOMEvents, compositionend: (view, ...a) => (enCodigo(view.state) ? false : ce(view, ...a)) };
    } else if (typeof p.key === 'string' && p.key.startsWith('clipboardTextSerializer$') && props.clipboardTextSerializer) {
      props.__modos = true;
      const orig = props.clipboardTextSerializer;
      props.clipboardTextSerializer = (slice, view) => {
        const celdas = cellSelectionText(view?.state || editor.state); // v0.8.3: varias celdas → tabulaciones
        if (celdas != null) return celdas;
        if (!enCodigo(editor.state)) return orig(slice, view);
        const { ranges } = editor.state.selection;
        const from = Math.min(...ranges.map((r) => r.$from.pos));
        const to = Math.max(...ranges.map((r) => r.$to.pos));
        // v0.7.4: en el modo «Texto de WhatsApp» sale como texto de WhatsApp (lo escrito con marcas queda igual; la
        // negrita, cursiva o tachado de ANote que hubiera quedado, las listas y los títulos pasan a marcas).
        if (esWhatsApp(modosKey.getState(editor.state)?.lang)) return aWhatsApp(editor.state.doc.slice(from, to).content);
        return editor.state.doc.textBetween(from, to, '\n', (leaf) => (leaf.type.name === 'hardBreak' ? '\n' : ''));
      };
    }
  }
}

/* ---------- Modo código: plegado de bloques y errores de sintaxis (v0.7.2) ---------- */
// Las dos cosas son solo de la pantalla (decoraciones): la nota no cambia, no se sincroniza y al cerrarla se despliega
// todo. Las regiones y los errores los calcula src/analisis-codigo.js sobre el mismo texto que el resaltado.
export const plegadoKey = new PluginKey('plegado');
export const erroresKey = new PluginKey('errores');
const PLEG_VACIO = { lang: '', info: null, regiones: [], plegadas: [], deco: DecorationSet.empty };

// Regiones del texto → regiones del documento: { blk (bloque que abre), size, from/to (lo que se oculta), n renglones }.
// Solo se pliega desde el último renglón de un bloque hasta el último renglón de otro (un bloque con saltos de línea no
// se puede ocultar por partes).
function armarRegiones(info) {
  if (!info || info.grande) return [];
  const { lineas, text } = info;
  const starts = inicios(text);
  const out = [];
  const vistas = new Map();
  for (const [a, b] of regionesPlegado(text, info.lang, info.toks)) {
    const la = lineas[a]; const lb = lineas[b]; const l1 = lineas[a + 1];
    if (!la || !lb || !l1 || !la.ultima || !lb.ultima || la.tabla) continue;
    // clave = texto del renglón que abre + cuántos iguales hay antes: con ella el pliegue sobrevive a los cambios que
    // reemplazan toda la nota (los que llegan de otro equipo y Deshacer, por Yjs).
    const t = text.slice(starts[a], (starts[a + 1] || text.length + 1) - 1).trim();
    const k = vistas.get(t) || 0;
    vistas.set(t, k + 1);
    out.push({ blk: la.blk, size: la.size, from: l1.blk, to: lb.blk + lb.size, n: b - a, clave: `${t}\u0000${k}` });
  }
  return out;
}

// La flecha y la marca «⋯» son widgets dentro del renglón (no decoraciones del bloque): ProseMirror guarda las
// decoraciones de los bloques de primer nivel en una sola lista que recorre entera por cada renglón al redibujar, y con
// miles de flechas cada letra tardaba ~100 ms en una nota de 7500 renglones. Los widgets quedan dentro de cada renglón.
function widgetPliegue(clase, cerrada, n) {
  return (view, getPos) => {
    const s = document.createElement('span');
    s.className = clase;
    s.contentEditable = 'false';
    if (clase === 'pleg-flecha') s.dataset.pleg = cerrada ? 'cerrado' : 'abierto';
    s.title = cerrada ? `${n} ${n === 1 ? 'renglón oculto' : 'renglones ocultos'}: tocá para mostrar` : 'Plegar este bloque';
    s.addEventListener('mousedown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const pos = getPos();
      if (typeof pos !== 'number') return;
      const $p = view.state.doc.resolve(pos);
      alternarPliegue(view, $p.before($p.depth));
    });
    return s;
  };
}

function decoPliegues(doc, regiones, plegadas) {
  const decos = [];
  const ocultos = new Set();
  const plegada = new Set(plegadas.map((p) => p.blk));
  for (const r of regiones) {
    const cerrada = plegada.has(r.blk);
    // Al final del renglón (al principio, Chrome se confunde con el cursor: Inicio y Retroceso dejaban de andar).
    decos.push(Decoration.widget(r.blk + r.size - 1, widgetPliegue('pleg-flecha', cerrada, r.n), { side: 1, key: cerrada ? `flc${r.n}` : 'fla', ignoreSelection: true, marks: [] }));
    if (!cerrada) continue;
    decos.push(Decoration.widget(r.blk + r.size - 1, widgetPliegue('pleg-pill', true, r.n), { side: 2, key: `plp${r.n}`, ignoreSelection: true, marks: [] }));
    doc.nodesBetween(r.from, r.to, (node, p) => {
      if (p < r.from) return true;
      if (node.isTextblock || node.type.name === 'table' || node.type.name === 'image') {
        if (!ocultos.has(p)) { ocultos.add(p); decos.push(Decoration.node(p, p + node.nodeSize, { class: 'pleg-oculto' })); }
        return false;
      }
      return true;
    });
  }
  return DecorationSet.create(doc, decos);
}

function pluginPlegado() {
  return new Plugin({
    key: plegadoKey,
    state: {
      init: () => PLEG_VACIO,
      apply: (tr, v, _old, state) => {
        const m = modosKey.getState(state);
        if (!m?.lang) return v.lang || v.regiones.length ? PLEG_VACIO : v;
        const meta = tr.getMeta(plegadoKey);
        let { plegadas, regiones } = v;
        const fresco = m.info && m.info !== v.info;
        if (m.lang !== v.lang) plegadas = [];
        else if (tr.docChanged) plegadas = plegadas.map((p) => ({ ...p, blk: tr.mapping.map(p.blk, 1) }));
        if (fresco) regiones = armarRegiones(m.info);
        else if (tr.docChanged) {
          regiones = regiones.map((r) => ({ ...r, blk: tr.mapping.map(r.blk, 1), from: tr.mapping.map(r.from, 1), to: tr.mapping.map(r.to, -1) }))
            .filter((r) => r.to > r.from);
        }
        const de = (r) => ({ blk: r.blk, clave: r.clave });
        if (meta?.alternar != null) {
          const r = regiones.find((x) => x.blk === meta.alternar);
          if (plegadas.some((p) => p.blk === meta.alternar)) plegadas = plegadas.filter((p) => p.blk !== meta.alternar);
          else if (r) plegadas = plegadas.concat(de(r));
        }
        if (meta?.todo) plegadas = regiones.map(de);
        if (meta?.nada) plegadas = [];
        const porBlk = plegadas.length ? new Map(regiones.map((r) => [r.blk, r])) : null;
        if ((fresco || meta) && plegadas.length) {
          const porClave = new Map(regiones.map((r) => [r.clave, r]));
          const usadas = new Set();
          plegadas = plegadas.map((p) => { const r = porBlk.get(p.blk); return (r && r.clave === p.clave ? r : null) || porClave.get(p.clave) || r; })
            .filter((r) => r && !usadas.has(r.blk) && usadas.add(r.blk)).map(de);
        }
        // El cursor entró en algo oculto (buscar, ir a un error, Deshacer…): se despliega.
        if (!meta && plegadas.length && (tr.selectionSet || tr.docChanged)) {
          const { from, to } = state.selection;
          const dentro = (r) => (from > r.from && from < r.to) || (to > r.from && to < r.to);
          plegadas = plegadas.filter((p) => { const r = porBlk.get(p.blk); return !r || !dentro(r); });
        }
        const cambio = fresco || meta || plegadas.length !== v.plegadas.length || plegadas.some((p, i) => p.blk !== v.plegadas[i].blk);
        const deco = cambio || m.lang !== v.lang ? decoPliegues(state.doc, regiones, plegadas)
          : tr.docChanged ? v.deco.map(tr.mapping, tr.doc) : v.deco;
        return { lang: m.lang, info: m.info, regiones, plegadas, deco };
      },
    },
    props: { decorations: (state) => plegadoKey.getState(state)?.deco },
  });
}

// Pliega o despliega el bloque que abre en blk. Si el cursor queda adentro de lo que se oculta, pasa al final del renglón
// que abre (si no, se volvería a desplegar solo).
function alternarPliegue(view, blk) {
  const st = plegadoKey.getState(view.state);
  const r = st?.regiones.find((x) => x.blk === blk);
  if (!r) return;
  const tr = view.state.tr.setMeta(plegadoKey, { alternar: blk }).setMeta('addToHistory', false);
  const { from, to } = view.state.selection;
  if (!st.plegadas.some((p) => p.blk === blk) && ((from > r.from && from < r.to) || (to > r.from && to < r.to))) {
    tr.setSelection(TextSelection.create(tr.doc, r.blk + r.size - 1));
  }
  view.dispatch(tr);
}

// «Plegar todo» / «Desplegar todo» (menú del modo código).
export function plegar(editor, todo) {
  if (!editor || editor.isDestroyed) return;
  const { view } = editor;
  const st = plegadoKey.getState(view.state);
  if (!st) return;
  const tr = view.state.tr.setMeta(plegadoKey, todo ? { todo: true } : { nada: true }).setMeta('addToHistory', false);
  if (todo) {
    const { from } = view.state.selection;
    const fuera = st.regiones.filter((r) => from > r.from && from < r.to).sort((a, b) => a.blk - b.blk)[0];
    if (fuera) tr.setSelection(TextSelection.create(tr.doc, fuera.blk + fuera.size - 1));
  }
  view.dispatch(tr);
}
export const pliegueDe = (editor) => {
  const st = editor && !editor.isDestroyed && plegadoKey.getState(editor.state);
  return { regiones: st?.regiones.length || 0, plegadas: st?.plegadas.length || 0 };
};

// Errores: se calculan al abrir la nota o cambiar el lenguaje, y al dejar de escribir (0,8 s), no a cada letra (el código
// a medio escribir siempre tiene «errores»). Mientras tanto, las marcas se corren con el texto.
const ERR_VACIO = { lang: '', on: true, lista: [], deco: DecorationSet.empty, pend: false };
const ESPERA_ERRORES = 800;

function calcularErrores(doc, lang, on, m) {
  const info = m?.info && m.info.doc === doc ? m.info : (() => {
    const r = textoParaResaltar(doc);
    const text = r.text.length > MAX_RESALTAR ? r.text.slice(0, MAX_RESALTAR) : r.text;
    return { text, pos: r.pos, lineas: r.lineas, toks: resaltar(text, lang), grande: r.text.length > MAX_RESALTAR };
  })();
  if (info.grande) return { lang, on, lista: [], deco: DecorationSet.empty, pend: false, grande: true };
  const { text, pos, lineas } = info;
  const starts = inicios(text);
  const nroDe = (off) => lineas[renglonDe(starts, off)]?.nro || 1;
  const lista = [];
  const decos = [];
  const marcados = new Set();
  for (const e of buscarErrores(text, lang, info.toks)) {
    let { a, b } = e;
    while (a > 0 && text[a] === '\n') a--;      // un error en el fin de renglón se marca en su último carácter
    if (b <= a) b = a + 1;
    while (b - 1 > a && text[b - 1] === '\n') b--;
    const from = pos[a]; const to = pos[b - 1] + (text[b - 1] === '\n' ? 0 : 1);
    if (from == null || to == null) continue;
    const msg = e.msg.replace('{r}', e.ref != null ? String(nroDe(e.ref)) : '?');
    const nro = nroDe(a);
    lista.push({ from, to: Math.max(to, from + 1), msg, nro });
    if (to > from) decos.push(Decoration.inline(from, to, { class: 'err-marca', title: msg }));
    const l = lineas[renglonDe(starts, a)];
    if (l && !l.tabla && !marcados.has(l.blk)) { marcados.add(l.blk); decos.push(Decoration.node(l.blk, l.blk + l.size, { class: 'con-error' })); }
  }
  return { lang, on, lista, deco: DecorationSet.create(doc, decos), pend: false };
}

function pluginErrores() {
  return new Plugin({
    key: erroresKey,
    state: {
      init: () => ERR_VACIO,
      apply: (tr, v, _old, state) => {
        const m = modosKey.getState(state);
        const mm = tr.getMeta(modosKey);
        const me = tr.getMeta(erroresKey);
        const on = mm && 'errores' in mm ? !!mm.errores : v.on;
        const lang = m?.lang || '';
        if (!lang || !on) return v.lista.length || v.pend || v.lang !== lang || v.on !== on ? { ...ERR_VACIO, lang, on } : v;
        if (lang !== v.lang || on !== v.on || me?.calcular || (mm && 'lang' in mm)) return calcularErrores(state.doc, lang, on, m);
        if (tr.docChanged) {
          const lista = v.lista.map((e) => ({ ...e, from: tr.mapping.map(e.from, 1), to: tr.mapping.map(e.to, -1) })).filter((e) => e.to > e.from);
          return { ...v, lista, deco: v.deco.map(tr.mapping, tr.doc), pend: true };
        }
        return v;
      },
    },
    view: () => {
      let timer = 0;
      const programar = (view) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (view.isDestroyed) return;
          if (view.composing) { programar(view); return; }
          if (erroresKey.getState(view.state)?.pend) view.dispatch(view.state.tr.setMeta(erroresKey, { calcular: true }).setMeta('addToHistory', false));
        }, ESPERA_ERRORES);
      };
      return {
        update: (view, prev) => { if (prev.doc !== view.state.doc && erroresKey.getState(view.state)?.pend) programar(view); },
        destroy: () => clearTimeout(timer),
      };
    },
    props: { decorations: (state) => erroresKey.getState(state)?.deco },
  });
}

// Lista de errores para el aviso «N errores» (main.js): [{ from, to, msg, nro }], si está activado y si la nota es enorme.
export const erroresDe = (editor) => {
  const st = editor && !editor.isDestroyed && erroresKey.getState(editor.state);
  return { on: st ? st.on : true, lista: st?.lista || [], grande: !!st?.grande, lang: st?.lang || '' };
};
// Lleva el cursor al error i (si está plegado, se despliega solo).
export function irAError(editor, i) {
  const e = erroresDe(editor).lista[i];
  if (!e) return;
  const { view } = editor;
  const at = Math.min(e.from, view.state.doc.content.size);
  view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at))).scrollIntoView());
  view.focus();
}

/* ---------- Renglones sin cortar (v0.7.3) ---------- */
// Con la numeración, cada renglón puede ir en una sola línea aunque sea más ancho que la pantalla: se desliza hacia los
// costados. El que se desliza es el contenedor del editor (#editor); la nota (.ProseMirror) toma el ancho del renglón más
// largo, así todos los renglones miden lo mismo y los números (position: sticky) quedan fijos a la izquierda en todos.
// Lo que no puede ser sticky (números dentro de listas, la línea separadora, las flechas de plegar) usa la variable CSS
// --sx (cuánto se deslizó), que se pone en #editor; la clase «desplazado» marca que no se está al principio.
function desplazamientoLateral(view) {
  let on = false; let raf = 0;
  const cont = () => view.dom.parentElement;
  const alDeslizar = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const el = cont();
      if (!el || !on) return;
      const x = el.scrollLeft;
      el.style.setProperty('--sx', `${x}px`);
      el.classList.toggle('desplazado', x > 1);
    });
  };
  const apagar = (el) => {
    el.removeEventListener('scroll', alDeslizar);
    el.classList.remove('pm-scroll-h', 'desplazado');
    el.style.removeProperty('--sx');
    el.style.removeProperty('--pad0');
    el.style.removeProperty('scroll-padding-left');
    el.scrollLeft = 0;
  };
  return {
    update() {
      const m = modosKey.getState(view.state);
      const quiere = !!(m?.nros && m.sinCortar);
      const el = cont();
      if (!el || quiere === on) return;
      on = quiere;
      if (on) {
        // El relleno izquierdo del contenedor pasa a la columna de los números (--pad0): si no, el texto que se desliza
        // se vería en esa franja, a la izquierda de los números.
        el.style.setProperty('--pad0', getComputedStyle(el).paddingLeft || '0px');  // antes de la clase (que lo pone en 0)
        el.classList.add('pm-scroll-h');
        el.addEventListener('scroll', alDeslizar, { passive: true });
        el.style.setProperty('scroll-padding-left', `${parseFloat(getComputedStyle(view.dom).paddingLeft) || 0}px`);
        alDeslizar();
      } else apagar(el);
    },
    destroy() { cancelAnimationFrame(raf); const el = cont(); if (el && on) apagar(el); },
  };
}

// Márgenes para llevar el cursor a la vista: abajo, la barra de formato; con «renglones sin cortar», a la izquierda el
// ancho de los números (si no, el cursor quedaría tapado por ellos) y un poco a la derecha. ProseMirror copia las props
// de un plugin al crearlo: por eso se definen después, con un getter.
function margenesDeScroll(plugin, ref) {
  const margen = () => {
    const v = ref.view;
    const m = v && modosKey.getState(v.state);
    const izq = m?.nros && m.sinCortar ? (parseFloat(getComputedStyle(v.dom).paddingLeft) || 0) + 8 : 0;
    return { top: 24, bottom: 120, left: izq, right: izq ? 24 : 0 };
  };
  Object.defineProperty(plugin.props, 'scrollMargin', { get: margen, enumerable: true });
  Object.defineProperty(plugin.props, 'scrollThreshold', { get: margen, enumerable: true });
}

const ModosNota = Extension.create({
  name: 'modosNota',
  priority: 1000,  // antes que las listas, las tablas y el Enter común
  addProseMirrorPlugins() {
    const ref = { view: null, timer: 0 };
    const programar = () => {
      clearTimeout(ref.timer);
      const v = ref.view;
      if (!v) return;
      ref.timer = setTimeout(() => {
        const w = ref.view;
        if (!w || w.isDestroyed || w.composing || !modosKey.getState(w.state)?.pend) return;
        w.dispatch(w.state.tr.setMeta(modosKey, {}).setMeta('addToHistory', false));
      }, v.state.doc.content.size > GRANDE ? 300 : 30);
    };
    const plugin = new Plugin({
      key: modosKey,
      state: {
        init: () => ({ lang: '', nros: false, sinCortar: false, total: 0, deco: DecorationSet.empty, pend: false, info: null }),
        apply: (tr, v, _old, state) => {
          const meta = tr.getMeta(modosKey);
          if (!meta && !tr.docChanged) return v;
          // v0.7.3: «renglones sin cortar» (solo con la numeración) no cambia las decoraciones.
          const sinCortar = meta && 'sinCortar' in meta ? !!meta.sinCortar : v.sinCortar;
          // (ojo: la meta vacía {} es la que recalcula el resaltado diferido; esa no se corta acá)
          if (meta && ('errores' in meta || 'sinCortar' in meta) && !('lang' in meta) && !('nros' in meta) && !tr.docChanged) return sinCortar === v.sinCortar ? v : { ...v, sinCortar };
          let { lang, nros } = v;
          if (meta && 'lang' in meta) lang = meta.lang || '';
          if (meta && 'nros' in meta) nros = !!meta.nros;
          if (!lang && !nros) return { lang, nros, sinCortar, total: 0, deco: DecorationSet.empty, pend: false, info: null };
          // Mientras el teclado está componiendo una palabra (Android) o en notas muy largas, el resaltado se corre
          // con el texto y se vuelve a calcular al terminar (cambiarlo en medio de la composición confunde al teclado).
          if (!meta && lang && (ref.view?.composing || state.doc.content.size > GRANDE)) {
            return { ...v, deco: v.deco.map(tr.mapping, tr.doc), pend: true };
          }
          return { ...calcularModos(state.doc, lang, nros), sinCortar };
        },
      },
      view: (view) => {
        ref.view = view;
        const lateral = desplazamientoLateral(view);
        return {
          update: (v) => { if (modosKey.getState(v.state)?.pend) programar(); lateral.update(); },
          destroy: () => { clearTimeout(ref.timer); ref.view = null; lateral.destroy(); },
        };
      },
      props: {
        decorations: (state) => modosKey.getState(state)?.deco,
        attributes: (state) => {
          const m = modosKey.getState(state) || {};
          // v0.7.4: el modo «Texto de WhatsApp» es texto común (letra normal, con corrector) con las marcas a la vista.
          const a = m.lang && !esWhatsApp(m.lang)
            ? { spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', translate: 'no', class: `modo-codigo lang-${m.lang}` }
            : { spellcheck: correctorActivo() ? 'true' : 'false', autocapitalize: 'sentences', autocorrect: 'on', ...(m.lang ? { class: 'modo-wa lang-whatsapp' } : {}) };
          if (m.nros) {
            a.class = `${a.class || ''} con-nros${m.sinCortar ? ' sin-cortar' : ''}`.trim();
            a.style = `--nro-dig:${Math.max(2, String(m.total || 1).length)}`;
          }
          return a;
        },
        handleDOMEvents: {
          compositionend: (view) => { if (modosKey.getState(view.state)?.pend) programar(); return false; },
        },
        // Pegar en el modo código: como texto, un renglón por línea (con los renglones vacíos y las tabulaciones).
        handlePaste: (view, event, slice) => {
          if (!enCodigo(view.state)) return false;
          let text = event.clipboardData?.getData('text/plain');
          // v0.7.4: en el modo «Texto de WhatsApp», lo copiado con formato (de otra nota, una página o WhatsApp Web)
          // entra con las marcas de WhatsApp (*negrita*, _cursiva_, ~tachado~, listas); el texto común, tal cual.
          if (esWhatsApp(modosKey.getState(view.state)?.lang) && slice?.content?.size && event.clipboardData?.getData('text/html')) {
            const wa = aWhatsApp(slice.content);
            if (wa) text = wa;
          }
          if (!text) return false;
          const sel = view.state.selection;
          if (sel instanceof CellSelection || ancestor(sel.$from, ['tableCell', 'tableHeader'])) return false;
          const { schema } = view.state;
          const lines = text.replace(/\r\n?/g, '\n').split('\n');
          const nodes = lines.map((l) => schema.nodes.paragraph.create(null, l ? schema.text(l) : null));
          view.dispatch(view.state.tr.replaceSelection(new Slice(Fragment.from(nodes), 1, 1)).scrollIntoView());
          return true;
        },
      },
    });
    margenesDeScroll(plugin, ref);
    return [plugin, pluginPlegado(), pluginErrores(), pluginRenglonWhatsApp()];
  },
  addKeyboardShortcuts() {
    return { Enter: () => enterConSangria(this.editor) };
  },
  onCreate() { adaptarPlugins(this.editor); },
});

// Modo «Texto de WhatsApp» (v0.7.4): las marcas (*, _, ~, ```, `, «> ») se esconden como en WhatsApp, salvo en los
// renglones donde está el cursor (o lo elegido), para poder editarlas. Una sola clase en esos renglones (wa-cur); el
// CSS hace el resto. Sin cursor (nota de solo lectura) se ve todo como en WhatsApp.
// v0.7.6: con algo elegido (arrastrando las manijas en el celular, el mouse o Shift + flechas) los renglones con las
// marcas a la vista quedan como estaban con el cursor: si cambiaran al pasar por cada renglón, sus marcas aparecerían
// y el texto se correría debajo del dedo (la selección saltaba). Se recalculan al volver a quedar solo el cursor.
const renglonWaKey = new PluginKey('renglonWhatsApp');
function pluginRenglonWhatsApp() {
  let ver = null;
  return new Plugin({
    key: renglonWaKey,
    state: {
      init: (_c, state) => ({ from: state.selection.from, to: state.selection.to }),
      apply: (tr, v, _old, state) => {
        const sel = state.selection;
        if (sel.empty) return v.from === sel.from && v.to === sel.to ? v : { from: sel.from, to: sel.to };
        if (!tr.docChanged) return v;
        const max = state.doc.content.size;
        return { from: Math.min(max, tr.mapping.map(v.from, -1)), to: Math.min(max, tr.mapping.map(v.to, 1)) };
      },
    },
    props: {
      decorations(state) {
        if (!esWhatsApp(modosKey.getState(state)?.lang) || !ver?.editable) return null;
        const { from, to } = renglonWaKey.getState(state);
        const decos = [];
        state.doc.nodesBetween(from, to, (node, pos) => {
          if (decos.length > 300) return false;
          if (!node.isTextblock) return true;
          decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'wa-cur' }));
          return false;
        });
        return decos.length ? DecorationSet.create(state.doc, decos) : null;
      },
    },
    view(v) { ver = v; return { destroy: () => { ver = null; } }; },
  });
}

/* ---------- Copiar formato (pincel, v0.7.4) ---------- */
// Toma el formato de donde está el cursor (o del principio de lo elegido): negrita, cursiva, subrayado y tachado, y si
// es un título o un párrafo. Se aplica a lo elegido (o a la palabra del cursor): saca esas marcas y pone las copiadas;
// si lo elegido ocupa renglones enteros, también el tipo de renglón (título/párrafo).
export const MARCAS_FORMATO = ['bold', 'italic', 'underline', 'strike'];
export function capturarFormato(editor) {
  const { state } = editor;
  const sel = state.selection;
  let marks = sel.empty ? (state.storedMarks || sel.$from.marks()) : null;
  if (!marks) {
    marks = [];
    state.doc.nodesBetween(sel.from, sel.to, (n) => { if (!marks.length && n.isText) marks = n.marks; return !marks.length; });
    if (!marks.length) marks = sel.$from.marks();
  }
  const blk = sel.$from.parent;
  return {
    marks: marks.map((m) => m.type.name).filter((n) => MARCAS_FORMATO.includes(n)),
    bloque: blk.type.name === 'heading' ? { tipo: 'heading', nivel: blk.attrs.level } : blk.type.name === 'paragraph' ? { tipo: 'paragraph' } : null,
  };
}
// Palabra alrededor de una posición (para aplicar el formato con un toque, como en Word).
export function palabraEn(doc, pos) {
  const $p = doc.resolve(pos);
  if (!$p.parent.isTextblock) return null;
  const t = $p.parent.textBetween(0, $p.parent.content.size, '\n', '￼');
  let a = $p.parentOffset; let b = a;
  const letra = /[\p{L}\p{N}_'’-]/u;
  while (a > 0 && letra.test(t[a - 1])) a--;
  while (b < t.length && letra.test(t[b])) b++;
  return b > a ? { from: $p.start() + a, to: $p.start() + b } : null;
}
export function aplicarFormato(editor, fmt, rango = null) {
  const { state } = editor;
  const { schema } = state;
  const sel = state.selection;
  let rangos = rango ? [rango] : sel.ranges.map((r) => ({ from: r.$from.pos, to: r.$to.pos })).filter((r) => r.to > r.from);
  if (!rangos.length) { const w = palabraEn(state.doc, sel.from); if (!w) return false; rangos = [w]; }
  const tr = state.tr;
  for (const { from, to } of rangos) {
    for (const n of MARCAS_FORMATO) if (schema.marks[n]) tr.removeMark(from, to, schema.marks[n]);
    for (const n of fmt.marks) if (schema.marks[n]) tr.addMark(from, to, schema.marks[n].create());
  }
  // Tipo de renglón: solo si lo elegido abarca renglones enteros (de punta a punta) y no son de una lista ni una celda.
  if (fmt.bloque && !rango && rangos.length === 1) {
    const { from, to } = rangos[0];
    const $a = tr.doc.resolve(from); const $b = tr.doc.resolve(to);
    if ($a.parentOffset === 0 && $b.parentOffset === $b.parent.content.size) {
      const tipo = fmt.bloque.tipo === 'heading' ? schema.nodes.heading : schema.nodes.paragraph;
      const attrs = fmt.bloque.tipo === 'heading' ? { level: fmt.bloque.nivel } : null;
      let ok = true;
      tr.doc.nodesBetween(from, to, (n, p) => {
        if (!n.isTextblock) return true;
        const $n = tr.doc.resolve(p);
        if (!['paragraph', 'heading'].includes(n.type.name) || ancestor($n, ['listItem', 'taskItem', 'tableCell', 'tableHeader'])) ok = false;
        return false;
      });
      if (ok) try { tr.setBlockType(from, to, tipo, attrs); } catch { /* no se puede ahí: solo las marcas */ }
    }
  }
  if (!tr.docChanged) return true;
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

export function setModos(editor, patch) {
  if (!editor || editor.isDestroyed) return;
  adaptarPlugins(editor);
  editor.view.dispatch(editor.state.tr.setMeta(modosKey, patch).setMeta('addToHistory', false));
}
export const modosDe = (editor) => (editor && !editor.isDestroyed && modosKey.getState(editor.state)) || { lang: '', nros: false, sinCortar: false, total: 0 };

// Botones ⇤ / ⇥ de la barra (v0.7.1, siempre visibles): en una lista (viñetas, numerada o casillas) bajan o suben el
// renglón de nivel, como Tab y Shift + Tab (⇤ en el primer nivel saca la viñeta). Si no se puede (el primer renglón de
// una lista no se puede anidar) o fuera de una lista, agregan o sacan una tabulación al principio de cada renglón.
function sangrar(editor, dir) {
  editor.view.focus();
  const item = ancestor(editor.state.selection.$from, ['taskItem', 'listItem']);
  if (item && (dir > 0 ? editor.commands.sinkListItem(item) : editor.commands.liftListItem(item))) return true;
  return dir > 0 ? indentLines(editor.state, editor.view.dispatch, true) : outdentLines(editor.state, editor.view.dispatch);
}

// Comandos de la barra de formato.
export function runCommand(editor, cmd) {
  // v0.7.4: en el modo «Texto de WhatsApp», Negrita y Cursiva ponen o sacan las marcas * y _ (las de WhatsApp).
  const waSigno = { bold: '*', italic: '_', strike: '~' }[cmd];
  if (waSigno && esWhatsApp(modosDe(editor).lang)) {
    editor.view.focus();
    const tr = envolverWhatsApp(editor.state, waSigno, TextSelection);
    if (tr) editor.view.dispatch(tr.scrollIntoView());
    return !!tr;
  }
  const c = editor.chain().focus();
  switch (cmd) {
    case 'undo': return c.undo().run();
    case 'redo': return c.redo().run();
    case 'bold': return c.toggleBold().run();
    case 'italic': return c.toggleItalic().run();
    case 'underline': return c.toggleUnderline().run();
    case 'bulletList': return c.toggleBulletList().run();
    case 'orderedList': return c.toggleOrderedList().run();
    case 'taskList': return toggleCasillas(editor);
    case 'indent': return sangrar(editor, 1);
    case 'outdent': return sangrar(editor, -1);
    case 'heading': {
      // Ciclo: párrafo → Título 1 → Título 2 → párrafo
      if (editor.isActive('heading', { level: 1 })) return c.setHeading({ level: 2 }).run();
      if (editor.isActive('heading', { level: 2 })) return c.setParagraph().run();
      return c.setHeading({ level: 1 }).run();
    }
    default: return false;
  }
}

export function isActive(editor, cmd) {
  if (cmd === 'heading') return editor.isActive('heading');
  if (cmd === 'table') return editor.isActive('table');
  if (['bold', 'italic', 'underline', 'bulletList', 'orderedList', 'taskList'].includes(cmd)) return editor.isActive(cmd);
  return false;
}

// Datos derivados para la lista: vista previa, casillas y miniatura.
export function summarize(json, text) {
  let done = 0; let total = 0; let thumb = null; let tables = 0;
  const walk = (node) => {
    if (node.type === 'taskItem') { total++; if (node.attrs?.checked) done++; }
    if (node.type === 'table') tables++;
    if (node.type === 'image' && !thumb && !isAudioSrc(node.attrs?.src)) thumb = node.attrs?.src || null;
    node.content?.forEach(walk);
  };
  walk(json);
  return { preview: text.trim().slice(0, 500), text: text.trim().slice(0, 20000), checks: { done, total }, thumb, tables };
}

// Reduce la foto (máx. 1280 px, WebP) para que pese poco: pensado para guardarla luego en Firestore.
export async function compressImage(file, max = 1280, quality = 0.8) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  let url = canvas.toDataURL('image/webp', quality);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality);
  const kb = Math.round((url.length * 3) / 4 / 1024);
  return { url, kb };
}

// Miniatura chica para la lista (la imagen completa queda dentro de la nota).
const thumbCache = new Map();
export async function makeThumb(src, max = 320, quality = 0.6) {
  if (!src) return null;
  const key = `${src.length}:${src.slice(-64)}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  try {
    const img = new window.Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', quality);
    thumbCache.set(key, url);
    return url;
  } catch { return null; }
}

// Reduce una imagen que llega como data URL (por ejemplo, desde "Compartir con…")
export async function compressDataUrl(dataUrl, max = 1280, quality = 0.8) {
  const img = new window.Image();
  img.src = dataUrl;
  await img.decode();
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let url = c.toDataURL('image/webp', quality);
  if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', quality);
  return url;
}

// Links de la nota (marcados como link o escritos como texto)
export function noteLinks(editor, limit = 5) {
  const found = [];
  const add = (u) => { if (u && /^https?:\/\//i.test(u) && !found.includes(u) && found.length < limit) found.push(u); };
  editor.state.doc.descendants((node) => {
    if (!node.isText) return;
    node.marks.forEach((m) => { if (m.type.name === 'link') add(m.attrs.href); });
    (node.text.match(/https?:\/\/[^\s<>"']+/gi) || []).forEach((u) => add(u.replace(/[.,;:!?)]+$/, '')));
  });
  return found;
}
