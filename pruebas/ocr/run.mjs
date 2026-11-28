import { createRequire } from 'node:module'; const puppeteer = createRequire('/opt/npm-tools/node_modules/')('puppeteer');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
p.on('console', (m) => console.log('[console]', m.text()));
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.goto('http://127.0.0.1:8765/index.html');
await p.waitForFunction(() => window.ocr && document.getElementById('i').complete);
const t0 = Date.now();
const r = await p.evaluate(async () => {
  const log = [];
  const sup = window.ocr.ocrSupported();
  // 1) cancelar a mitad
  const c = window.ocr.readImageText(document.getElementById('i'), { onProgress: (t, x) => log.push(`A ${t} ${x}`) });
  setTimeout(() => window.ocr.cancelOcr(), 300);
  const rc = await c;
  // 2) lectura completa
  const r = await window.ocr.readImageText(document.getElementById('i'), { onProgress: (t, x) => { if (!log.length || log[log.length-1] !== `B ${t}`) log.push(`B ${t}`); } });
  // 3) segunda lectura (worker reutilizado)
  const t1 = performance.now();
  const r2 = await window.ocr.readImageText(document.getElementById('i'));
  return { sup, rc, r, again: Math.round(performance.now() - t1), same: r2.text === r.text, log: log.slice(0, 12) };
});
console.log(JSON.stringify(r, null, 1), 'ms', Date.now() - t0);
await b.close();
