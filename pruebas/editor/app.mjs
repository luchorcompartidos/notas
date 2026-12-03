// Editor real de ANote (createEditor de src/editor.js) con Tiptap y ProseMirror reales; sin Yjs.
import { createEditor, runCommand, setModos, modosDe, plegar, pliegueDe, erroresDe, irAError } from '../../src/editor.js';
window.ed = createEditor(document.getElementById('ed'), { ydoc: null, onUpdate() {}, onState() {}, reminderIds: () => new Set() });
window.runCommand = runCommand;
window.plegar = (todo) => plegar(ed, todo);
window.pliegueDe = () => pliegueDe(ed);
window.erroresDe = () => erroresDe(ed).lista.map(({ msg, nro }) => `${nro}: ${msg}`);
window.irAError = (i) => irAError(ed, i);
window.setModos = (m) => setModos(ed, m);  // { lang, nros, sinCortar, errores }
window.modosDe = () => { const { lang, nros, sinCortar, total } = modosDe(ed); return { lang, nros, sinCortar, total }; };
// Pone el contenido y la selección: «|» marca el cursor; «[» y «]» una selección.
window.setDoc = (html) => {
  const M = '\u2603';
  ed.commands.setContent(html.replace(/[|[\]]/g, M));
  const pos = [];
  ed.state.doc.descendants((n, p) => { if (n.isText) for (let i = 0; i < n.text.length; i++) if (n.text[i] === M) pos.push(p + i); });
  ed.commands.setContent(html.replace(/[|[\]]/g, ''));
  const real = pos.map((p, i) => p - i);
  ed.commands.focus();
  ed.commands.setTextSelection(real.length === 1 ? real[0] : { from: real[0], to: real[1] });
};
window.html = () => ed.getHTML().replace(/ data-id="[^"]*"/g, '').replace(/<label>.*?<\/label>/g, '☐').replace(/ data-checked="false"| data-type="taskItem"/g, '');
