# 08 · Geoespacial

El sample usa WGS84 (EPSG:4326), igual que el GeoJSON. No hace falta reproyectar para el mapa.

- **Validación de zona:** cada inmueble debe caer dentro del polígono de su `id_zona` (point-in-polygon); si no, se marca para revisión. Las coordenadas invertidas se detectan por el bbox de las zonas (T02).
- **Cauces:** líneas (7 elementos) se dibujan como capa; `distancia_cauce_m` viene precalculada en el sample.
- **Salida:** GeoJSON con IDs estables (`id_inmueble`, `id_zona`) y solo atributos permitidos al rol (público: agregados).
- **Futuro:** con datos reales habría que fijar CRS métrico para áreas y distancias; fuera del alcance evaluado.
