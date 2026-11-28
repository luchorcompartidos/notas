# Prueba de leer el texto de una imagen (OCR)

`bash pruebas/ocr/correr.sh` arma `src/ocr.js` con Tesseract.js **real** (código fuente de GitHub, el worker armado con
`esbuild` y unos reemplazos chicos en `shims/` para las dependencias que en la app vienen de npm), lo corre en Chrome sin
interfaz con una imagen de un ticket (`imagen.py`) y muestra: si hay SIMD, cancelar a mitad (`rc: null`), el texto leído
con su confianza, y el tiempo de una segunda lectura con el worker ya cargado. En la app el worker es el `dist/worker.min.js`
del paquete de npm (lo copia `vite.config.js`).

Resultado 2026-11-28 (v0.5.0): texto exacto (acentos, «¡», $ y montos con coma), confianza 91 %, segunda lectura ~0,6 s.
