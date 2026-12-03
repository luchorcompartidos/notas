// Notas en modo código (v0.7.0): .md con bloque ```lenguaje, Word con Consolas, PDF con Courier.
import { toDocx, toPdf, toMarkdown, toText } from './transfer.js';
import fs from 'fs';
const P = (t) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] });
const note = { id: 'c', title: 'Script', code: 'python', json: { type: 'doc', content: [P('def f(x):'), P('\tif x:'), P('\t\treturn 1'), P(''), P('print(f(2))')] } };
let fails = 0;
const md = toMarkdown(note);
const want = '# Script\n\n```python\ndef f(x):\n\tif x:\n\t\treturn 1\n\nprint(f(2))\n```\n';
if (md !== want) { fails++; console.log('FALLA md', JSON.stringify(md)); } else console.log('md bien');
const comun = toMarkdown({ ...note, code: '' });
if (comun.includes('```')) { fails++; console.log('FALLA md sin modo código', comun); } else console.log('md común sin bloque: bien');
fs.writeFileSync(`${process.env.OUT}/codigo.md`, md);
fs.writeFileSync(`${process.env.OUT}/codigo.txt`, toText(note));
const docx = await toDocx([note, { ...note, title: 'Común', code: '' }]);
fs.writeFileSync(`${process.env.OUT}/codigo.docx`, Buffer.from(await docx.arrayBuffer()));
const pdf = await toPdf([note]);
fs.writeFileSync(`${process.env.OUT}/codigo.pdf`, Buffer.from(await pdf.arrayBuffer()));
console.log(fails ? `${fails} fallas` : 'docx y pdf escritos');
process.exit(fails ? 1 : 0);
