# DESARROLLO — ANote... (Notas)

> Archivo para retomar el trabajo en un chat nuevo.
> Uso: *"Seguimos con ANote (repo notas), <pedido>. Leé `DESARROLLO.md`."*
> **El detalle está en `DESARROLLO-TECNICO.md`** (decisiones completas, pruebas detalladas, limitaciones, datos técnicos, trampas e historial completo). No leerlo entero: buscar con `grep -n` el tema que se va a tocar y leer solo esa parte.
> Guía de dispositivos viejos: `plantilla/APK-DISPOSITIVOS-VIEJOS.md` del repo **home** (se lee con `git clone --depth 1 https://github.com/luchorcompartidos/home`).
> Estructura según `plantilla/DESARROLLO.md` del repo home. Mantener este archivo corto: lo viejo, resumido en "Historial"; el detalle, en `DESARROLLO-TECNICO.md`.
> Al cerrar cada etapa: actualizar secciones 1, 2, 3 y 7 (y lo que corresponda de `DESARROLLO-TECNICO.md`) y subir los dos archivos. Además, revisar si lo hecho deja algo nuevo para `plantilla/APK-DISPOSITIVOS-VIEJOS.md` del repo home y, si corresponde, actualizarla (sección 8 + Historial) y subirla. No hace falta que el usuario lo pida.

---

## 1. Ficha rápida
| Campo | Valor |
|---|---|
| App | ANote... (Notas) |
| Repo | luchorcompartidos/notas |
| URL publicada | https://luchorcompartidos.github.io/notas/ |
| Tipo | Web + Android (Capacitor, un solo código) |
| Estado | En uso |
| Última versión (Release) | v0.6.0 — 2026-12-03 |
| Se conecta con | Firebase, proyecto **notas-pro-2026** (plan gratuito Spark; Firestore en modo producción). Planillas usa el mismo proyecto: `firestore.rules` trae su bloque al final |
| Dispositivos viejos (Android 5/6) | **Sí, hecho** (Partes 1 a 3, v0.2.1–v0.2.6): un solo APK universal, mínimo Android 5.0 (`sdkVersion:'21'`), anda en el celular, la tablet Android 6.0.1 y la Bangho (Android 5.0). Aplicar `plantilla/APK-DISPOSITIVOS-VIEJOS.md` del repo home en cada cambio y, al cerrar cada etapa, revisar si lo hecho deja algo nuevo para esa guía (un problema, un arreglo, una versión de biblioteca, una prueba en las tablets) y, si corresponde, actualizarla (sección del tema + Historial) y subirla al repo home |

## 2. Etapa actual
- **Dictado por voz, Parte 1 (dictado → nota): v0.6.0 (2026-12-03, Minor).** Hecha; falta la prueba del usuario (sección 3, paso 1). Micrófono chico arriba del + (nota nueva dictada; también ⋮ Menú) y en la barra de la nota (primero, después de Deshacer/Rehacer); panel con el texto en vivo, «Listo»/«Cancelar» y «Deshacer». APK: plugin propio `Voz` (`SpeechRecognizer`); web: reconocimiento del navegador (Chrome/Edge). Probado en el entorno de Claude: `insertDictation` con ProseMirror real y el panel en Chrome con un reconocimiento de mentira (`pruebas/voz/`). Detalle en `DESARROLLO-TECNICO.md`, sección A y D («Dictado por voz»).
- **Siguiente desarrollo: dictado por voz, Parte 2** (fechas → recordatorio, opciones A/B y hora por defecto en «Ajustes»), Patch salvo que se pida otro tipo, después de la prueba de la Parte 1. Para retomar: *«Seguimos con ANote, dictado por voz Parte 2. Leé DESARROLLO.md»*.
- **Imágenes: ver en grande, copiar, guardar y enviar: v0.5.4 (2026-11-30, Patch).** Hecha; falta la prueba del usuario (sección 3, paso 2). Al mantener apretada una imagen: «Ver en grande», «Copiar imagen», «Guardar en la galería» (APK) / «Descargar imagen» (web), «Enviar imagen…»; pegar una imagen en una nota la agrega. Probado en el entorno de Claude con Chrome sin interfaz (`pruebas/imagenes/`); el APK compiló a la primera con mínimo Android 5.0.
- **Leer el texto de una imagen (OCR), Parte 2A: v0.5.3 (2026-11-28, Patch).** Hecha; falta la prueba del usuario (sección 3, paso 3). «Nota nueva desde una foto» (cámara o galería, leída con la foto original) y «Leer el texto (N)» al compartir imágenes con ANote. Probado en el entorno de Claude el lector con Tesseract.js real en Chrome (foto como archivo y foto girada); la interfaz no se pudo armar acá (sin npm).
- **OCR, Parte 1 (v0.5.0–v0.5.1):** hecha; falta la prueba del usuario (sección 3, paso 4).
- **Próxima (OCR):** lo que salga de las pruebas; después, si se pide, la **Parte 2B** (elegir el idioma; girar o recortar la imagen antes de leer) y la **2C** (que la búsqueda encuentre notas por el texto de sus imágenes). Ver sección 5.
- Anterior (sin probar todavía por el usuario): administración de usuarios (v0.4.0), combinar celdas (v0.3.7–v0.3.9), anchos al exportar y arrastrar para seleccionar (v0.3.5–v0.3.6), cambiar la contraseña (v0.3.4), ocultar/mostrar por reglas (v0.3.2–v0.3.3), inicio con correo (v0.3.0–v0.3.1) y App Links (v0.2.8). La selección de celdas (v0.2.7) ya la probó.
- Dispositivos viejos: la v0.6.0 sumó el plugin propio `Voz` (`SpeechRecognizer`, existe desde Android 2.2), el permiso `RECORD_AUDIO` (en Android 5 dado al instalar, en el 6 se pide) y `<queries>` del servicio de voz (Android 11+); *a confirmar en las tablets* que tengan el servicio de voz de Google y que el permiso se pida bien en la Android 6. La v0.5.4 sumó dos métodos al plugin propio `Portapapeles` y el permiso `WRITE_EXTERNAL_STORAGE` solo hasta Android 9 (*a confirmar en las tablets*: el permiso en la Android 6 y la galería en las dos). Lo demás desde la v0.2.6 no sumó partes nativas; todo anda en Chromium 94. Con el OCR el APK pasó de 6,5 MB a 13 MB. La cámara (v0.5.3) la abre Capacitor sin permiso `CAMERA` (*a confirmar en las tablets*).

## 3. Próximos pasos
0. **Desarrollar el dictado por voz, Parte 2** (después de probar la Parte 1): intérprete de fechas, aviso «Recordatorio: … — Confirmar / Editar / Quitar», opciones A/B y hora por defecto en el nuevo «Ajustes». Detalle en `DESARROLLO-TECNICO.md`, sección A. Patch salvo que se pida otro tipo.
1. **El usuario prueba el dictado por voz, Parte 1 (v0.6.0)**, en la web (Chrome o Edge en la PC y en el celular), en el celular y en las dos tablets (actualizar el APK):
   - Pantalla principal: botón chico de micrófono arriba del + → se abre una nota nueva sin teclado y el panel «Dictado por voz» (la primera vez, Android 6+ y el navegador piden permiso del micrófono). Hablar: el texto aparece en vivo (lo provisorio en gris). Al hacer una pausa, queda en la nota, el panel se cierra y sale «Nota dictada — Deshacer». Volver atrás: la nota queda con el título automático (si está activado).
   - Lo mismo desde ⋮ Menú → «Nota nueva dictada (micrófono)…», y dentro de una carpeta o etiqueta (la nota queda ahí).
   - En una nota: el micrófono de la barra (primero, después de Deshacer/Rehacer). Con el teclado abierto, el texto entra donde está el cursor (con espacio y mayúscula si hace falta); con el teclado cerrado, en un renglón nuevo al final. Tocar el micrófono otra vez sigue en el mismo renglón. «Deshacer» del aviso lo saca.
   - «Listo» (o el micrófono grande) a mitad: termina y agrega lo dicho. «Cancelar», Atrás o tocar afuera: no agrega nada; en una nota nueva, la nota vacía desaparece.
   - Sin hablar: «No se escuchó nada…» con «Probar de nuevo» y «Cerrar». Sin conexión: en la web avisa que necesita internet; en el APK anda si está bajado el español (si no, explica dónde bajarlo).
   - Negar el permiso del micrófono (Android 6+): tiene que explicar dónde darlo.
   - **A confirmar en la prueba:** que en la Bangho (Android 5) y la tablet Android 6 aparezca el botón (si el equipo no tiene el servicio de voz de Google, el + queda solo y el de la barra sale apagado con el motivo: avisar), que reconozca bien el castellano, cuánto tarda en terminar después de una pausa, y si el pitido de inicio de Android molesta. En Firefox el botón chico no aparece y el de la barra dice el motivo.
2. **El usuario prueba el menú de las imágenes (v0.5.4)**, en la web, en el celular y en las dos tablets (actualizar el APK):
   - Mantener apretada una imagen de una nota (en la PC, clic derecho): arriba de «Leer el texto» aparecen «Ver en grande», «Copiar imagen», «Guardar en la galería» (en la web, «Descargar imagen») y «Enviar imagen…».
   - «Ver en grande»: pellizcar para acercar (o rueda del mouse), arrastrar para mover, doble toque acerca/aleja; arriba, Copiar, Guardar y Enviar; Atrás (o Esc, o la X) lo cierra y vuelve a la nota.
   - «Copiar imagen» → pegarla en WhatsApp, Gmail u otra app, y en otra nota de ANote (mantener apretado un renglón vacío → Pegar; en la PC, Ctrl + V): tiene que agregarse como imagen. Probar también copiar una imagen desde otra app o una página y pegarla en una nota.
   - «Guardar en la galería»: aparece en la galería, en la carpeta «ANote» (aviso «Imagen guardada en la galería (Imágenes › ANote)»). En la tablet Android 6 tiene que pedir permiso de almacenamiento la primera vez; si se niega, abre «Guardar o enviar». En la web, se descarga como `.jpg` (o `.png`).
   - «Enviar imagen…»: abre el menú de compartir con la imagen.
   - **A confirmar en la prueba:** en qué apps se puede pegar la imagen copiada (si alguna pega un texto `content://…`, avisar), y que en la Bangho (Android 5) y la tablet Android 6 la imagen guardada aparezca en la galería.
3. **El usuario prueba la Parte 2A del OCR (v0.5.3)**, en la web, en el celular y en las dos tablets (actualizar el APK):
   - ⋮ Menú → «Nota nueva desde una foto (leer el texto)…» → «Sacar una foto y leer el texto»: en el celular abre la cámara (en la PC, el selector de archivos). Al aceptar la foto, se crea la nota con la foto y se abre el panel de lectura. «Insertar debajo de la foto» o, destildando «Dejar la foto en la nota», «Poner el texto en lugar de la foto» (los dos con «Deshacer»). Cerrar la nota sin título: toma el título automático.
   - Lo mismo con «Elegir una imagen y leer el texto» (galería o archivos), y desde mantener apretado el botón + (las dos opciones arriba de las plantillas; si no hay plantillas, igual se abre).
   - Comparar con una foto de una hoja con letra chica: tiene que leerse mejor que mantener apretada la misma imagen en una nota vieja (esa usa la de 1280 px).
   - Desde la galería, «Compartir» 1 imagen con ANote → en el aviso, «Leer el texto» (dura 5 s). Con 3 imágenes: «Leer el texto (3)» → panel «1 de 3», «Siguiente imagen», «Insertar» pasa a la siguiente, «Cancelar todo» corta.
   - Una imagen recién agregada desde la barra, mantenida apretada, se lee con la original (mejor lectura); después de cerrar y abrir la app, con la de 1280 px.
   - **A confirmar en la prueba:** que en las tablets (Android 5 y 6) «Sacar una foto» abra la cámara y vuelva a ANote con la foto (si Android cierra ANote por memoria, la foto se pierde: avisar), y que no pida permiso de cámara. Si en algún equipo «Sacar una foto» abre el selector en vez de la cámara, avisar.
4. **El usuario prueba la Parte 1 del OCR (v0.5.1)** (detalle en `DESARROLLO-TECNICO.md`, sección B, paso 0): mantener apretada una imagen → «Leer el texto de la imagen…», progreso, «Insertar», «Copiar», «Nota nueva», «Cancelar», segunda lectura más rápida, imagen sin texto, sin conexión en la web. **A confirmar:** el tiempo en las tablets y que aparezca habilitada (si dice que le falta WebAssembly con SIMD, se agrega el núcleo sin SIMD).
5. **Activar y probar la administración de usuarios (v0.4.0):** pegar las reglas (`firestore.rules`) en Firebase → Firestore → Reglas → Publicar; crearse como administrador (colección `admins`, documento = su UID, en la consola); probarla con una segunda cuenta. Detalle: `DESARROLLO-TECNICO.md`, sección B, pasos 1 y 2.
6. **Pruebas anteriores pendientes** (detalle en `DESARROLLO-TECNICO.md`, sección B): combinar celdas y exportarlas (pasos 3 a 5), anchos al exportar (6), arrastrar para seleccionar (7), inicio con correo (8 y 9), ocultar/mostrar por reglas (10 y 11), cambiar la contraseña (12), App Links (13), selección de celdas con el uso (14), Bangho y tablet Android 6: Google, sincronización, recordatorios y exportar (15 y 16).
7. Más adelante (si se pide): personalizar el texto de los correos de Firebase (Authentication → Plantillas).

## 4. Decisiones tomadas
Resumen; el detalle de cada una está en `DESARROLLO-TECNICO.md`, sección A.
- **Un solo código** para la web y Android (Capacitor), con aspecto de app nativa; backend gratis (Firebase Spark) y hosting en GitHub Pages.
- **Fusión de cambios:** cada nota es un documento Yjs (no "gana la última versión").
- **Contenido compartido, organización personal:** carpetas, etiquetas, color, fijada, archivo, papelera, oculta y orden son de cada usuario (`users/{uid}/meta`); texto, imágenes e historial son de la nota.
- **Nombre "ANote..."** (A violeta en negrita, N en negrita, "ote..." normal); el ícono no cambia. Textos de menú elegidos por el usuario («Compartir Acceso → Invitar Usuario», «Copiar (o Enviar) Link», «Enviar… (a través de →)», «Exportar y Descargar…», «Estadísticas e Info de la nota»).
- **Notas ocultas** (solo en la pantalla principal), **título automático** (solo notas nuevas sin título), **links de nota** con pedido de acceso y **App Links** (repo `luchorcompartidos.github.io`: no crear ahí carpetas con nombres de otros repos).
- **Tablas** por partes (v0.1.3–v0.3.9): ancho y alto, color por clave de paleta, ordenar con números en formato argentino, renglón final, selección propia de celdas, arrastrar, combinar/separar (todas las opciones "a"), exportar con anchos y combinadas.
- **Dispositivos viejos:** un solo APK para todos (mínimo Android 5.0, WebView Chromium 94), respaldos que solo se activan donde falta la función, y bibliotecas fijadas (`firebase-auth` 22.3.1, `@capacitor/filesystem` 7.0.1; **no actualizarlas** sin revisar el API 21).
- **Cuenta:** Google + correo y contraseña propia de ANote (verificación del correo obligatoria para lo compartido; pasar de Google a contraseña propia con el mismo uid; bloqueo en las reglas con `security/{uid}`); aviso de la Verificación en 2 Pasos de Google; cambiar la contraseña.
- **Ocultar/mostrar por reglas** en la pantalla principal (todos los criterios, dos modos, fijadas siempre visibles, aviso con interruptor y vistas con nombre).
- **Administración de usuarios** (v0.4.0): administradores en `admins/{uid}` creados a mano en la consola; listado armado por ANote (`directory/{uid}`); cierre de sesión y pedidos hechos por la app (para bloquear de verdad, inhabilitar la cuenta en la consola).
- **Leer el texto de una imagen (OCR):** Tesseract.js dentro de la app (web y APK, sin servidor ni conexión, la imagen no sale del dispositivo), español + inglés incluidos, solo el núcleo con SIMD. Parte 1 (v0.5.0, Minor): desde una imagen de la nota. Parte 2A (v0.5.3, Patch): nota nueva desde una foto y leer las imágenes compartidas, con la foto original guardada en memoria mientras la app está abierta.
- **Imágenes** (v0.5.4, alcance «Completo» elegido por el usuario): menú de la imagen con «Ver en grande», «Copiar imagen», «Guardar en la galería»/«Descargar imagen» y «Enviar imagen…», con la foto original si está en memoria; WebP se guarda como JPEG; pegar una imagen en una nota la agrega. En el APK, con el plugin propio `Portapapeles` (sin dependencias nuevas).
- **Dictado por voz** (2026-12-03): integrado a ANote (no una app aparte). Parte 1: dictado → nota (Minor). Parte 2: detectar fechas y proponer el recordatorio, con **las dos opciones** en «Ajustes → Dictado por voz»: **A) siempre que se mencione una fecha (por defecto)** o **B) solo si se empieza con «recordame…»/«recordatorio…»**; nunca se crea solo, siempre con «Confirmar / Editar / Quitar». Ajuste por cuenta en `settings/prefs`. Sin servicios pagos ni modelos de voz locales. **Parte 1 hecha (v0.6.0):** una «toma» por vez (termina en la pausa o con «Listo»), panel con el texto en vivo, en el cursor si el teclado está abierto y si no al final, una sola transacción con «Deshacer»; APK con el plugin propio `Voz` (`SpeechRecognizer`, `RECORD_AUDIO`), web con `SpeechRecognition` (los detalles los decidió Claude, a ajustar con la prueba).
- **Versiones:** cada pedido define el tipo de Release (casi siempre Patch). Si hay otras preguntas pendientes, el tipo se pregunta al final; si no, se avanza con Patch y se avisa el número.
- **Documentación** (v0.5.3, elegido por el usuario): `DESARROLLO.md` corto para retomar y `DESARROLLO-TECNICO.md` con el detalle, para que cada chat nuevo cueste menos.

## 5. Pendientes / dudas abiertas
- [ ] **Dictado por voz, Parte 2:** intérprete de fechas en español, aviso del recordatorio, opción A/B y hora por defecto en el nuevo «Ajustes» (ver `DESARROLLO-TECNICO.md`, sección A).
- [ ] **Dictado por voz, Parte 3 (opcional, si se pide):** guardar el audio original en la nota; acceso directo de Android «Dictar una nota».
- [ ] **Dictado por voz, mejoras posibles (si se piden tras la prueba):** puntuación por voz («punto», «coma», «nueva línea»); seguir escuchando solo después de cada pausa (en Android, con un pitido en cada arranque); elegir el idioma.
- [ ] **OCR, Parte 2B (si se pide):** elegir el idioma; girar o recortar la imagen antes de leer.
- [ ] **OCR, Parte 2C (si se pide):** que la búsqueda encuentre notas por el texto de sus imágenes (como Keep).
- [ ] **OCR, opcional:** núcleo sin SIMD (unos 4 MB más) si alguna tablet no tiene SIMD; acceso directo de Android «Nota desde una foto» (junto a «Nueva nota», «Nueva lista» y «Buscar»).
- [ ] **Administración de usuarios, mejoras posibles:** varios administradores con permisos distintos, bloqueo estricto en el servidor, ver las notas o el espacio de cada usuario.
- [x] Hechos y pendientes de prueba: ver sección 3.
- **Limitaciones conocidas:** sin notificaciones push (requiere el plan Blaze); el bloqueo con huella no cifra; la cuenta con contraseña es de un solo factor; Android 5 no admite App Links; el OCR anda con texto impreso y nítido, no con letra manuscrita; el dictado por voz necesita el servicio de voz de Google en el APK y Chrome/Edge con conexión en la web. Lista completa en `DESARROLLO-TECNICO.md`, sección C.

## 6. Datos técnicos clave
Todo el detalle está en `DESARROLLO-TECNICO.md`, sección D (Arquitectura, OCR, Modelo de datos, Cómo se construye y se publica, Trampas conocidas).
- **Archivos principales:** `index.html`, `src/main.js` (interfaz, ~310 KB: buscar por bloque `/* ---------- … ---------- */`), `src/editor.js` (Tiptap/ProseMirror, tablas), `src/transfer.js` (exportar/importar), `src/ocr.js`, `src/voz.js` (dictado por voz), `src/repo.js`/`sync.js`/`firebase.js` (datos y sincronización), `src/seleccion.js`, `src/admin.js`; Android en `android-extra/` (`patch-android.py`, `.java` propios: `Portapapeles`, `Voz`, `IntentBridge`, huella, atrapador de cierres); reglas en `firestore.rules`.
- **Cómo se publica:** push a `main` → `.github/workflows/ci.yml` calcula la versión por la marca del commit (`[patch]`, `[minor]`, `[major]`, `[skip release]`), publica la web en Pages y compila el APK firmado (mínimo Android 5.0, verificado con `aapt`; desde la v0.6.0, hasta 3 intentos por el 429 de Maven). Un push que solo cambia `.md` no corre el CI. Releases según `ESTANDAR-VERSIONES.md` del repo home.
- **Cómo se prueba en el entorno de Claude:** no hay npm (no se puede armar la app), pero sí `git clone` desde GitHub y `esbuild` en `/opt/npm-tools`: `pruebas/tablas/` (ProseMirror real), `pruebas/exportar/` (docx y jsPDF reales), `pruebas/ocr/` (Tesseract.js real en Chrome con puppeteer), `pruebas/imagenes/` (menú de imágenes y visor en Chrome) y `pruebas/voz/` (`insertar.mjs` con ProseMirror real vía `pruebas/tablas/correr.sh`, y el panel del dictado en Chrome con un reconocimiento de mentira). Un `.java` propio se puede compilar con `javac` contra clases de mentira (no hay SDK de Android). Sintaxis: `node --check src/x.js`. Después del push, mirar el run con `curl -s https://api.github.com/repos/luchorcompartidos/notas/actions/runs` (sin `gh run`: la API GraphQL está cerrada) y bajar el APK de la Release para revisarlo con `aapt`/`unzip`/`grep`.
- **Ojo:** otro chat (Planillas) también sube a este repo (reglas): hacer `git pull` antes de calcular la versión.

## 7. Historial (resumido)
La tabla completa está en `DESARROLLO-TECNICO.md` (sección E) y en el `README.md`.
- v0.0.1–v0.0.14 — Prueba de concepto y Fases 1 a 5 (editor, Google, sincronización con fusión, organización, recordatorios, compartir, exportar/importar, huella, WhatsApp).
- v0.1.0–v0.1.2 — Marca "ANote...", vistas, `.anote`, links y pedidos de acceso, notas ocultas, estadísticas, título automático.
- v0.1.3–v0.2.4 — Tablas (Partes A, B1, B2), renglón final e inicial.
- v0.2.1–v0.2.6 — Dispositivos viejos: un solo APK con mínimo Android 5.0, atrapador de cierres, arreglo de `status-bar`.
- v0.2.7–v0.2.8 — Selección de celdas; App Links.
- v0.3.0–v0.3.4 — Correo y contraseña propia; ocultar/mostrar por reglas (Etapas 1 y 2); cambiar la contraseña.
- v0.3.5–v0.3.9 — Tablas: anchos al exportar, arrastrar para seleccionar, combinar celdas (Partes B, C y D).
- v0.4.0–v0.4.2 — Administración de usuarios; reintento de `deploy-pages`; reglas con el bloque de Planillas.
- v0.5.0–v0.5.1 — OCR, Parte 1 (Minor) y arreglo del APK (datos sin `.gz`).
- v0.5.2 (2026-11-28) — Reglas con el bloque de Planillas v0.0.12 (desde el chat de Planillas). Sin cambios en la app.
- v0.5.3 (2026-11-28) — OCR, Parte 2A: nota nueva desde una foto, «Leer el texto (N)» al compartir imágenes, lectura con la foto original. DESARROLLO.md dividido en dos archivos.
- v0.5.4 (2026-11-30) — Imágenes: ver en grande, copiar, guardar en la galería/descargar y enviar; pegar imágenes en la nota.
- v0.6.0 (2026-12-03) — Dictado por voz, Parte 1 (Minor): micrófono en la pantalla principal y en la barra de la nota, texto en vivo, «Deshacer»; plugin propio `Voz`. CI con reintento por el 429 de Maven.

---
*Al cerrar cada sesión: actualizar secciones 1, 2, 3 y 7 (y `DESARROLLO-TECNICO.md` si hay detalle nuevo), y subir los archivos al repo. "Dispositivos viejos" es **Sí**: revisar también `plantilla/APK-DISPOSITIVOS-VIEJOS.md` (repo home) y actualizarla si corresponde.*
