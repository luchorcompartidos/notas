// Dependencias de mentira para probar el bloque del dictado por voz de src/main.js en Chrome sin interfaz.
const $ = (s) => document.querySelector(s);
const isNative = false;
const icon = (n) => `<svg data-i="${n}"></svg>`;
const hydrateIcons = () => {};
const haptic = () => {};
const log = (window.log = []);
const snackbar = (t, a, fn) => { log.push(['snack', t, a || '']); window.lastSnackAction = fn; };
const clipboardWrite = async (t) => { log.push(['clip', t]); return true; };
const markDirty = () => log.push(['dirty']);
const setView = (v) => log.push(['view', v]);
const state = { repo: { create: () => 'n1', setMeta() {}, saveAudio: async (id, d) => { log.push(['saveAudio', id, d.slice(0, 16)]); return 'aud:n1/x'; } }, filter: { kind: 'notes' }, current: null, org: { settings: {} } };
// Parte 2 (v0.6.1): recordatorios de mentira
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatWhen = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const orgId = () => 'r1';
const currentTaskItem = () => window.fakeCasilla || null;
async function saveReminder(r) { log.push(['saveReminder', r]); }
function openReminderForm(noteId, existing, preset) { log.push(['form', noteId, preset?.at ?? null]); }
let editor = null;
function fakeEditor() {
  return {
    isEditable: true, isFocused: false, text: '', state: { selection: { empty: true, to: 1 } },
    on() {}, // Parte 3 (v0.6.2): el audio sigue la posición del texto dictado
    getText() { return this.text; },
    chain() { const c = { undo: () => { log.push(['undo']); return c; }, run: () => true }; return c; },
  };
}
const insertDictation = (ed, text, opts) => { log.push(['insert', text, !!opts.atEnd]); ed.text += text; ed.state.selection = { empty: true, to: ed.text.length + 1 }; return true; };
async function openNote(id) { state.current = { id }; editor = fakeEditor(); }
function goBack() { log.push(['goBack']); state.current = null; editor = null; }
function openSheet(html, onReady) { $('#sheet-body').innerHTML = html; $('#sheet').classList.add('open'); onReady($('#sheet-body')); }
function closeOverlays() { const o = $('#sheet').classList.contains('open'); $('#sheet').classList.remove('open'); return o; }
// voz.js (camino web) sin imports
// Parte 3 (v0.6.2): audio original
const formatDuration = (ms) => { const t = Math.round((ms || 0) / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const insertAudioAfter = (ed, pos, a) => { log.push(['insertAudio', pos, a.src, a.ms > 0]); return true; };
window.dialogAnswer = true;
async function openDialog(o) { log.push(['dialog', o.title, o.ok, o.cancel]); return window.dialogAnswer ? { value: '' } : null; }
const fixAudioDuration = (audio) => audio.addEventListener('loadedmetadata', () => {
  if (audio.duration !== Infinity) return;
  const back = () => { audio.removeEventListener('timeupdate', back); audio.currentTime = 0; };
  audio.addEventListener('timeupdate', back);
  audio.currentTime = 1e101;
});
