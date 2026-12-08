/* ---------- Carpetas: orden manual y arrastrar en el menú lateral (v0.7.8) ----------
 * Orden: cada carpeta puede tener `order` (número). Entre hermanas, primero las que tienen orden (de menor a mayor) y
 * después las que no (por nombre): así, sin arrastrar nada, todo queda como antes (por nombre), y una carpeta nueva
 * va al final de las ya ordenadas.
 *
 * Arrastrar (menú lateral):
 *  - Con el dedo: mantener apretada una carpeta ~0,45 s (se «levanta», vibra) y arrastrar. Deslizar enseguida sigue
 *    desplazando el menú, como siempre. Se usan eventos táctiles (no Pointer Events): en una lista que se desliza,
 *    Chrome manda `pointercancel` apenas se mueve el dedo (ver APK-DISPOSITIVOS-VIEJOS.md, sección 8).
 *  - Con el mouse: apretar y mover más de 6 px. Esc cancela.
 *  - Soltar en la franja de arriba de otra carpeta = antes; en la de abajo = después (al mismo nivel que esa); en el
 *    medio = adentro (pasa a ser su subcarpeta, al final). Sobre el título «Carpetas» = primera, en el primer nivel.
 *    No se puede soltar una carpeta dentro de sí misma ni de una subcarpeta suya.
 */

const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' });

export function compareFolders(a, b) {
  const oa = typeof a.order === 'number' ? a.order : null;
  const ob = typeof b.order === 'number' ? b.order : null;
  if (oa !== null && ob !== null && oa !== ob) return oa - ob;
  if (oa !== null && ob === null) return -1;
  if (oa === null && ob !== null) return 1;
  return byName(a, b);
}

export const siblingsOf = (folders, parentId) =>
  folders.filter((f) => (f.parentId || null) === (parentId || null)).sort(compareFolders);

function isInside(folders, id, ancestorId) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const seen = new Set();
  let f = byId.get(id);
  while (f && f.parentId && !seen.has(f.id)) {
    if (f.parentId === ancestorId) return true;
    seen.add(f.id);
    f = byId.get(f.parentId);
  }
  return false;
}

// ¿Se puede soltar `id` en `targetId` con esa zona? (no sobre sí misma ni dentro de una subcarpeta suya)
export function canDrop(folders, id, targetId, zone) {
  if (zone === 'head') return true;
  if (!targetId || targetId === id) return false;
  if (!folders.some((f) => f.id === targetId)) return false;
  return !isInside(folders, targetId, id);
}

/* Plan de una movida: qué carpetas cambian (`changes`, para guardar) y cómo estaban (`prev`, para Deshacer).
 * Devuelve null si no cambia nada. */
export function planFolderMove(folders, id, targetId, zone) {
  const src = folders.find((f) => f.id === id);
  if (!src || !canDrop(folders, id, targetId, zone)) return null;
  const target = folders.find((f) => f.id === targetId);
  let parent; let index;
  if (zone === 'head') { parent = null; index = 0; } else if (zone === 'inside') { parent = target.id; index = Infinity; } else {
    parent = target.parentId || null;
    const sibs = siblingsOf(folders, parent).filter((f) => f.id !== id);
    index = sibs.findIndex((f) => f.id === target.id) + (zone === 'after' ? 1 : 0);
  }
  const sibs = siblingsOf(folders, parent).filter((f) => f.id !== id);
  sibs.splice(Math.min(index, sibs.length), 0, src);
  const changes = []; const prev = [];
  sibs.forEach((f, k) => {
    const order = (k + 1) * 1000;
    const c = {};
    if (f.order !== order) c.order = order;
    if (f.id === id && (f.parentId || null) !== parent) c.parentId = parent;
    if (Object.keys(c).length) {
      changes.push({ id: f.id, ...c });
      prev.push({ id: f.id, order: typeof f.order === 'number' ? f.order : null, parentId: f.parentId || null });
    }
  });
  const moved = changes.some((c) => c.id === id);
  if (!moved) return null; // la carpeta quedó donde estaba (solo se «numerarían» las hermanas)
  return { changes, prev, parent, parentChanged: (src.parentId || null) !== parent };
}

/* Controlador del arrastre en el menú lateral.
 *  body: contenedor que se vuelve a dibujar (los listeners van acá, una sola vez).
 *  scroller: el que se desplaza (el menú).
 *  Filas: `.drawer-item[data-folder]` (con su `.drawer-link`); título: `[data-folders-head]`.
 *  opts: { canDrop(id, targetId, zone), onDrop(id, targetId, zone), haptic(), onStart(), onEnd() } */
export function attachFolderDrag(body, scroller, opts) {
  const LONG = 450; const SLOP = 10;
  let timer = 0; let press = null; let drag = null; let lastTouch = 0; let swallowUntil = 0; let mouse = null;

  const rowOf = (el) => el?.closest?.('.drawer-item[data-folder]');
  const startOn = (el) => {
    if (!el?.closest || el.closest('.drawer-toggle')) return null;
    const link = el.closest('.drawer-link');
    return link ? rowOf(link) : null;
  };

  const clearMarks = () => body.querySelectorAll('.fd-before, .fd-after, .fd-inside, .fd-head')
    .forEach((x) => x.classList.remove('fd-before', 'fd-after', 'fd-inside', 'fd-head'));

  function begin(row, x, y) {
    const rect = row.getBoundingClientRect();
    const ghost = row.cloneNode(true);
    ghost.classList.add('fd-ghost');
    ghost.removeAttribute('data-folder');
    Object.assign(ghost.style, { width: `${rect.width}px`, left: `${rect.left}px`, top: `${rect.top}px` });
    document.body.appendChild(ghost);
    row.classList.add('fd-source');
    // La fila levantada va arriba del dedo (y corrida a la derecha): así no tapa la línea que marca dónde cae
    ghost.style.left = `${rect.left + 16}px`;
    drag = { id: row.dataset.folder, row, ghost, oy: rect.height + 6, x, y, target: null, zone: null, scroll: 0, int: 0 };
    drag.int = setInterval(autoScroll, 16);
    opts.onStart?.();
    opts.haptic?.();
    move(x, y);
  }

  function autoScroll() {
    if (!drag) return;
    const r = scroller.getBoundingClientRect();
    const edge = 56;
    const v = drag.y < r.top + edge ? -Math.ceil((r.top + edge - drag.y) / 6)
      : drag.y > r.bottom - edge ? Math.ceil((drag.y - (r.bottom - edge)) / 6) : 0;
    if (v) { const before = scroller.scrollTop; scroller.scrollTop += v; if (scroller.scrollTop !== before) mark(); }
  }

  function move(x, y) {
    drag.x = x; drag.y = y;
    drag.ghost.style.top = `${y - drag.oy}px`;
    mark();
  }

  function mark() {
    clearMarks();
    drag.target = null; drag.zone = null;
    const under = document.elementFromPoint(drag.x, drag.y);
    const head = under?.closest?.('[data-folders-head]');
    if (head && body.contains(head)) { head.classList.add('fd-head'); drag.zone = 'head'; return; }
    const row = rowOf(under);
    if (!row || !body.contains(row) || row === drag.row) return;
    const r = row.getBoundingClientRect();
    const f = (drag.y - r.top) / r.height;
    const zone = f < 0.3 ? 'before' : f > 0.7 ? 'after' : 'inside';
    const id = row.dataset.folder;
    if (!opts.canDrop(drag.id, id, zone)) return;
    row.classList.add(`fd-${zone}`);
    drag.target = id; drag.zone = zone;
  }

  function finish(ok) {
    if (!drag) return;
    const d = drag; drag = null;
    clearInterval(d.int);
    d.ghost.remove();
    d.row.classList.remove('fd-source');
    clearMarks();
    swallowUntil = Date.now() + 500;
    if (ok && d.zone) opts.onDrop(d.id, d.target, d.zone);
    opts.onEnd?.();
  }

  // ----- Dedo -----
  body.addEventListener('touchstart', (e) => {
    if (drag || e.touches.length !== 1) { clearTimeout(timer); press = null; return; }
    swallowUntil = 0;
    const row = startOn(e.target);
    if (!row) return;
    const t = e.touches[0];
    press = { row, x: t.clientX, y: t.clientY };
    clearTimeout(timer);
    timer = setTimeout(() => { if (press) begin(press.row, press.x, press.y); press = null; }, LONG);
  }, { passive: true });

  body.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (drag) { if (e.cancelable) e.preventDefault(); move(t.clientX, t.clientY); return; }
    if (press && Math.hypot(t.clientX - press.x, t.clientY - press.y) > SLOP) { clearTimeout(timer); press = null; }
  }, { passive: false });

  const touchEnd = (e) => {
    clearTimeout(timer); press = null; lastTouch = Date.now();
    if (drag) { if (e.cancelable) e.preventDefault(); finish(e.type === 'touchend'); }
  };
  body.addEventListener('touchend', touchEnd, { passive: false });
  body.addEventListener('touchcancel', touchEnd, { passive: false });

  // Android manda «contextmenu» al mantener apretado: no tiene que abrir nada mientras se levanta o arrastra
  body.addEventListener('contextmenu', (e) => {
    if (drag || press || Date.now() - lastTouch < 1500) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ----- Mouse -----
  const onMouseMove = (e) => {
    if (!mouse) return;
    if (!drag) {
      if (Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) < 6) return;
      begin(mouse.row, mouse.x, mouse.y);
    }
    e.preventDefault();
    move(e.clientX, e.clientY);
  };
  const onMouseUp = () => {
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    mouse = null;
    if (drag) finish(true);
  };
  body.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || drag || Date.now() - lastTouch < 900) return; // el «mousedown» que Android simula después de un toque
    swallowUntil = 0; // un clic nuevo y a propósito: no se frena
    const row = startOn(e.target);
    if (!row) return;
    mouse = { row, x: e.clientX, y: e.clientY };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag) {
      e.preventDefault(); e.stopPropagation();
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      mouse = null; finish(false);
    }
  }, true);

  // El clic que sigue al soltar no tiene que abrir la carpeta
  body.addEventListener('click', (e) => {
    if (Date.now() < swallowUntil) { e.preventDefault(); e.stopPropagation(); swallowUntil = 0; }
  }, true);

  return { isDragging: () => !!drag, cancel: () => finish(false) };
}
