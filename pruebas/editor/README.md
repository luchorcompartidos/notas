# Banco de pruebas del editor real

Prueba `src/editor.js` tal cual (`createEditor` con todas sus extensiones) con **Tiptap 2 y ProseMirror reales** en Chrome sin interfaz, con teclas de verdad (puppeteer). Sin `npm install`.

- `correr.sh <prueba.cjs>`: baja una vez el código fuente de Tiptap (tag `v2.27.1`, la última 2.x, que es lo que instala el CI con `^2.11.0`) a `/tmp/tiptap` y el de ProseMirror a `/tmp/pm`, arma `app.mjs` con `build.cjs` (esbuild de `/opt/npm-tools`, alias a los `src/*.ts`) en `/tmp/editor-prueba` y corre la prueba. Yjs (`y-prosemirror`), Link y Collaboration son de mentira (`stub-*.mjs`): no hay Deshacer ni links.
- `app.mjs`: deja en `window` el editor (`ed`), `runCommand`, `setModos(m)` / `modosDe()` (v0.7.0; `{ lang, nros, sinCortar, errores }`), `plegar(todo)` / `pliegueDe()` / `erroresDe()` / `irAError(i)` (v0.7.2), `setDoc(html)` (con `|` = cursor, `[` y `]` = selección) y `html()` (el HTML sin ids, con `☐` en lugar de la casilla).
- `tab-casillas.cjs` (v0.6.3): Tab / Shift + Tab (cursor, varios renglones, saltos de línea, listas, casillas, tablas, el foco no se va) y el botón «Casillas» (casilla y texto en el mismo renglón, renglón vacío, varios renglones sin los vacíos, saltos de línea, unir con la lista de arriba, sacar, celdas, viñetas): 24 comprobaciones.

- `modos.cjs` (v0.7.0): numeración de renglones (bloques, saltos de línea, tablas que no cuentan, posición en el margen, renglón nuevo, margen de 3 dígitos) y modo código (resaltado de los 6 lenguajes, sin corrector, letra fija, sin reglas de escritura, Enter con sangría, ⇤/⇥, pegar y copiar, apagar, nota de 3000 renglones); desde la v0.7.1 también los botones ⇤/⇥ (párrafos, varios renglones, viñetas, numeradas, casillas, primer renglón, sacar la viñeta), YAML con 2 espacios y TypeScript: 45 comprobaciones.

- `plegado-errores.cjs` (v0.7.2): plegado (flechas en el margen y su posición, plegar/desplegar con el mouse, «⋯», plegar todo, cursor que entra en lo oculto, numeración, Python, cambiar o apagar el lenguaje, Inicio/Fin/Retroceso/Suprimir/Enter en el renglón que abre) y errores (JavaScript tras la pausa de 0,8 s, subrayado ondulado, ir al error, número en rojo, apagar las marcas, JSON, Python, XML, YAML, números de renglón con saltos de línea y tablas, nota de 7500 renglones): 44 comprobaciones. Las funciones puras se prueban aparte con `node pruebas/codigo/analisis.mjs` (80).

- `sin-cortar.cjs` (v0.7.3): renglones sin cortar con la numeración (una línea, números sticky, marca de «desplazado», Inicio/Fin, apagar, modo código): 19 comprobaciones; deja capturas en `/tmp/sin-cortar-*.png`.

Ojo: `setContent` con HTML pierde las tabulaciones (ProseMirror junta los espacios del HTML): en las pruebas, la tabulación se escribe con la tecla.
