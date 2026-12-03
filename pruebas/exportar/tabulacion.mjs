// Tabulaciones (Tab en la PC, v0.6.3): en Word salen como <w:tab/>; en txt/md quedan tal cual.
import { toDocx } from './transfer.js';
import fs from 'fs';
const note = { id: 'a', title: 'Tab', json: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '\tUno\tdos' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'Sin tab', marks: [{ type: 'bold' }] }] }] } };
const blob = await toDocx([note]);
fs.writeFileSync(`${process.env.OUT}/tabulacion.docx`, Buffer.from(await blob.arrayBuffer()));
console.log('docx escrito');
