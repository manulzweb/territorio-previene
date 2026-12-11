# Línea base pública

Las cinco capturas muestran la ruta `/` del entorno local en modo simulación. En esta ejecución la API confirmó que no había una edición publicada. Chromium y Playwright capturaron el estado vacío en 1440×900, 1024×768, 768×1024, 390×844 y 320×720.

En 320 px el encabezado corta el enlace «Iniciar sesión» en el borde derecho. En 390 px el enlace es visible en dos líneas, mientras que el distintivo quiebra «OFICIAL-1». El viewport de 390 px muestra la leyenda de riesgo sobre un mapa sin resultados publicados. Estos hallazgos corresponden al estado vacío, no a un mapa poblado.

El checker de Design Taste se ejecutó con el Chromium disponible en el entorno. La configuración de su helper SUID impidió el arranque inicial. Para la URL local de la aplicación se usó un wrapper temporal que pasó `--no-sandbox` sin modificar el checker. La opción de capturas del checker abortó al intentar leer `sections` cuando no había un contenedor `.wrap`. Las capturas de este directorio proceden de Playwright y el JSON de una ejecución separada del checker sin `--shots`.

La ejecución de cinco resoluciones terminó con código 1 por hallazgos. Reportó `container: no .wrap` en las cinco resoluciones y `overflow-x` a 320 px. El requisito de `.wrap` pertenece a la plantilla de Taste, por lo que limita su cobertura sobre la aplicación actual. La captura de Playwright reproduce el recorte del encabezado a 320 px.
