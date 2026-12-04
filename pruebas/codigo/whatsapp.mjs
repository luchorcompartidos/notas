// Resaltado del texto de WhatsApp (v0.7.4), funciones puras. Uso: node pruebas/codigo/whatsapp.mjs
import { resaltarWhatsApp } from '../../src/whatsapp.js';
let ok = 0, fails = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { fails++; console.log('FALLA', name, extra === undefined ? '' : JSON.stringify(extra)); } };
// Tramos de una clase como textos
const de = (t, k) => resaltarWhatsApp(t).filter((x) => x[2] === k).map(([a, b]) => t.slice(a, b));
check('negrita', JSON.stringify(de('Hola *mundo* chau', 'wa-b')) === '["mundo"]', de('Hola *mundo* chau', 'wa-b'));
check('marcas de la negrita', JSON.stringify(de('Hola *mundo* chau', 'wa-m')) === '["*","*"]');
check('cursiva y tachado', de('_uno_ y ~dos~', 'wa-i')[0] === 'uno' && de('_uno_ y ~dos~', 'wa-s')[0] === 'dos');
check('una sola letra', de('*a*', 'wa-b')[0] === 'a');
check('anidadas *_x_*', de('*_ambas_*', 'wa-b')[0] === '_ambas_' && de('*_ambas_*', 'wa-i')[0] === 'ambas');
check('varias en un renglón', de('*a* b *c d*', 'wa-b').join('|') === 'a|c d');
check('con espacio adentro al principio no', de('* no*', 'wa-b').length === 0 && de('*no *', 'wa-b').length === 0);
check('pegada a una letra no (snake_case, 2*3*4)', de('snake_case_var', 'wa-i').length === 0 && de('2*3*4', 'wa-b').length === 0);
check('signos alrededor sí', de('(*hola*), ¡*sí*!', 'wa-b').join('|') === 'hola|sí');
check('no cruza renglones', de('*uno\ndos*', 'wa-b').length === 0);
check('acentos y ñ', de('*señal ñandú*', 'wa-b')[0] === 'señal ñandú');
check('monoespaciado ```', de('a ```x *y* z``` b', 'wa-mono')[0] === 'x *y* z' && de('a ```x *y* z``` b', 'wa-b').length === 0);
check('monoespaciado en varios renglones', de('```uno\ndos```', 'wa-mono')[0] === 'uno\ndos');
check('código en línea `x`', de('usar `npm *i*` ya', 'wa-code')[0] === 'npm *i*' && de('usar `npm *i*` ya', 'wa-b').length === 0);
check('cita', de('> citado *ok*', 'wa-q')[0] === 'citado *ok*' && de('> citado *ok*', 'wa-qm')[0] === '> ' && de('> citado *ok*', 'wa-b')[0] === 'ok');
check('viñetas y numeradas', de('- uno\n* dos\n12. tres', 'wa-li').join('|') === '-|*|12.');
check('viñeta «* » no es negrita', de('* item con *negrita*', 'wa-b').join('|') === 'negrita');
check('vacío', resaltarWhatsApp('').length === 0);
// Rendimiento: 3000 renglones
const largo = Array.from({ length: 3000 }, (_, i) => `Renglón ${i} con *negrita*, _cursiva_ y ~tachado~ y snake_case_x`).join('\n');
let t0 = Date.now(); const n = resaltarWhatsApp(largo).length; const ms = Date.now() - t0;
check('3000 renglones en menos de 300 ms', ms < 300 && n === 3000 * 9, { ms, n });
t0 = Date.now(); resaltarWhatsApp('*'.repeat(20000) + ' ' + '_'.repeat(20000)); const ms2 = Date.now() - t0;
check('muchos signos sin cerrar: rápido', ms2 < 1500, ms2);
console.log(`${ok} bien, ${fails} fallas`);
process.exit(fails ? 1 : 0);
