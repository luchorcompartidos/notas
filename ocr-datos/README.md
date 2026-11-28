# Datos de idioma para leer el texto de las imágenes (OCR)

`spa.traineddata.gz` y `eng.traineddata.gz`: modelos de Tesseract 4.0.0 *best_int* (solo LSTM), los mismos que
Tesseract.js baja por defecto (`@tesseract.js-data/<idioma>/4.0.0_best_int`). Copiados de la rama `gh-pages` de
<https://github.com/naptha/tessdata> (carpeta `4.0.0_best_int/`). Licencia Apache 2.0 (proyecto tesseract-ocr/tessdata).

`vite.config.js` (plugin `ocrFiles`) los copia a `dist/ocr/` junto con el worker y el núcleo de Tesseract.js.
Para sumar un idioma: copiar su `.traineddata.gz` acá, agregarlo en `OCR_FILES` y en `LANGS` de `src/ocr.js`.
