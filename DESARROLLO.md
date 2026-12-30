# DESARROLLO — ANote... (Notas)

> Se carga solo en cada chat (lo importa `CLAUDE.md`). Por eso: **corto**. Solo lo vigente: ficha, etapa, pendientes y decisiones que siguen en pie.
> Lo terminado y el historial van a `CHANGELOG.md`. El detalle va a `DESARROLLO-TECNICO.md`, por secciones (A decisiones, B pruebas, C limitaciones, D datos técnicos, E historial, F mejoras posibles): buscar con `grep -n` y leer solo la parte del tema.
> Lecciones que sirven para otras apps: `plantilla/GUIA-TECNICA.md` del repo home, no acá.

---

## 1. Ficha rápida
| Campo | Valor |
|---|---|
| App | ANote... (Notas) |
| Repo | luchorcompartidos/notas |
| URL publicada | https://luchorcompartidos.github.io/notas/ |
| Tipo | Web + Android (Capacitor, un solo código) |
| Estado | En uso |
| Última versión (Release) | v0.8.6 — 2026-12-30 |
| Se conecta con | Firebase, proyecto **notas-pro-2026** (plan gratuito Spark; Firestore en modo producción). Planillas, LISTAS (repo listas) y Coordinador (repo coordinador) usan el mismo proyecto: `firestore.rules` trae sus bloques al final (el de Coordinador, el último) |
| Dispositivos viejos (Android 5/6) | **Sí** (un solo APK universal, mínimo Android 5.0; anda en el celular, la tablet Android 6.0.1 y la Bangho Android 5.0). Qué sumó cada versión: `DESARROLLO-TECNICO.md`, sección D («Dispositivos viejos: qué sumó cada versión») |
| Guías del repo home que aplican | `ESTANDAR-VERSIONES.md`; de `GUIA-TECNICA.md`: «Entorno de Claude para probar», «Firebase: reglas pegadas a mano», «Web instalable (PWA)», «Fechas "hoy" en JavaScript», «PDF descargado directo» (solo si la tarea toca ese tema); `APK-DISPOSITIVOS-VIEJOS.md` (cambios de compilación, compatibilidad o pruebas en las tablets) |

## 2. Etapa actual
**Pruebas del usuario (v0.4.0–v0.8.6)**
- Objetivo: que el usuario pruebe lo hecho y corregir lo que salga. Lo último: el corcho de Fijadas tiene seis texturas a elegir en Ajustes, tres realistas (v0.8.5) y tres dibujadas (v0.8.6).
- En curso: nada a medio hacer en el código.

## 3. Pendientes (en orden: el primero es la próxima tarea)
Los pasos detallados de cada prueba están en `DESARROLLO-TECNICO.md`, sección B1 (mismo número).
00000000. El usuario prueba el corcho nuevo y «Textura del corcho», realista y dibujada (v0.8.5–v0.8.6), en la PC, el celular y las tablets (pasos en B1, paso 00000000) — listo cuando: las seis texturas se ven bien con los tres tableros (claro y oscuro), la elección se ve en los otros equipos, deslizar la lista en las tablets no es más lento que antes, y se corrige lo que salga.
0000000. El usuario prueba pegar texto con tabulaciones y «Convertir en tabla» (v0.8.4) en la PC, el celular y las tablets (pasos en B1, paso 0000000) — listo cuando: en cada equipo se puede dejar lo pegado como texto o pasarlo a tabla (con y sin columnas vacías), se sabe si la barra aparece al pegar desde el portapapeles del teclado, y se corrige lo que salga.
000000. El usuario prueba copiar celdas de tablas y pegarlas en Planillas (v0.8.3, con Planillas v0.3.4) en la PC, el celular y las tablets (pasos en B1, paso 000000) — listo cuando: los registros copiados quedan en celdas contiguas en Planillas (y en Excel/Sheets), el texto elegido dentro de una celda se copia tal cual, y se corrige lo que salga.
00000. El usuario prueba volver a fijar una nota (v0.8.2) en la PC, el celular y las tablets (pasos en B1, paso 00000) — listo cuando: la nota que se vuelve a fijar aparece primera en Fijadas (orden manual y por modificación) y se corrige lo que salga.
0000. El usuario prueba «Fijar las notas nuevas» (v0.8.1) en la PC, el celular y las tablets (pasos en B1, paso 0000) — listo cuando: el usuario cuenta el resultado y se corrige lo que salga.
000. El usuario prueba la actualización según la plataforma (v0.8.0) con la web, la web instalada y el APK abiertos (pasos en B1, paso 000) — listo cuando: al salir una Release nueva aparece el aviso; al abrir la web después, carga sola la última; el APK lleva a instalar la nueva.
00. El usuario prueba el título precargado en notas nuevas (v0.7.12) en la PC, el celular y las tablets (pasos en B1, paso 00) — listo cuando: el usuario cuenta el resultado y se corrige lo que salga.
0. El usuario prueba ampliar, copiar y cortar imágenes (v0.7.10–v0.7.11) en el celular y las tablets (en la web de la PC ya lo verificó Claude) — listo cuando: el usuario cuenta el resultado y se corrige lo que salga.
1. El usuario prueba los tableros de Fijadas y el corrector ortográfico (v0.7.9), en la PC, el celular y las tablets — listo cuando: el usuario cuenta el resultado y se corrige lo que salga.
2. Prueba del corcho y las carpetas arrastrando (v0.7.8).
3. Prueba de elegir texto arrastrando y las manijas de Android (v0.7.6–v0.7.7).
4. Prueba de las actualizaciones dentro de la app (v0.7.5; la v0.7.5 se instala a mano una vez).
5. Prueba de copiar formato y Texto de WhatsApp (v0.7.4).
6. Prueba de la numeración, el modo código, plegado, errores y renglones sin cortar (v0.7.0–v0.7.3).
7. Prueba de Tab y casillas (v0.6.3).
8. Prueba del dictado por voz, Partes 1 a 3 (v0.6.0–v0.6.2).
9. Prueba del menú de las imágenes (v0.5.4).
10. Prueba del OCR, Parte 2A (v0.5.3).
11. Prueba del OCR, Parte 1 (v0.5.1).
12. Activar y probar la administración de usuarios (v0.4.0): pegar `firestore.rules` en Firebase y crearse administrador.
13. Pruebas anteriores pendientes (`DESARROLLO-TECNICO.md`, sección B2, pasos 3 a 16).
14. Más adelante (si se pide): personalizar el texto de los correos de Firebase.
- Dudas abiertas / bugs conocidos: si las manijas de Android se siguen cortando en texto común, puede ser de Chrome/la WebView con el teclado (ver B1, paso 3). Mejoras posibles (solo si se piden): `DESARROLLO-TECNICO.md`, sección F.

## 4. Decisiones vigentes
Resumen; el detalle de cada una está en `DESARROLLO-TECNICO.md`, sección A (incluido el «Resumen de decisiones» completo).
- **Un solo código** web + Android (Capacitor); backend gratis (Firebase Spark); hosting en GitHub Pages.
- **Cada nota es un documento Yjs** (fusión de cambios). Contenido compartido, organización personal (`users/{uid}/meta`).
- **Dispositivos viejos:** un solo APK (mínimo Android 5.0, WebView Chromium 94), respaldos solo donde falta la función, bibliotecas fijadas (`firebase-auth` 22.3.1, `@capacitor/filesystem` 7.0.1; **no actualizarlas** sin revisar el API 21).
- **App Links** en el repo `luchorcompartidos.github.io`: no crear ahí carpetas con nombres de otros repos.
- **Sin servicios pagos:** OCR con Tesseract.js local; dictado con el reconocedor de Android/navegador; corrector = el del navegador/teclado.
- **Plugins propios sin dependencias** para lo nativo (`Portapapeles`, `Voz`, `Actualizador`).
- **Versiones:** cada pedido define el tipo de Release (casi siempre Patch). Si hay otras preguntas pendientes, el tipo se pregunta al final; si no, se avanza con Patch y se avisa el número.
- 2026-12-11 Imágenes (v0.7.10): visor a todo el ancho y nítido (tamaño real, no `scale`), doble clic lo abre, «Cortar imagen», y Ctrl+C/Ctrl+X con la imagen elegida escriben la imagen misma en el portapapeles del sistema (sin cancelar la copia del editor). Con el visor abierto, las teclas son solo del visor (v0.7.11).
- 2026-12-11 Título precargado (v0.7.12): ajuste por cuenta (`newTitleOn` + `newTitleText` en settings/prefs), en Ajustes → Otros ajustes. Solo notas nuevas en blanco (botón +, «Dictar nota», accesos directos «Nota»/«Lista»); no plantillas, fotos, OCR ni compartidos. Cursor al final del título. Si la nota se cierra con solo ese título, se descarta como vacía. Apagado = comportamiento anterior.
- 2026-12-12 Actualización según la plataforma (v0.8.0, `ESTANDAR-VERSIONES.md` del repo home): ANote... no pega `plantilla/version-bloque.html` (su aviso propio de `src/actualizar.js` es el mismo para la web y el APK, y en el APK el bloque pediría «recargá»); toma sus reglas: en la web, recarga sola al abrir si llegó una copia vieja (primeros 8 s, sin tocar nada, una vez por versión), texto «cerrá y volvé a abrir la app» en la web instalada, recarga con `?v=`. Service worker (lo genera `vite.config.js`) con la regla de `plantilla/sw.js`: lo propio sin hash, primero de la red (`cache: 'no-cache'`); `assets/` (con hash), primero de la caché; registrado como `sw.js?v=<versión>`. El APK ya consultaba al abrir, al volver y cada 30 min (v0.7.5).
- 2026-12-12 Reglas publicadas solas: `.github/workflows/publicar-reglas.yml` (plantilla del repo home) publica `firestore.rules` en notas-pro-2026 con cada push que lo cambie (o Run workflow). Es el único archivo de reglas del proyecto (ANote..., Planillas y LISTAS): no instalar este flujo en los repos planillas ni listas. Requiere el secreto `FIREBASE_REGLAS_SA` en este repo (ver «Firebase: reglas publicadas solas» de `GUIA-TECNICA.md`).
- 2026-12-16 Notas nuevas fijadas (v0.8.1): ajuste por cuenta `newPinnedOn` (settings/prefs), interruptor en Ajustes → Otros ajustes, apagado por defecto. Se aplica a las notas que crea el usuario (botón +, dictar, accesos directos, foto, texto de foto, compartir desde otra app, desde plantilla); no a plantillas nuevas, copias, importaciones ni notas que comparte otra persona. Se desfija desde la nota (chinche). Si la nota se cierra vacía, se descarta igual.
- 2026-12-18 Volver a fijar (v0.8.2): al fijar una nota (chinche de la nota o selección), queda en el lugar de la última fijada, o sea primera en Fijadas, no en el lugar que tenía. Orden manual: se le pone `order = -ahora` (como una nota recién creada; las nuevas sin orden usan `-created`). Por modificación: `pinnedAt` en la meta y la fijada se ordena por el más nuevo entre `updated` y `pinnedAt`. Por creación o por título manda el criterio. En una selección, las que ya estaban fijadas no se mueven. Al desfijarla, en orden manual queda primera en GENERAL.
- 2026-12-21 Copiar celdas (v0.8.3): **sin selector nuevo**: la forma de elegir dice qué se copia (celdas elegidas = datos de tabla; texto dentro de una celda = texto). Lo elegido arrastrando el mouse sobre varias celdas (CellSelection) va al texto del portapapeles con tabulaciones, en el modo por defecto del ajuste «Copiar celdas de tablas» (bloque o lista), igual que el modo Seleccionar; el HTML con la tabla sigue yendo. «Copiar fila / columna» también deja el texto en el portapapeles del sistema (fila: tabulaciones; columna: un valor por renglón); «Insertar copiada» sigue usando la copia interna. Combinadas: el valor en la de arriba a la izquierda, las demás vacías (como Excel).
- 2026-12-29 Pegar con tabulaciones (v0.8.4; el usuario eligió «A+», con prioridad al celular): **texto por defecto**, uno o varios renglones, porque las tabulaciones no alcanzan para saber si era una tabla; tabla solo si se sabe (HTML con `<table>` o celdas copiadas en ANote). La elección va **después** de pegar, en la barra «Texto / Tabla / Tabla sin vacías / ✕» (sin tiempo límite; se cierra al escribir). Descartados: preparar la barra al copiar, el menú contextual y un botón «Pegar como…». Respaldo sin evento de pegado (teclados con portapapeles propio): «Convertir en tabla», en el botón Tabla. Ctrl + Shift + V = siempre texto. Dentro de una tabla y en el modo código, como antes.
- 2026-12-30 Corcho realista y grano elegible (v0.8.5; el usuario pidió tener los tres granos como opción): el corcho es **una imagen propia que se repite** (`src/corcho-fino|medio|grueso.webp`, 70 a 87 KB, dibujadas por `herramientas/corcho.py`; sin fotos ni licencias), ya no gradientes. Ajuste por cuenta `pinnedGrain` (`fino` por defecto), en Ajustes → Grano del corcho; se combina con los tres corchos y se oculta con «Limpia». El tono de cada tablero y el tema oscuro son un velo de color encima de la misma imagen. Descartados: más capas de gradientes y el filtro de ruido de SVG (quedan manchas, no granos). Chinche y tilde de selección ya no salen cortados (`.card` no recorta; la onda al tocar, en `.ripple-box`).
- 2026-12-30 Corchos dibujados (v0.8.6; el usuario pidió, además de los realistas, una versión superadora de los puntitos de antes, y aprobó los tres sobre muestras): **Motitas, Trocitos y Tinta**, imágenes propias de formas planas (`herramientas/corcho_dibujado.py`, 62 a 68 KB). La opción pasó a llamarse **«Textura del corcho»**, con los grupos Realista y Dibujado; mismo ajuste `pinnedGrain` (`motitas`, `trocitos`, `tinta`) y por defecto sigue `fino`. Con una dibujada, también son planos el marco (con contorno), las sombras y las chinches (`data-dibujo`). El corcho realista no cambió.
- 2026-12-11 Documentación con la mecánica `CLAUDE.md` (DESARROLLO.md corto, historial en `CHANGELOG.md`, detalle en `DESARROLLO-TECNICO.md`) — para que cada chat cueste menos.

## 5. Datos técnicos de esta app
- Archivos principales: `index.html`, `src/main.js` (interfaz, ~360 KB: buscar por bloque `/* ---------- … ---------- */`), `src/editor.js` y módulos de `src/`; Android en `android-extra/`; reglas en `firestore.rules`. Lista completa: `DESARROLLO-TECNICO.md`, sección D.
- Configuración / servicios: Firebase `notas-pro-2026` (Auth Google + correo, Firestore); administradores en `admins/{uid}` creados a mano.
- Cómo se publica: push a `main` → `.github/workflows/ci.yml` calcula la versión por la marca del commit, publica la web en Pages y compila el APK firmado (verificado con `aapt`, reintentos por el 429 de Maven). Un push que solo cambia `.md` no corre el CI.
- Cómo se prueba: bancos de prueba en `pruebas/` (la app entera, sin cuenta, con `bash pruebas/app/correr.sh`; editor real en Chrome, `node`, `javac` contra clases de mentira); detalle de cada uno en `DESARROLLO-TECNICO.md`, sección D («Cómo se prueba en el entorno de Claude…»). Entorno de Claude: ver `GUIA-TECNICA.md` del repo home. El run del CI se mira con `curl -s https://api.github.com/repos/luchorcompartidos/notas/actions/runs`.
- **Ojo:** otro chat (Planillas) también sube a este repo (reglas): hacer `git pull` antes de calcular la versión.
- Releases: según `ESTANDAR-VERSIONES.md` del repo home (`[major]` / `[minor]` / `[patch]` / `[skip release]` en el commit; cambios que no tocan la app van sin release).
