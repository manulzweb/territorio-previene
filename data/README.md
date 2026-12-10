# Datos de evaluación

[`official-sample/`](official-sample/) contiene los diez archivos extraídos sin cambios del ZIP sintético enviado por Susie el 10 de diciembre de 2026, `sample_datos_reto_prevencion (1).zip`.

SHA-256 del ZIP recibido: `24ac376bc43963d0a1ff56fb429b164669416d798641dcf707e14478d3bd7678`.

El arranque importa `inmuebles.csv`, `hogares.csv` y `zonas_amenaza.geojson` con el pipeline normal. El CSV de inmuebles trae 915 filas y 910 identificadores distintos. Hay 1.220 hogares, 4.560 personas y 35 elementos GeoJSON. El Excel consolida las tablas del enunciado. Los cuatro CSV de lluvia, eventos, estaciones y costos coinciden byte por byte con las copias de ejecución en `api/data/`.

Los datos representan inmuebles, hogares y zonas ficticios. El [README original](official-sample/README.md) documenta los archivos y los nombres de columnas.
