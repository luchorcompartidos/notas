// Página de prueba: el menú lateral con carpetas (como renderDrawer) y src/carpetas.js de verdad.
import { siblingsOf, canDrop, planFolderMove, attachFolderDrag } from '../../src/carpetas.js';
window.F = [
  { id: 'a', name: 'Casa' }, { id: 'b', name: 'Trabajo' }, { id: 'c', name: 'Banda' }, { id: 'd', name: 'Viajes' },
  { id: 'b1', name: 'Clientes', parentId: 'b' }, { id: 'b2', name: 'Admin', parentId: 'b' },
  ...Array.from({ length: 14 }, (_, i) => ({ id: `z${i}`, name: `Zeta ${String(i).padStart(2, '0')}` })),
];
const expanded = new Set(['b']); window.log = []; let drag; let pending = false;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
window.render = function render() {
  if (drag?.isDragging()) { pending = true; return; }
  const rows = [];
  const walk = (p, depth) => siblingsOf(F, p).forEach((fo) => {
    const kids = siblingsOf(F, fo.id).length > 0; const open = expanded.has(fo.id);
    const toggle = kids ? `<button class="drawer-toggle${open ? ' open' : ''}" data-toggle="${fo.id}">›</button>` : '<span class="drawer-toggle-space"></span>';
    rows.push(`<div class="drawer-item" style="--depth:${depth}" data-folder="${esc(fo.id)}">${toggle}<button class="drawer-link" data-id="${fo.id}">📁<span class="drawer-label">${esc(fo.name)}</span></button></div>`);
    if (kids && open) walk(fo.id, depth + 1);
  });
  walk(null, 0);
  document.getElementById('drawer-body').innerHTML = `<div class="drawer-item"><button class="drawer-link">Notas</button></div>
    <div class="drawer-section" data-folders-head><span>Carpetas</span></div>${rows.join('')}
    <div class="drawer-section"><span>Etiquetas</span></div>`;
  document.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => log.push(`click ${b.dataset.id}`)));
};
window.order = (p = null) => siblingsOf(F, p).map((f) => f.name).join(',');
drag = attachFolderDrag(document.getElementById('drawer-body'), document.getElementById('drawer'), {
  canDrop: (id, t, z) => canDrop(F, id, t, z),
  onDrop: (id, t, z) => {
    const plan = planFolderMove(F, id, t, z); log.push(`drop ${id} ${z} ${t}`);
    if (!plan) return;
    F = F.map((f) => { const c = plan.changes.find((x) => x.id === f.id); return c ? { ...f, ...c } : f; });
    if (plan.parent) expanded.add(plan.parent);
    render();
  },
  haptic: () => log.push('haptic'),
  onEnd: () => { if (pending) { pending = false; render(); } },
});
window.isDragging = () => drag.isDragging();
render();
