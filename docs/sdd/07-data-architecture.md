# Arquitectura de datos y modelo conceptual PostGIS

> **Actualización 2026-12-09 (reto oficial).** La Capa 1 (P0) usa el sample: unidad `id_inmueble`, 910 inmuebles únicos tras el Data Quality Pipeline, sin ediciones por custodio ni ingesta ArcGIS. Este documento describía la Capa 2, eliminada (D-027); queda solo como referencia histórica. Para 910 inmuebles PostGIS es opcional (ver DECISIONS, pendiente de aprobación). Prevalece `24-reto-oficial-y-sample.md`.

**Decisión técnica propuesta.** Consolidar una edición local y versionada antes de abrir el mapa al analista. La API lee exclusivamente una edición publicada. Pedir ArcGIS en cada interacción limitaría la demo a la disponibilidad de varios custodios y permitiría cambios de universo entre el antes y el después. El costo del corte es documentar su vigencia y mantener espacio para la versión anterior. [Fuentes y restricciones](../research/official-data-sources.md).

## Entidades, relaciones y claves

|Entidad lógica|Grano y clave|Atributos o restricciones de interés|
|---|---|---|
|Fuente / edición|Un custodio publica N ediciones por activo; versión y digest identifican el corte|URI de origen, capa, licencia y atribución, fecha de observación o desconocida, adquisición UTC, CRS original, diccionario y estado de admisión.|
|Snapshot|Conjunto inmutable de ediciones y reglas de transformación|ID, hash del manifiesto, fecha de publicación y responsable. Solo una versión activa para nuevas consultas.|
|Construcción|Una huella lógica por snapshot e ID opaco; origen 310|MultiPolygon métrico, estado vigente, atributos físicos depurados, procedencia por atributo. globalid nativo en zona interna con revisión de estabilidad entre cortes. Un ID de ArcGIS identifica la fila de una edición.|
|Unidad de construcción / características|0..N unidades por construcción y características relacionadas|Conservar tablas de relación y cardinalidad observada. Para uso residencial o conservación, validar join con 505 y definir agregación por regla física. Identificar conflictos y evitar multiplicar el conteo de huellas.|
|Zona y manzana censal|Una geometría por edición y clave territorial|Tipo y fuente de zona. Usar barrio 91 o zona oficial del reto. Separar manzana estadística DANE, manzana catastral y barrio. Contexto social con código, año, numerador, denominador y estado de reserva.|
|Amenaza y observación|Una geometría temática por edición/amenaza/clave y observaciones con fecha propia|Dominio original, fenómeno, clase, escala, método y vigencia. Puntos térmicos en tabla temporal de observaciones, sin herencia de clase de amenaza.|
|Cruce territorial|Por construcción, snapshot y zona/manzana/fragmento de amenaza|Área compartida, proporción, regla de asignación, ambigüedad, motivo de exclusión. Materializar índices espaciales GiST y claves compuestas por versión.|
|Evaluación|Una salida por snapshot, versión del modelo, construcción y amenaza|Puntaje opcional, clase, contribuciones H/F/S, entradas faltantes e ID del cálculo. Guardar agregado multiamenaza y cobertura según [motor](09-risk-engine.md).|
|Plan, escenario y resultado|Un plan con N medidas elegibles; un escenario referencia exactamente una línea base|Presupuesto, costos, supuestos, restricciones, universo de IDs y puntajes proyectados. Comparar únicamente pares compatibles y congelar conteos y exclusiones al aprobar.|
|Asociación autorizada|Uno o más vínculos entre hogar de prueba, zona/huella y referencia de contacto|Esquema restringido de mensajería. El número de hogares censados nunca genera destinatarios. Consentimiento por canal, finalidad, vencimiento y revocación.|
|Campaña y entrega|Por versión aprobada, destinatario y canal elegidos|Outbox, clave de deduplicación, intentos, estado del proveedor y bitácora según [notificaciones](11-notification-engine.md). El mapa público no accede a estas tablas.|

## Ingestión prevista

1. Catalogar y guardar en área de tránsito únicamente archivos permitidos y campos necesarios. Crear manifiesto con bbox, filtro, instantes de lectura, digest, conteos esperados y responsable. Preferir un paquete del organizador si se confirma su versión y licencia.
2. Reproyectar desde el CRS declarado con transformación registrada. Conservar identidad y representación original restringida según licencia. Almacenar geometrías analíticas en EPSG:9377 (metros); usar EPSG:4326 para GeoJSON. Fijar versiones de las bibliotecas de transformación. 
3. Tipar, depurar y reconciliar relaciones. Preparar huellas vigentes y límites independientes. Construcción representa edificio físico en la demo. Acordar si el reto exige conteo de predios jurídicos; en ese caso validar el puente 603/500 y cambiar explícitamente unidad y métricas.
4. Materializar cruces y evaluación de cobertura. Publicar atómicamente el puntero al nuevo snapshot solo si pasa el [control de calidad](../research/data-quality.md). Si cambia un insumo mientras se captura, repetir la extracción afectada y los derivados. Una repetición del mismo manifiesto debe dar las mismas filas y hashes.
5. Servir vistas con lista blanca para RF-01 y RF-02. Los planes y campañas conservan su snapshot. Ante reversión, retornar el puntero al último corte aceptado, mostrar su fecha y exigir nueva revisión de los borradores que quedaron obsoletos.

**Validación pendiente.** Las cardinalidades 305–310–505, tipos residenciales, derechos de copia y disponibilidad de la muestra constituyen condiciones de admisión. Para dos barrios de demo medir y comunicar número total, evaluables y omitidos por cada amenaza. [Pruebas a repetir](../research/api-verification.md).
