// Prueba de insertAudioAfter (dictado por voz, Parte 3, v0.6.2) con ProseMirror real.
// Uso (desde la raíz del repo): bash pruebas/tablas/correr.sh pruebas/voz/audio.mjs
import { Schema } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import * as E from './editor.js';
const schema = new Schema({ nodes: {
  doc: { content: 'block+' }, text: { group: 'inline' },
  paragraph: { group: 'block', content: 'inline*' },
  heading: { group: 'block', content: 'inline*', attrs: { level: { default: 1 } } },
  image: { group: 'block', attrs: { src: { default: null }, alt: { default: null }, title: { default: null } } },
  bulletList: { group: 'block', content: 'listItem+' },
  listItem: { content: 'paragraph block*' },
}});
const ed = (doc) => { const e = { state: EditorState.create({ doc, schema }) }; e.view = { dispatch(tr) { e.state = e.state.apply(tr); } }; return e; };
const p = (t) => schema.nodes.paragraph.create(null, t ? schema.text(t) : null);
const doc = (...n) => schema.nodes.doc.create(null, n);
const show = (n) => { const a = []; n.forEach((c) => { if (c.type.name === 'paragraph') a.push(`«${c.textContent}»`); else if (c.type.name === 'image') a.push(E.isAudioSrc(c.attrs.src) ? `[audio ${c.attrs.title}]` : '[imagen]'); else a.push(`${c.type.name}(${show(c)})`); }); return a.join(' '); };
let fallas = 0;
const caso = (nombre, r, esperado) => { const ok = r === esperado; if (!ok) fallas++; console.log(`${ok ? 'OK ' : 'MAL'} ${nombre}: ${r}${ok ? '' : `  (esperado ${esperado})`}`); };

// 1. Después del renglón dictado (en el medio de la nota)
let e = ed(doc(p('uno'), p('dictado acá'), p('tres')));
E.insertAudioAfter(e, 10, { src: 'aud:n/a', ms: 12345, at: 99 });
caso('debajo del renglón dictado', show(e.state.doc), '«uno» «dictado acá» [audio 12345|99] «tres»');
// 2. Al final de la nota
e = ed(doc(p('solo')));
E.insertAudioAfter(e, 5, { src: 'aud:n/b', ms: 2000, at: 5 });
caso('al final', show(e.state.doc), '«solo» [audio 2000|5]');
// 3. Dentro de una lista: queda en el mismo elemento, debajo del texto
e = ed(doc(schema.nodes.bulletList.create(null, [schema.nodes.listItem.create(null, p('item uno')), schema.nodes.listItem.create(null, p('item dos'))])));
E.insertAudioAfter(e, 6, { src: 'aud:n/c', ms: 1000, at: 1 });
caso('en una lista', show(e.state.doc), 'bulletList(listItem(«item uno» [audio 1000|1]) listItem(«item dos»))');
// 4. Posición vieja (fuera de rango): al final, sin error
e = ed(doc(p('a')));
E.insertAudioAfter(e, 999, { src: 'aud:n/d', ms: 0, at: 2 });
caso('posición fuera de rango', show(e.state.doc), '«a» [audio 0|2]');
// 5. Datos del nodo
caso('audioInfo', JSON.stringify(E.audioInfo({ title: '61500|1733200000000' })), '{"ms":61500,"at":1733200000000}');
caso('formatDuration', [E.formatDuration(61500), E.formatDuration(4000), E.formatDuration(0)].join(' '), '1:02 0:04 0:00');
caso('isAudioSrc', [E.isAudioSrc('aud:x/y'), E.isAudioSrc('data:audio/webm;base64,AA'), E.isAudioSrc('img:x/y'), E.isAudioSrc('data:image/png;base64,AA')].join(' '), 'true true false false');
// 6. La miniatura de la lista no toma el audio
const s = E.summarize({ type: 'doc', content: [{ type: 'image', attrs: { src: 'aud:n/a' } }, { type: 'image', attrs: { src: 'img:n/foto' } }] }, '');
caso('miniatura sin audio', s.thumb, 'img:n/foto');
console.log(fallas ? `${fallas} con problemas` : 'Todo bien');
process.exit(fallas ? 1 : 0);
