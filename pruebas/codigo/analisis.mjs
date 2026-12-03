// Plegado y errores del modo código (v0.7.2): funciones puras de src/analisis-codigo.js, con node.
// Uso (desde la raíz del repo): node pruebas/codigo/analisis.mjs
import { resaltar } from '../../src/codigo.js';
import { regionesPlegado, buscarErrores, inicios, renglonDe } from '../../src/analisis-codigo.js';

let ok = 0; let fails = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { fails++; console.log('FALLA', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const reg = (text, lang) => regionesPlegado(text, lang, resaltar(text, lang)).map(([a, b]) => `${a + 1}-${b + 1}`).join(' ');
const errs = (text, lang) => {
  const st = inicios(text);
  return buscarErrores(text, lang, resaltar(text, lang)).map((e) => `${renglonDe(st, e.a) + 1}|${text.slice(e.a, e.b)}|${e.msg.replace('{r}', e.ref != null ? renglonDe(st, e.ref) + 1 : '?')}`);
};
const sinErrores = (name, text, lang) => { const e = errs(text, lang); check(`${name} sin errores`, !e.length, e); };
const conError = (name, text, lang, renglon, frag, msgRe) => {
  const e = errs(text, lang);
  const hit = e.find((x) => x.startsWith(`${renglon}|`) && (!frag || x.split('|')[1] === frag) && (!msgRe || msgRe.test(x)));
  check(name, !!hit, e);
};

// ---------- Plegado ----------
const js = 'function f(a) {\n  if (a) {\n    return 1;\n  }\n  return 2;\n}\nconst o = {\n  x: 1,\n  y: [\n    1,\n    2,\n  ],\n};';
check('JS: bloques por llaves', reg(js, 'js') === '1-5 2-3 7-12 9-11', reg(js, 'js'));
check('JS: comentario de varios renglones', reg('/* uno\ndos\ntres */\nx', 'js') === '1-3', reg('/* uno\ndos\ntres */\nx', 'js'));
check('JS: llaves en textos y comentarios no cuentan', reg('f("{");\n// {\nx', 'js') === '');
check('JS: bloque de un solo renglón interno no se pliega si no hay nada que ocultar', reg('if (a) {\n}', 'js') === '');
const py = 'def f(x):\n    if x:\n        return 1\n\n    return 2\n\nclass A:\n    pass\nprint(1)';
check('Python: por sangría (sin renglones vacíos al final)', reg(py, 'python') === '1-5 2-3 7-8', reg(py, 'python'));
check('Python: lista de varios renglones', reg('x = [\n    1,\n    2,\n]\n', 'python') === '1-3', reg('x = [\n    1,\n    2,\n]\n', 'python'));
const yml = 'name: CI\non:\n  push:\n    branches: [main]\njobs:\n  build:\n    steps:\n    - uses: a\n      with:\n        b: 1\n    - run: c\n';
check('YAML: por sangría y listas a la misma altura', reg(yml, 'yaml') === '2-4 3-4 5-11 6-11 7-11 8-10 9-10', reg(yml, 'yaml'));
const md = '# Uno\ntexto\n## Dos\nmás\n\n# Tres\n```js\nx\n```\nfin';
check('Markdown: por títulos y bloques de código', reg(md, 'md') === '1-4 3-4 6-10 7-9', reg(md, 'md'));
const html = '<div>\n  <ul>\n    <li>a</li>\n    <li>b</li>\n  </ul>\n  <br>\n  <p>uno\n  dos\n</div>\n<script>\nfunction f() {\n  x();\n}\n</script>';
check('HTML: por etiquetas y llaves del <script>', reg(html, 'html') === '1-8 2-4 10-13 11-12', reg(html, 'html'));
check('XML: por etiquetas', reg('<a>\n  <b>\n    <c/>\n  </b>\n</a>', 'xml') === '1-4 2-3', reg('<a>\n  <b>\n    <c/>\n  </b>\n</a>', 'xml'));
check('CSS: por llaves', reg('a {\n  color: red;\n  b: 1;\n}', 'css') === '1-3');
check('Bash: if/fi, do/done y llaves', reg('if [ -f x ]; then\n  echo a\n  echo b\nfi\nfor i in 1 2; do\n  echo $i\n  x\ndone\nf() {\n  a\n  b\n}', 'bash') === '1-3 5-7 9-11', reg('if [ -f x ]; then\n  echo a\n  echo b\nfi\nfor i in 1 2; do\n  echo $i\n  x\ndone\nf() {\n  a\n  b\n}', 'bash'));
check('JSON: por llaves', reg('{\n  "a": [\n    1\n  ]\n}', 'json') === '1-4 2-3', reg('{\n  "a": [\n    1\n  ]\n}', 'json'));

// ---------- Errores: signos, comillas y comentarios ----------
sinErrores('JS válido', js, 'js');
sinErrores('JS con import/export, await y import.meta', 'import x from "y";\nimport { a,\n  b } from \'z\';\nexport const q = 1;\nexport default function g() {}\nexport { a, b };\nconst r = await fetch(import.meta.url);', 'js');
sinErrores('JS con expresión regular con paréntesis', 'const re = /[(]/;\nx.replace(/\\{/g, "");', 'js');
conError('JS: llave de más', 'function f() {\n  return 1;\n}\n}\nconst y = 2;', 'js', 4, '}', /de más/);
conError('JS: falta cerrar', 'function f() {\n  if (a) {\n    x();\n}\n', 'js', 1, '{', /sin cerrar/);
conError('JS: falta una coma en un objeto', 'const a = 1;\nconst o = {\n  x: 1\n  y: 2,\n};\nconst b = 3;', 'js', 4, 'y', /Nombre inesperado/);
conError('JS: texto sin cerrar', 'const a = 1;\nconst s = "hola;\nconst b = 2;', 'js', 2, null, /inválido|sin cerrar/);
conError('JS: paréntesis que no cierra en una llamada', 'const a = 1;\nfoo(a, b;\nconst c = 2;', 'js', 2, null, /\)/);
conError('JS: palabra repetida', 'let a = 1;\nlet a = 2;\n', 'js', 2, null, /ya está declarado/);
conError('JS: try sin catch dentro de una función grande', 'function f() {\n  x();\n  y();\n  if (z) {\n    w();\n  }\n  const q = 1 +;\n  return q;\n}', 'js', 7, null, /inesperad/);
// seguridad: el código no se ejecuta y no se puede «escapar» de la función
globalThis.__hack = 0;
errs('}); globalThis.__hack = 1; (function(){', 'js');
errs('globalThis.__hack = 2;', 'js');
check('JS: el código nunca se ejecuta', globalThis.__hack === 0, globalThis.__hack);
sinErrores('TypeScript válido', 'interface A {\n  x: number;\n}\nfunction f<T>(a: T): T {\n  return a;\n}', 'ts');
conError('TypeScript: corchete cruzado', 'const a = [1, 2);\n', 'ts', 1, ')', /se esperaba «\]»/);
conError('Java: comentario sin cerrar', 'class A {\n  /* hola\n  int x;\n}', 'java', 2, '/*', /Comentario sin cerrar/);
sinErrores('Java válido', 'class A {\n  String s = "a{";\n  char c = \'}\';\n  void f() { g(); }\n}', 'java');
sinErrores('Kotlin válido', 'fun main() {\n  val s = """\n  {\n  """\n  println("$s")\n}', 'kotlin');
conError('Kotlin: llave sin cerrar', 'fun main() {\n  if (x) {\n    y()\n}', 'kotlin', 1, '{', /sin cerrar/);
conError('CSS: llave sin cerrar', 'a {\n  color: red;\nb {\n  x: 1;\n}', 'css', 1, '{', /sin cerrar/);
sinErrores('CSS válido', '@media (max-width: 600px) {\n  a::before { content: "}"; }\n}', 'css');
conError('SQL: paréntesis de más', "SELECT a FROM t WHERE (x = 'a(')\n  AND y = 1);", 'sql', 2, ')', /de más/);
sinErrores('SQL válido', "SELECT count(*) FROM \"t(x\" WHERE a IN (1, 2) -- (\n;", 'sql');
conError('SQL: texto sin cerrar', "SELECT 'abc FROM t;", 'sql', 1, "'", /sin cerrar/);
sinErrores('Bash válido', 'if [ "$#" -eq 0 ]; then\n  echo "uso: ${0##*/}"\nfi\ncase $x in\n  a) echo a ;;\n  *) echo b ;;\nesac\nfor f in *.txt; do\n  echo "$f"\ndone', 'bash');
conError('Bash: falta fi', 'if true; then\n  echo a\n', 'bash', 1, 'if', /sin cerrar \(falta «fi»\)/);
conError('Bash: done de más', 'echo a\ndone', 'bash', 2, 'done', /de más/);
sinErrores('PowerShell válido', 'function F {\n  param([int]$x)\n  if ($x -gt 1) { "a`"b" }\n  <# comentario\n  #>\n}', 'ps');
conError('PowerShell: comentario sin cerrar', '<# uno\ndos', 'ps', 1, '<#', /sin cerrar/);

// ---------- JSON ----------
sinErrores('JSON válido (con comentarios)', '{\n  // ajustes\n  "a": [1, 2.5e3, -0.1],\n  "b": { "c": null, "d": "x\\n" }\n}', 'json');
conError('JSON: coma de más', '{\n  "a": 1,\n}', 'json', 2, ',', /Coma de más antes de «}»/);
conError('JSON: falta coma', '{\n  "a": 1\n  "b": 2\n}', 'json', 3, '"', /Falta «,» o «}»/);
conError('JSON: clave sin comillas', '{ a: 1 }', 'json', 1, 'a', /clave entre comillas/);
conError('JSON: comillas simples', '{ "a": \'x\' }', 'json', 1, "'", /comillas dobles/);
conError('JSON: sin cerrar', '{\n  "a": [1, 2\n', 'json', 2, '[', /sin cerrar/);
conError('JSON: texto sin cerrar', '{ "a": "hola }\n', 'json', 1, null, /sin cerrar/);
conError('JSON: sobra contenido', '{}\n{}', 'json', 2, '{', /Sobra/);
conError('JSON: número mal escrito', '[01]', 'json', 1, '01', /Número mal escrito/);

// ---------- HTML y XML ----------
sinErrores('HTML válido (vacías, opcionales, script)', '<!DOCTYPE html>\n<html>\n<head><meta charset="utf-8"><title>a < b</title></head>\n<body>\n<p>uno\n<p>dos\n<ul><li>a<li>b</ul>\n<img src=x.png>\n<script>if (a < b) { x(); }</script>\n</body>\n</html>', 'html');
conError('HTML: div sin cerrar', '<div>\n  <span>a</span>\n', 'html', 1, '<div', /sin cerrar/);
conError('HTML: cierre de más', '<div></div>\n</span>', 'html', 2, '</span>', /de más/);
conError('HTML: cruzadas', '<b><i>x</b></i>', 'html', 1, '<i', /sin cerrar/);
conError('HTML: etiqueta sin «>»', '<div class="a"\n<p>hola</p>', 'html', 1, '<div', /falta «>»/);
conError('HTML: error de JavaScript en <script>', '<script>\nconst a = 1;\nconst = 2;\n</script>', 'html', 3, null, /inesperad/);
conError('HTML: atributo repetido', '<a href="x" href="y">', 'html', 1, 'href', /repetido/);
sinErrores('XML válido', '<?xml version="1.0"?>\n<!-- c -->\n<manifest xmlns:android="x" package="a">\n  <uses-permission android:name="a"/>\n  <![CDATA[ <x> & ]]>\n  <a>&amp; &#169;</a>\n</manifest>', 'xml');
conError('XML: cierre que no coincide', '<a>\n  <b>\n</a>', 'xml', 2, '<b', /sin cerrar/);
conError('XML: dos principales', '<a/>\n<b/>', 'xml', 2, '<b', /Más de un elemento principal/);
conError('XML: & suelto', '<a>x & y</a>', 'xml', 1, '&', /&amp;/);
conError('XML: valor sin comillas', '<a x=1/>', 'xml', 1, '1', /comillas/);
conError('XML: comentario sin cerrar', '<a>\n<!-- hola\n</a>', 'xml', 2, '<!--', /Comentario sin cerrar/);

// ---------- Python ----------
sinErrores('Python válido', 'import os\n\ndef f(x):\n    """Doc:\n    Args:\n    """\n    if (x and\n            y):\n        return {\n            "a": 1,\n        }\n    # comentario\n    return 2  # don\'t\n\n\nclass A:\n    pass\n', 'python');
conError('Python: sangría inesperada', 'x = 1\n    y = 2', 'python', 2, 'y', /Sangría inesperada/);
conError('Python: falta sangría después de «:»', 'def f():\nreturn 1', 'python', 2, 'return', /Se esperaba sangría \(el renglón 1/);
conError('Python: no coincide', 'if a:\n        b\n    c', 'python', 3, 'c', /no coincide/);
conError('Python: mezclada', 'if a:\n \tb', 'python', 2, 'b', /mezclada/);
conError('Python: falta el bloque al final', 'x = 1\nfor i in y:', 'python', 2, null, /Falta el bloque/);
conError('Python: paréntesis sin cerrar', 'print(f(1)\nx = 2', 'python', 1, '(', /sin cerrar/);
conError('Python: texto sin cerrar', "x = 'hola\ny = 1", 'python', 1, null, /sin cerrar/);

// ---------- YAML ----------
sinErrores('YAML válido (GitHub Actions)', yml + '      env:\n        A: ${{ secrets.X }}\n    - run: |\n        echo a\n          echo b\n      name: Don\'t stop\nlista: [a,\n  b]\ntexto: una frase\n  que sigue\n', 'yaml');
conError('YAML: tabulación', 'a:\n\tb: 1', 'yaml', 2, 'b:', /tabulaciones/);
conError('YAML: clave más corrida después de un valor', 'a: 1\n  b: 2', 'yaml', 2, 'b:', /más sangría/);
conError('YAML: sangría que no coincide', 'a:\n    b: 1\n  c: 2', 'yaml', 3, 'c:', /no coincide/);
conError('YAML: comillas sin cerrar', 'a: "hola\nb: 1', 'yaml', 1, null, /sin cerrar/);

// ---------- Markdown ----------
conError('Markdown: bloque de código sin cerrar', '# T\n```js\nx', 'md', 2, '```', /sin cerrar/);
sinErrores('Markdown válido', '# T\n```js\nx\n```\n*a* `b`', 'md');

// ---------- Tamaño ----------
const big = Array.from({ length: 3000 }, (_, i) => `function f${i}(a) {\n  if (a) {\n    return "${i}";\n  }\n}`).join('\n');
let t0 = Date.now(); reg(big, 'js'); const tReg = Date.now() - t0;
t0 = Date.now(); errs(big, 'js'); const tErr = Date.now() - t0;
const bigErr = big.replace('return "1500";', 'return "1500"; }');
t0 = Date.now(); const e2 = errs(bigErr, 'js'); const tErr2 = Date.now() - t0;
check('JS grande: error encontrado en su renglón', e2.length === 1 && e2[0].startsWith(`${1500 * 5 + 5}|}|«}» de más`), e2);
check('JS grande: tiempos razonables', tReg < 500 && tErr < 500 && tErr2 < 1500, { tReg, tErr, tErr2 });
console.log(`   (15.000 renglones: plegado ${tReg} ms, errores ${tErr} ms, con un error ${tErr2} ms)`);
const bigPy = Array.from({ length: 3000 }, (_, i) => `def f${i}(a):\n    if a:\n        return ${i}\n    return [\n        1,\n    ]`).join('\n');
t0 = Date.now(); reg(bigPy, 'python'); errs(bigPy, 'python'); const tPy = Date.now() - t0;
check('Python grande: rápido', tPy < 800, tPy);

console.log(`${ok} bien, ${fails} fallas`);
process.exit(fails ? 1 : 0);
