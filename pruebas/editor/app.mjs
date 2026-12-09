// Editor real de ANote (createEditor de src/editor.js) con Tiptap y ProseMirror reales; sin Yjs.
import { createEditor, runCommand, setModos, modosDe, plegar, pliegueDe, erroresDe, irAError, capturarFormato, aplicarFormato, palabraEn, refrescarCorrector, CORRECTOR_KEY } from '../../src/editor.js';
import { aWhatsApp } from '../../src/whatsapp.js';
window.ed = createEditor(document.getElementById('ed'), { ydoc: null, onUpdate() {}, onState() {}, reminderIds: () => new Set() });
window.runCommand = runCommand;
// v0.7.4: copiar formato y texto de WhatsApp
window.capturarFormato = () => capturarFormato(ed);
window.aplicarFormato = (fmt, rango) => aplicarFormato(ed, fmt, rango);
window.palabraEn = (pos) => palabraEn(ed.state.doc, pos);
window.aWhatsApp = (elegido, titulo) => { const s = ed.state.selection; return aWhatsApp(elegido ? ed.state.doc.slice(s.from, s.to).content : ed.state.doc.content, titulo); };
window.plegar = (todo) => plegar(ed, todo);
window.pliegueDe = () => pliegueDe(ed);
window.erroresDe = () => erroresDe(ed).lista.map(({ msg, nro }) => `${nro}: ${msg}`);
window.irAError = (i) => irAError(ed, i);
window.setModos = (m) => setModos(ed, m);  // { lang, nros, sinCortar, errores }
window.modosDe = () => { const { lang, nros, sinCortar, total } = modosDe(ed); return { lang, nros, sinCortar, total }; };
window.corrector = (on) => { localStorage.setItem(CORRECTOR_KEY, on ? 'on' : 'off'); refrescarCorrector(ed); return ed.view.dom.getAttribute('spellcheck'); };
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
