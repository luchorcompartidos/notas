// Prueba de src/carpetas.js (v0.7.8): orden de las carpetas y plan de cada movida. Uso: node pruebas/carpetas/logica.mjs
import { compareFolders, siblingsOf, canDrop, planFolderMove } from '../../src/carpetas.js';
let fails = 0; const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fails++; };
const apply = (fs, plan) => fs.map((f) => { const c = plan.changes.find((x) => x.id === f.id); return c ? { ...f, ...c } : f; });
const names = (fs, p) => siblingsOf(fs, p).map((f) => f.name).join(',');
let F = [
  { id: 'a', name: 'Casa' }, { id: 'b', name: 'Trabajo' }, { id: 'c', name: 'Banda' },
  { id: 'b1', name: 'Clientes', parentId: 'b' }, { id: 'b2', name: 'Admin', parentId: 'b' }, { id: 'b21', name: 'Facturas', parentId: 'b2' },
];
ok(names(F, null) === 'Banda,Casa,Trabajo', `sin orden: por nombre (${names(F, null)})`);
ok([{ name: 'Z', order: 1000 }, { name: 'A' }].sort(compareFolders)[0].name === 'Z', 'con orden van antes que sin orden');
let p = planFolderMove(F, 'b', 'c', 'before'); F = apply(F, p);
ok(names(F, null) === 'Trabajo,Banda,Casa', `Trabajo antes de Banda (${names(F, null)})`);
ok(!p.parentChanged && p.prev.find((x) => x.id === 'b').order === null, 'Deshacer guarda order null');
p = planFolderMove(F, 'a', 'b', 'after'); F = apply(F, p);
ok(names(F, null) === 'Trabajo,Casa,Banda', `Casa después de Trabajo (${names(F, null)})`);
p = planFolderMove(F, 'c', 'b', 'inside'); F = apply(F, p);
ok(p.parentChanged && p.parent === 'b' && names(F, 'b') === 'Admin,Clientes,Banda', `Banda adentro de Trabajo, al final (${names(F, 'b')})`);
ok(names(F, null) === 'Trabajo,Casa', 'ya no está en el primer nivel');
p = planFolderMove(F, 'b21', null, 'head'); F = apply(F, p);
ok(p.parent === null && names(F, null) === 'Facturas,Trabajo,Casa', `sobre «Carpetas»: primera del primer nivel (${names(F, null)})`);
p = planFolderMove(F, 'b2', 'a', 'before'); F = apply(F, p);
ok(names(F, null) === 'Facturas,Trabajo,Admin,Casa', `subcarpeta → primer nivel antes de Casa (${names(F, null)})`);
ok(!canDrop(F, 'b', 'b', 'inside'), 'no sobre sí misma');
ok(!canDrop(F, 'b', 'c', 'inside') && !canDrop(F, 'b', 'c', 'after'), 'no dentro de una subcarpeta suya');
ok(canDrop(F, 'c', 'b', 'before'), 'una subcarpeta sí puede ir junto a su madre');
ok(planFolderMove(F, 'Trabajo', 'x', 'before') === null, 'carpeta inexistente: nada');
const same = planFolderMove(F, 'a', 'b2', 'after'); // Casa ya está después de Admin
ok(same === null, 'soltar donde ya estaba: no cambia nada');
// Deshacer
const F0 = F; p = planFolderMove(F, 'a', 'b', 'inside'); F = apply(F, p);
F = F.map((f) => { const r = p.prev.find((x) => x.id === f.id); return r ? { ...f, ...r } : f; });
ok(names(F, null) === names(F0, null) && names(F, 'b') === names(F0, 'b'), 'Deshacer vuelve todo como estaba');
// Carpeta nueva (sin orden) en un nivel ordenado: al final
F.push({ id: 'n', name: 'Aaa nueva' });
ok(names(F, null).endsWith('Aaa nueva'), `carpeta nueva al final (${names(F, null)})`);
console.log(fails ? `${fails} fallas` : 'Todo bien'); process.exitCode = fails ? 1 : 0;
