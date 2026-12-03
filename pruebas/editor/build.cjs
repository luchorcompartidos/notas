// Arma un paquete para el navegador con Tiptap 2 y ProseMirror reales (código fuente bajado de GitHub, sin npm).
// Uso: node build.cjs <entrada.mjs> <salida.js>   (lo llama correr.sh)
const path = require('path');
const fs = require('fs');
const esbuild = require('/opt/npm-tools/node_modules/esbuild');
const PM = '/tmp/pm', TT = '/tmp/tiptap/packages', HERE = __dirname;
const pmFile = (n) => { for (const f of [`${PM}/prosemirror-${n}/src/index.ts`, `${PM}/prosemirror-${n}/src/${n}.ts`]) if (fs.existsSync(f)) return f; throw new Error('Falta prosemirror-' + n); };
const stubs = { 'y-prosemirror': 'stub-y.mjs', '@tiptap/extension-link': 'stub-link.mjs', '@tiptap/extension-collaboration': 'stub-link.mjs' };
const plugin = { name: 'alias', setup(b) {
  b.onResolve({ filter: /^[^./]/ }, (a) => {
    const p = a.path;
    if (stubs[p]) return { path: path.join(HERE, stubs[p]) };
    let m;
    if ((m = p.match(/^@tiptap\/pm\/([a-z-]+)$/))) return { path: pmFile(m[1]) };
    if ((m = p.match(/^prosemirror-([a-z-]+)$/))) return { path: pmFile(m[1]) };
    if (p === '@tiptap/core') return { path: `${TT}/core/src/index.ts` };
    if (p === '@tiptap/starter-kit') return { path: `${TT}/starter-kit/src/index.ts` };
    if ((m = p.match(/^@tiptap\/(extension-[a-z-]+)$/))) return { path: `${TT}/${m[1]}/src/index.ts` };
    if (['orderedmap', 'w3c-keyname', 'rope-sequence'].includes(p)) return { path: `${PM}/${p}/${fs.existsSync(`${PM}/${p}/src/index.ts`) ? 'src/index.ts' : 'index.js'}` };
    return null;
  });
} };
esbuild.buildSync ? null : null;
esbuild.build({ entryPoints: [process.argv[2]], bundle: true, format: 'iife', outfile: process.argv[3], plugins: [plugin], logLevel: 'error', target: 'chrome94' })
  .catch((e) => { console.error(e.message); process.exit(1); });
