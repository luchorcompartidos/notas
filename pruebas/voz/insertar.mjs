// Prueba de insertDictation (dictado por voz, v0.6.0) con ProseMirror real.
// Uso (desde la raíz del repo): bash pruebas/tablas/correr.sh pruebas/voz/insertar.mjs
import { TextSelection, NodeSelection } from 'prosemirror-state';
import { E, schema, editorFor } from './base.mjs';
const p = (t) => schema.nodes.paragraph.create(null, t ? schema.text(t) : null);
const doc = (...ps) => schema.nodes.doc.create(null, ps);
const txt = (ed) => { const a = []; ed.state.doc.forEach((n) => a.push(n.type.name === 'paragraph' ? `«${n.textContent}»` : `[${n.type.name}]`)); return a.join(' '); };
let fallas = 0;
const caso = (nombre, ed, esperado) => { const r = txt(ed); const ok = r === esperado; if (!ok) fallas++; console.log(`${ok ? 'OK ' : 'MAL'} ${nombre}: ${r}${ok ? '' : `  (esperado ${esperado})`}`); };
const cursor = (ed, pos) => ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, pos)));

// 1. Nota nueva vacía, al final
let ed = editorFor(doc(p()));
E.insertDictation(ed, 'comprar pan y leche', { atEnd: true });
caso('nota vacía', ed, '«Comprar pan y leche»');
// 2. Seguir dictando en el mismo renglón (cursor al final de lo dictado)
E.insertDictation(ed, 'y también huevos');
caso('seguir en el mismo renglón', ed, '«Comprar pan y leche y también huevos»');
// 3. Después de un punto: mayúscula
ed = editorFor(doc(p('Hola.')));
cursor(ed, 6);
E.insertDictation(ed, 'qué tal');
caso('después de un punto', ed, '«Hola. Qué tal»');
// 4. En medio de una palabra: espacios a los dos lados
ed = editorFor(doc(p('unodos')));
cursor(ed, 4);
E.insertDictation(ed, 'medio');
caso('en el medio', ed, '«uno medio dos»');
// 5. Antes de un punto: sin espacio extra
ed = editorFor(doc(p('Fin.')));
cursor(ed, 4);
E.insertDictation(ed, 'del día');
caso('antes de un punto', ed, '«Fin del día.»');
// 6. Al final de una nota con texto: renglón nuevo
ed = editorFor(doc(p('Primera línea')));
cursor(ed, 1);
E.insertDictation(ed, 'segunda', { atEnd: true });
caso('al final con texto', ed, '«Primera línea» «Segunda»');
// 7. Al final con último renglón vacío: se usa ese
ed = editorFor(doc(p('Algo'), p()));
E.insertDictation(ed, 'otra cosa', { atEnd: true });
caso('último renglón vacío', ed, '«Algo» «Otra cosa»');
// 8. Reemplaza lo seleccionado
ed = editorFor(doc(p('hola mundo')));
ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, 6, 11)));
E.insertDictation(ed, 'gente');
caso('reemplaza la selección', ed, '«hola gente»');
// 9. Espacios repetidos y texto vacío
ed = editorFor(doc(p()));
const vacio = E.insertDictation(ed, '   ');
E.insertDictation(ed, '  muchos   espacios  ', { atEnd: true });
caso('espacios', ed, '«Muchos espacios»');
if (vacio !== false) { fallas++; console.log('MAL texto vacío devolvió', vacio); } else console.log('OK  texto vacío no agrega nada');
// 10. Imagen seleccionada (NodeSelection) → después de la imagen
const imgSchemaDoc = doc(p('a'), p('b'));
ed = editorFor(imgSchemaDoc);
ed.view.dispatch(ed.state.tr.setSelection(NodeSelection.create(ed.state.doc, 0)));
E.insertDictation(ed, 'después');
console.log('    (con un párrafo seleccionado entero):', txt(ed));
console.log(fallas ? `${fallas} con problemas` : 'Todo bien');
process.exit(fallas ? 1 : 0);
