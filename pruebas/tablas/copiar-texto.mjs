// v0.8.3: texto para el portapapeles del sistema al copiar varias celdas elegidas con el mouse (CellSelection) y con
// «Copiar fila / columna». Correr: bash pruebas/tablas/correr.sh pruebas/tablas/copiar-texto.mjs
import { CellSelection, TableMap } from 'prosemirror-tables';
import { mk, editorFor, cursorIn } from './base.mjs';
import * as E from './editor.js';
let ok = 0, mal = 0;
const eq = (name, got, want) => { if (got === want) { ok++; console.log('OK ', name); } else { mal++; console.log('MAL', name, JSON.stringify(got), '≠', JSON.stringify(want)); } };
const TP = 3;
function cells(ed, r1, c1, r2, c2) {
  const t = ed.state.doc.nodeAt(TP); const map = TableMap.get(t); const s = TP + 1;
  const sel = CellSelection.create(ed.state.doc, s + map.map[r1 * map.width + c1], s + map.map[r2 * map.width + c2]);
  ed.state = ed.state.apply(ed.state.tr.setSelection(sel));
}
const ed = editorFor(mk([['Nombre', 'Edad', 'Ciudad'], ['Ana', '30', 'Rosario'], ['Luis', '41', 'Salta']]));
cells(ed, 1, 0, 2, 2);
eq('dos registros como bloque', E.cellSelectionText(ed.state, 'block'), 'Ana\t30\tRosario\nLuis\t41\tSalta');
eq('mismos como lista', E.cellSelectionText(ed.state, 'list'), 'Ana\n30\nRosario\nLuis\n41\nSalta');
cells(ed, 0, 1, 2, 1);
eq('una columna', E.cellSelectionText(ed.state, 'block'), 'Edad\n30\n41');
eq('por defecto: bloque', E.cellSelectionText(ed.state), 'Edad\n30\n41');
E.setCellCopyModeGetter(() => 'list');
cells(ed, 1, 0, 1, 1);
eq('por defecto lista (ajuste)', E.cellSelectionText(ed.state), 'Ana\n30');
E.setCellCopyModeGetter(() => 'block');
cursorIn(ed, 1, 1);
eq('sin celdas elegidas: null', E.cellSelectionText(ed.state), null);
const ed2 = editorFor(mk([[{ t: 'A', cs: 2 }, 'B'], ['c', 'd', 'e']]));
cells(ed2, 0, 0, 1, 2);
eq('combinada: solo arriba a la izquierda', E.cellSelectionText(ed2.state, 'block'), 'A\t\tB\nc\td\te');
const ed3 = editorFor(mk([['x\ty', 'con "comillas"'], ['a', 'b']]));
cells(ed3, 0, 0, 0, 1);
eq('tabulación y comillas entre comillas', E.cellSelectionText(ed3.state, 'block'), '"x\ty"\t"con ""comillas"""');
cursorIn(ed, 1, 1);
eq('Copiar fila', E.copyTablePart(ed, 'row').text, 'Ana\t30\tRosario');
eq('Copiar columna', E.copyTablePart(ed, 'col').text, 'Edad\n30\n41');
cursorIn(ed2, 1, 1);
eq('Copiar columna con combinada', E.copyTablePart(ed2, 'col').text, '\nd');
console.log(`\n${ok} OK, ${mal} MAL`);
