# Contrato cartográfico preliminar · RF-01

> **Actualización 2026-12-09 (reto oficial).** Los contratos aplican al sample: inmuebles por `id_inmueble`, zonas por `id_zona`, WGS84. Ignorar `snapshotId` de custodios y `hazardScope` con nombres anteriores; usar `inundacion`, `deslizamiento`, `incendio_forestal`. El contrato HTTP vigente es `openapi.yaml`.

`GET /assets` entrega una página GeoJSON FeatureCollection de huellas Polygon o MultiPolygon, con coordenadas [longitud, latitud] WGS84 y anillos cerrados. La normalización se hace desde el CRS declarado por la fuente. Conservar original y procedencia en el inventario. Rechazar geometría vacía, inválida o transformada fuera de cobertura hasta revisión. [RFC 7946](https://www.rfc-editor.org/rfc/rfc7946)

| Campo | Semántica |
|---|---|
| id | Clave opaca estable dentro del inventario. Varias partes de una huella comparten un ID. |
| properties.zoneId, snapshotId | Zona principal y versión territorial consultada. |
| properties.hazardScope | Una de flood_overflow, landslide, vegetation_fire o all. |
| properties.score, level | Número entre 0 y 100 o null. Bajo, medio, alto y crítico se serializan como low, medium, high y critical. Si falta cobertura requerida, level=unknown, score=null. |
| properties.methodId, qualityFlags | Perfil aplicable y códigos estables para datos faltantes, escala o antigüedad. |
| properties.scenarioId | null en línea base. Si se compara, misma geometría e inventario y etiqueta hipotética en el visor. |

La colección expone snapshotId y nextCursor como miembros adicionales. El cursor opaco fija filtros, snapshot y orden por ID. Solicitar nuevo recorrido ante cambio de filtros. Página vacía válida con nextCursor=null. El servidor limita el área y el tamaño solicitado y distingue sin coincidencias de fuente indisponible. La lista de propiedades funciona como lista permitida. Los acuses y contactos pertenecen a otro límite de acceso.
