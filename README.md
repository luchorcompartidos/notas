# ANote... — notas sincronizadas (web + Android)

App de notas con **web + Android (Capacitor)** a partir de un solo código, con sincronización entre
dispositivos y **fusión de cambios** (Yjs + Firestore).

- Web: `https://luchorcompartidos.github.io/notas/`
- APK: en **Releases** (`notas-vX.Y.Z.apk`), un solo APK para todos los equipos con **Android 5.0 o más**. En tablets con Android 5 o 6, actualizar antes «Android System WebView» desde Play Store (versión 94 o más)

## Estado

| Parte | Versión | Contenido |
|---|---|---|
| 1 | v0.0.1 | Aspecto y uso: editor con formato, casillas, imágenes, Material 3, Atrás, temas |
| 2A | v0.0.2 | Inicio de sesión con Google (web) y sincronización con fusión de cambios |
| 2B | v0.0.3–v0.0.6 | Inicio de sesión nativo en Android y firma fija del APK |
| 1A | v0.0.7 | Carpetas con subcarpetas, nota en varias carpetas, etiquetas con color, archivo, papelera con plazo, selección múltiple, copiar |
| 1B | v0.0.8 | Búsqueda con filtros, orden por criterios y manual (arrastrar), vista lista/cuadrícula, plantillas |
| 2 | v0.0.9 | Recordatorios por nota y por casilla, con repetición; notificaciones en Android con «Hecho» y «Posponer» |
| 3 | v0.0.10 | Compartir por email (puede editar / solo puede ver), «Compartidas conmigo», edición simultánea, quitar acceso, salir de una nota |
| 4 | v0.0.11 | «Compartir con…» desde otras apps, widget de nota rápida, ícono propio, accesos directos, web instalable que abre sin conexión, vista previa de links |
| 5 | v0.0.12 | Imágenes guardadas aparte (sin límite por nota), historial de versiones, exportar (PDF, .docx, .md, .txt, .json) e importar (.json, .md, .txt, .docx, .pdf, .html), notas bloqueadas con huella |
| — | v0.0.13 | Enviar a WhatsApp (texto con formato, imágenes, PDF/Word/txt como adjunto) |
| — | v0.0.14 | Sincronización reforzada: estado de verificación por nota, conexión real, cola de cambios pendientes, reintentos, «tirar para actualizar» y «Reintentar ahora» |
| — | v0.1.0 | Marca ANote..., vista compacta (1 a 5 líneas) y estándar con límite de 1/3, contraer/expandir, flecha de «más notas», formato .anote, «Copiar (o Enviar) Link» y pedidos de acceso al dueño |
| — | v0.1.1 | Ocultar notas de la pantalla principal (listado «Notas ocultables» con selección múltiple, Quitar del listado y Restaurar listado; marca [Oculta] y filtro «Excluir ocultas» en la búsqueda) y «Estadísticas e Info de la nota» |
| — | v0.1.2 | «Título automático» (menú lateral): a una nota nueva que se cierra sin título se le pone la primera frase, un prefijo configurable o prefijo + primera frase |
| — | v0.1.3 | **Tablas (Parte A)**: insertar eligiendo columnas × filas (grilla o − / +), barra de tabla, agregar/insertar/eliminar filas y columnas, alineación horizontal y vertical (celda, fila, columna o tabla), fila y columna de encabezado, duplicar/eliminar tabla, escribir arriba/debajo, pegar desde Excel/Sheets, desplazamiento lateral en el celular; exportar e importar tablas |
| — | v0.1.4 | **Tablas (Parte B1)**: ancho de columnas automático, iguales o manual (con − / + o un número, también en el celular), alto de filas automático, iguales o manual, copiar una fila o columna e insertarla con su contenido entre otras (también en otra tabla u otra nota), duplicar fila o columna, botón «↔ Tamaño» en la barra de tabla |
| — | v0.2.0 | **Tablas (Parte B2)**: color de fondo por celda, fila, columna o tabla (9 colores, en claro y oscuro, también en PDF y docx), ordenar las filas por una columna (A→Z, Z→A, números de menor a mayor y al revés; el encabezado no se mueve), menú al mantener apretada una celda en el celular (clic derecho en la PC) con color, copiar/insertar, duplicar, ordenar, tamaño y eliminar |
| — | v0.2.1 | **Dispositivos viejos (Parte 1)**: la app anda con las WebView de Android 5/6 actualizadas (Chromium 94 o más): colores de respaldo donde falta `color-mix`, snackbar y tarjetas sin `:has`, importar PDF con la versión «legacy» de pdfjs, recordatorios sin cierre en Android 5, aviso en español si la WebView es demasiado vieja (con enlace a Play Store) y Android/WebView del equipo en «Versión» |
| — | v0.2.2 | **Dispositivos viejos (Parte 2)**: el APK se instala desde **Android 5.0** (antes, desde Android 6); sigue siendo un solo APK para todos. La Release trae la tabla «¿Qué archivo bajar?» y la nota sobre la WebView |
| — | v0.2.3 | **Tablas**: siempre queda un renglón vacío debajo de una tabla (o imagen) que está al final de la nota, tocar debajo de la tabla abre el teclado en un renglón nuevo, y «Escribir arriba/debajo de la tabla» en el menú de la celda (mantener apretada) |
| — | v0.2.4 | **Tablas**: si la nota empieza con una tabla (o imagen), tocar entre el título y la tabla, o Enter en el título, crea un renglón arriba con el teclado abierto |
| — | v0.2.5 | **Atrapador de cierres**: si la app se cierra por un error, en vez de «Se ha detenido la aplicación» muestra el error con «Copiar» y «Enviar…» (para diagnosticar la tablet con Android 5.0) |
| — | v0.2.6 | **Android 5.0**: la app ya no se cierra al abrir (la barra de estado usaba una función que existe recién desde Android 6) |
| — | v0.2.7 | **Tablas: selección de celdas**: elegir celdas sueltas, filas y columnas (también mezcladas) tocándolas, con letras y números como en una planilla, rango, todo e invertir; copiar o cortar como bloque o como lista (para pegar en Excel, Sheets o WhatsApp), pegar sobre la selección (agrega filas y columnas si hace falta), color de fondo, alineación, negrita/cursiva/subrayado, borrar y eliminar filas o columnas. Funciona con el dedo en el celular y con Ctrl + clic en la PC |
| — | v0.2.8 | **App Links**: en Android, tocar el link de una nota («Copiar (o Enviar) Link») en WhatsApp, Gmail u otra app la abre directo en ANote en vez de la web. En Android 5 aparece «Abrir con…» para elegir |
| — | v0.3.0 | **Inicio de sesión con correo y contraseña propia de ANote**, conviviendo con Google: «Entrar con correo», «Crear cuenta» (nombre visible, contraseña fuerte, verificación del correo) y «Olvidé mi contraseña». «Seguridad de la cuenta» (menú lateral y panel de la cuenta): aviso para activar la Verificación en 2 Pasos de Google, pasar una cuenta de Google a contraseña propia sin perder nada (y volver atrás) y cambiar el nombre visible. Reglas nuevas: correo verificado para ver lo compartido y bloqueo de las sesiones de Google en las cuentas que pasaron a contraseña |
| — | v0.3.1 | **Correo y contraseña en el APK**: el panel de entrar o crear cuenta queda arriba del teclado y centra el campo; al volver a ANote después de tocar el link del correo, la verificación se comprueba sola |
| — | v0.3.2 | **Ocultar/mostrar por reglas, Etapa 1** (⋮ Menú → «Ocultar/mostrar por reglas»): en la pantalla principal, ocultar las notas que cumplan las reglas, o mostrar solo esas. Criterios: etiqueta, carpeta (con o sin subcarpetas), color, compartidas (que me compartieron, mías compartidas, solo las mías o de un dueño), sin carpeta o sin etiqueta, listas completas, sin cambios hace más de N días, bloqueadas con huella y creadas desde una plantilla. Con varias reglas: cualquiera o todas; las fijadas se ven siempre (opcional); interruptor para apagarlas. «Excluir ocultas» de la búsqueda también saca las ocultas por reglas |
| — | v0.3.3 | **Ocultar/mostrar por reglas, Etapa 2**: aviso en la pantalla principal («12 notas ocultas por reglas · Mostrar»): «Mostrar» las deja ver (marcadas «[Oculta por reglas]») hasta tocar «Ocultar» o cerrar la app, e interruptor rápido para apagar o prender las reglas. **Vistas con nombre** («Trabajo», «Hogar»): guardar las reglas con un nombre y cambiar entre ellas desde ⋮ Menú, el aviso o el panel; con una vista elegida, los cambios se guardan solos en ella, y «Sin vista» vuelve a las reglas sin nombre |
| — | v0.3.4 | **Cambiar la contraseña** desde ⋮ Menú → «Seguridad de la cuenta» (cuentas con contraseña propia de ANote): la actual, la nueva y repetirla; «No me acuerdo de la actual» manda el correo para elegir otra. Los otros dispositivos cierran la sesión solos. Además, un push que solo cambia documentos (.md) ya no corre el CI |
| — | v0.3.5 | **Tablas: anchos y altos al exportar**: el PDF y el docx respetan el ancho de las columnas (Automático según el contenido, Iguales o Manual, achicando si no entra en la hoja) y el alto mínimo de las filas |
| — | v0.3.6 | **Tablas: arrastrar para seleccionar un rango**: con «Seleccionar», apoyar el dedo un instante en una celda y arrastrar marca el rectángulo (se suma a lo ya elegido); deslizar enseguida sigue desplazando la nota. Con el mouse, apretar y arrastrar. Cerca del borde, la nota y la tabla se desplazan solas |
| — | v0.3.7 | **Tablas: combinar y separar celdas**: con «Seleccionar», marcar un rectángulo → «Combinar celdas» (junta el contenido de todas, como Word y Google Docs); «Separar celdas» desde el mismo menú, el menú de la celda o el panel de la tabla (las nuevas heredan color y alineación). En la PC, Ctrl + M. La selección toma las celdas combinadas enteras |
| — | v0.3.8 | **Tablas: operaciones con celdas combinadas**: eliminar filas o columnas que cruzan una combinada (se achica), insertar o duplicar una fila o columna en medio de una combinada (se agranda; conserva las combinadas de lo copiado), pegar agrandando la tabla y ordenar si las combinadas son solo a lo ancho (con alguna a lo alto, avisa) |
| — | v0.3.9 | **Tablas: exportar celdas combinadas**: el PDF y el docx (Word) las dibujan combinadas, con el ancho de sus columnas y el alto de sus filas (en el PDF, las filas de una combinada a lo alto van juntas en la página y, si no entran, la celda sigue en la siguiente). En md, txt y WhatsApp el contenido va en la primera casilla y las demás quedan vacías. El docx exportado vuelve a entrar a ANote con las combinadas y solo la fila de encabezado como encabezado. En el PDF, el texto que sigue a una tabla ya no queda pegado a su borde |
| — | v0.4.0 | **Administración de usuarios** (⋮ Menú → «Administración de usuarios», solo para el administrador): listado de los usuarios que abrieron ANote (nombre, correo, cómo entra, último uso, dispositivo y versión), con búsqueda y filtros; elegir uno, varios o todos para **cerrarles la sesión en todos sus dispositivos** o **pedirles pasar a la contraseña propia** (sugerido: aviso una vez por día; obligatorio: no pueden usar la app hasta terminar el cambio), quitar el pedido o quitarlos del listado. Reglas nuevas (`admins`, `directory`, `control`) |
| — | v0.4.1 | CI: la web se publica con un nombre de paquete por intento y reintenta sola si `deploy-pages` falla (arreglo traído de Planillas v0.0.2). Sin cambios en la app |
| — | v0.4.2 | Reglas de Firebase: `firestore.rules` incluye también el bloque de **Planillas** (usa el mismo proyecto), así el archivo es igual al de la consola y se puede pegar completo. Sin cambios en la app |
| — | v0.5.0 | **Leer el texto de una imagen (OCR)**: mantener apretada una imagen de la nota (o clic derecho en la PC) → «Leer el texto de la imagen…». Lee español e inglés dentro del dispositivo (la imagen no sale), con barra de progreso y «Cancelar»; el texto se puede corregir y después «Insertar debajo de la imagen», «Copiar» o crear una «Nota nueva». Anda mejor con texto impreso y nítido |
| — | v0.5.1 | Leer el texto de una imagen: arreglo para el APK (los datos de idioma van descomprimidos) |
| — | v0.5.2 | Reglas de Firebase: `firestore.rules` con el bloque de **Planillas** v0.0.12. Sin cambios en la app |
| — | v0.5.3 | **Nota nueva desde una foto** (⋮ Menú o mantener apretado +): sacar una foto o elegir una imagen; se crea la nota con la foto y se lee su texto con la foto original (mejor lectura), con la opción de dejar la foto o poner el texto en su lugar. Al compartir imágenes con ANote («Compartir con…»), «Leer el texto» las lee una por una. Mientras la app está abierta, las imágenes recién agregadas o compartidas se leen con la original |
| — | v0.5.4 | **Imágenes: ver en grande, copiar, guardar y enviar**: mantener apretada una imagen de la nota (o clic derecho en la PC) → «Ver en grande» (pellizcar o rueda para acercar, arrastrar, doble toque), «Copiar imagen» (pegarla en otra nota o en otra app), «Guardar en la galería» (APK: Imágenes › ANote) o «Descargar imagen» (web) y «Enviar imagen…». Pegar una imagen en una nota la agrega |
| — | v0.6.0 | **Dictado por voz (Parte 1)**: micrófono chico arriba del + (nota nueva dictada; también ⋮ Menú → «Nota nueva dictada (micrófono)…») y en la barra de la nota (dicta donde está el cursor o, si el teclado no estaba abierto, al final). Panel con el texto en vivo; al hacer una pausa (o con «Listo») el texto queda en la nota, con «Deshacer». En Android usa el reconocimiento de voz del equipo (la primera vez pide permiso del micrófono; sin conexión anda si está bajado el español); en la web, Chrome o Edge con conexión |
| — | v0.6.1 | **Dictado por voz (Parte 2): recordatorio a partir de la fecha dictada.** Si lo que dictás menciona una fecha («Pagar la luz el viernes», «Llamar a Juan mañana a las 18», «en 2 horas»), el panel propone el recordatorio con «Quitar», «Editar» o «Confirmar»; nunca se crea solo (en una casilla, el recordatorio es para la casilla). En el menú lateral, el nuevo **«Ajustes»** permite elegir si se propone siempre que haya una fecha (por defecto) o solo al empezar con «recordame…» (la palabra no queda en la nota), y la hora por defecto cuando se dice el día sin la hora |
| — | v0.6.2 | **Dictado por voz (Parte 3): audio original y acceso directo «Dictar nota».** Después de cada dictado, ANote pregunta si querés guardar el audio original en la nota (lo podés escuchar antes); si no contestás, te lo pregunta al salir de la nota. Queda como un reproductor debajo del texto dictado. Anda en la web (Chrome o Edge) y en el APK con Android 13 o más. Nuevo acceso directo **«Dictar nota»**: al mantener apretado el ícono de ANote, en el widget «Nota rápida» y en Ajustes (para ponerlo en la pantalla de inicio) |
| — | v0.6.3 | **Editor: Tab y casillas.** En la PC, **Tab** agrega una tabulación (con varios renglones elegidos, al principio de cada uno) y **Shift + Tab** la saca; en listas sigue anidando y en tablas pasa a la celda siguiente. **Casillas:** ahora quedan en el mismo renglón que el texto (antes la casilla quedaba sola arriba) y, con varios renglones elegidos, se pone una adelante de cada renglón con texto (otra vez «Casillas» las saca). Al exportar a Word, las tabulaciones salen como tabulaciones |
| — | v0.7.0 | **Editor: numeración de renglones y modo código.** En ⋮ de la nota: **«Numerar renglones»** (números en el margen izquierdo, por nota y solo para vos) y **«Modo código (resaltar)…»** para JavaScript, HTML, CSS, JSON, Python o SQL: letra de ancho fijo, sin corrector, colores según el lenguaje, Enter mantiene la sangría, botones para agregar/quitar tabulación en la barra y pegar/copiar renglón por renglón. El modo código es de la nota (lo ven todos los que la comparten). Al exportar, .md con bloque de código, Word con Consolas y PDF con Courier |
| — | v0.7.1 | **Modo código: 8 lenguajes más y botones de tabular.** Se suman TypeScript, Markdown, YAML, Bash, PowerShell, Java, Kotlin y XML (14 en total). En la barra, botones para **tabular hacia la izquierda y hacia la derecha** (siempre visibles): en listas con viñetas, numeradas o casillas cambian el nivel del renglón; en el resto corren el renglón. Una nota en Markdown se exporta a .md tal cual |
| — | v0.7.2 | **Modo código: plegar bloques y ver errores.** En el margen, una flecha en cada renglón que abre un bloque (llaves, etiquetas, sangría de Python/YAML, títulos de Markdown…) para plegarlo o desplegarlo; «⋯» al final del renglón plegado; «Plegar todo» y «Desplegar todo» en el menú del modo código (chip «</> Lenguaje»). Errores de sintaxis subrayados en rojo, con el número del renglón en rojo y el chip **«N errores»** (tocarlo lista cada error y lleva a su renglón): signos y comillas sin cerrar, JSON y XML mal formados, etiquetas HTML, sangría de Python y YAML, y JavaScript revisado por el navegador. Se pueden dejar de marcar (en ese dispositivo). Solo en la pantalla: la nota no cambia |
| — | v0.7.3 | **Renglones sin cortar.** Con «Numerar renglones», un botón nuevo en la barra de formato hace que cada renglón quede en una sola línea aunque sea más largo que la pantalla: se desliza hacia los costados para leerlo. Los números quedan fijos a la izquierda y, cuando no estás al principio, su columna se tiñe con una sombra para que se note. Es por nota y solo para vos |
| — | v0.7.4 | **Copiar formato y Texto de WhatsApp.** Nuevo **pincel** en la barra: tocalo donde está el formato que te gusta (negrita, cursiva, subrayado, tachado, título) y después elegí o tocá el texto donde ponerlo; con doble toque queda prendido para usarlo varias veces. Nuevo botón **«Texto de WhatsApp»**: lo que escribas o pegues con `*negrita*`, `_cursiva_`, `~tachado~` o ```` ```monoespaciado``` ```` se ve como en WhatsApp, y al copiarlo y pegarlo en WhatsApp llega con formato. Y en ⋮ de cualquier nota, **«Copiar como texto de WhatsApp»** pasa la nota (o lo elegido) al formato de WhatsApp |
| — | v0.7.5 | **Actualizaciones automáticas.** ANote... busca una versión nueva al abrirla, **al volver a ella** y cada media hora (antes solo al abrirla de cero). En el celular, la versión nueva **se descarga sola dentro de la app** (con Wi-Fi; con datos te avisa y la bajás con un toque) y queda lista: tocás **Instalar** y Android te pide confirmar. En **Ajustes → Actualizaciones** elegís si se descarga sola y tenés **«Buscar ahora»** |
| — | v0.7.6 | **Elegir texto arrastrando, más estable en el celular.** Al mantener apretada una palabra y arrastrar las manijas, la nota ya no salta sola por el teclado que se abre, y en el modo «Texto de WhatsApp» el texto ya no se corre debajo del dedo. |

Desde la v0.0.3, la app Android inicia sesión con Google (nativo) y sincroniza igual que la web. Desde la v0.3.0 también se puede entrar con correo y contraseña propia de ANote (en la web y en el APK, sin plugin nativo).

## Cómo funciona la sincronización

- Cada nota es un documento **Yjs**: título y contenido. Yjs combina los cambios de varios dispositivos
  sin perder ninguno, aunque se hayan hecho sin conexión.
- Copia local en IndexedDB: se puede editar sin conexión (con la página ya abierta).
- Firestore:
  - `notes/{id}`: resumen compartido (dueño, miembros, título, vista previa, casillas, miniatura)
  - `notes/{id}/updates/*`: cambios de Yjs; se compactan cuando pasan de 40
  - `users/{uid}/meta/{id}`: organización personal (color, fijada, papelera, numeración de renglones)
  - `security/{uid}`: marca «solo contraseña propia» (v0.3.0); la ponen o la quitan solo quienes entraron con la contraseña en los últimos 10 minutos
  - `admins/{uid}`, `directory/{uid}` y `control/{uid}` (v0.4.0): administradores (se crean a mano en la consola), ficha de cada usuario para el listado y pedidos del administrador (cerrar sesión, pasar a contraseña propia)
- Las reglas de seguridad están en `firestore.rules` (se pegan en la consola de Firebase cada vez que cambian).
- Compartir: `invites/{idNota}_{email}` guarda la invitación; al aceptarla, la persona se agrega a `memberIds` con el rol indicado.

## Cómo se publica

Todo lo hace `.github/workflows/ci.yml` en cada push a `main`:

| Marca en el mensaje del commit | Resultado |
|---|---|
| `[patch]`, `[minor]` o `[major]` | Web publicada + APK + **Release nueva** |
| sin marca (o `[skip release]`) | Web publicada + APK de prueba (en *Actions → Artifacts*), **sin Release** |

También se puede lanzar a mano: *Actions → CI → Run workflow* y elegir el tipo de Release.

## Notas técnicas

- `android-extra/`: ícono, splash, widget, accesos directos y el plugin nativo `IntentBridge` ("Compartir con…"); `patch-android.py` los aplica al proyecto que genera Capacitor en cada compilación.
- Imágenes (v0.5.4): «Copiar imagen» en el APK usa el plugin propio `Portapapeles` (archivo en la caché + `content://` del FileProvider de Capacitor); «Guardar en la galería» usa MediaStore en Android 10+ y, en Android 5 a 9, `Pictures/ANote` con el permiso `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion` 28). En la web: `navigator.clipboard.write` con PNG y descarga.
- Leer el texto de las imágenes (y de una foto nueva, desde la v0.5.3, con la cámara de Android a través de Capacitor, sin permiso de cámara): Tesseract.js (WebAssembly) dentro del dispositivo, con los datos de español e inglés incluidos en la app (`ocr-datos/`, copiados a `ocr/` al compilar).
- Vista previa de links: en el APK se descarga la página desde el teléfono; en la web se usa el servicio gratuito microlink.io (se puede desactivar desde el menú ⋮).

- El APK se firma con la clave fija guardada en los Secrets del repo (`ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`). Su SHA-1 está registrada en Firebase.
- `config/google-services.json` configura Firebase en Android (inicio de sesión nativo con Google).

- Para retomar el desarrollo: `DESARROLLO.md` (resumen) y `DESARROLLO-TECNICO.md` (detalle).
