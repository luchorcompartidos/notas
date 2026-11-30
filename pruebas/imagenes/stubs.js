// Dependencias de mentira para probar el bloque de imágenes de main.js fuera de la app.
const isNative = false;
const editor = null;
const state = { current: { title: 'Mi nota: prueba/1' } };
const imagePos = () => null;
const originalOf = () => null;
const icon = (n) => `<svg viewBox="0 0 24 24" width="24" height="24"><path d=""/></svg><i>${n}</i>`;
const snackbar = (m) => { (window.snacks = window.snacks || []).push(m); };
const safeName = (t) => (String(t || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').trim().slice(0, 60) || 'nota');
const deliverFile = async (name, blob) => { window.delivered = { name, type: blob.type, size: blob.size }; };
const shareFile = async (name, blob) => { window.shared = { name, type: blob.type }; return 'shared'; };
const saveImageToGallery = async () => ({ ok: false });
async function clipboardWriteImage(blob) {
  try { await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': Promise.resolve(blob) })]); return true; } catch (e) { window.clipErr = String(e); return false; }
}
