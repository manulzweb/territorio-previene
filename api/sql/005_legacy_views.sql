-- 005 · TEMPORARY compatibility views with the old Spanish names, for code not yet migrated to NAMING.md
-- (codex-api-bonus: src/familia, src/notificaciones, src/alertas). They are plain renames, so Postgres keeps them
-- updatable (UPDATE hogar / INSERT INTO auditoria keep working). Columns with translated values are read-only.
-- Drop this file (and add a migration that drops the views) once those modules use the English tables.

CREATE OR REPLACE VIEW ingesta AS
SELECT id,
       CASE status WHEN 'draft' THEN 'borrador' WHEN 'in_review' THEN 'en_revision' WHEN 'published' THEN 'publicada'
                   WHEN 'replaced' THEN 'reemplazada' WHEN 'rejected' THEN 'rechazada' WHEN 'failed' THEN 'fallida' END AS estado,
       created_by AS creada_por, created_at AS creada_en, published_at AS publicada_en,
       rejection_reason AS motivo_rechazo, justification AS justificacion, error, report AS reporte, files AS archivos, deleted_at
  FROM ingestion;

CREATE OR REPLACE VIEW inmueble AS
SELECT ingestion_id AS ingesta_id, property_id AS id_inmueble, zone_id AS id_zona,
       CASE hazard_type WHEN 'flood' THEN 'inundacion' WHEN 'landslide' THEN 'deslizamiento'
                        WHEN 'wildfire' THEN 'incendio_forestal' ELSE hazard_type END AS tipo_amenaza,
       CASE hazard_level WHEN 'low' THEN 'baja' WHEN 'medium' THEN 'media' WHEN 'high' THEN 'alta' ELSE hazard_level END AS nivel_amenaza,
       neighborhood AS barrio, locality AS localidad, latitude AS latitud, longitude AS longitud, people_count AS num_personas,
       coordinates_corrected AS coordenada_corregida, neighborhood_normalized AS barrio_normalizado, is_imputed AS dato_imputado,
       new_construction AS construccion_nueva, new_construction_unvisited AS construccion_nueva_sin_visita,
       data AS datos, deleted_at
  FROM property;

CREATE OR REPLACE VIEW hogar AS
SELECT ingestion_id AS ingesta_id, household_id AS id_hogar, property_id AS id_inmueble, people_count AS num_personas,
       accepts_notifications AS acepta_notificaciones, data AS datos, deleted_at
  FROM household;

-- `feature.properties` gets the Spanish keys back (id_zona, nombre_zona, umbral_lluvia_mm_h, elemento, ...).
CREATE OR REPLACE VIEW zona_elemento AS
SELECT id, ingestion_id AS ingesta_id, zone_id AS id_zona, geometry_type AS geometria_tipo,
       jsonb_set(feature, '{properties}', coalesce(feature->'properties', '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
         'id_zona', feature #> '{properties,zoneId}',
         'nombre_zona', feature #> '{properties,zoneName}',
         'tipo_amenaza', CASE feature #>> '{properties,hazardType}' WHEN 'flood' THEN 'inundacion' WHEN 'landslide' THEN 'deslizamiento'
                           WHEN 'wildfire' THEN 'incendio_forestal' END,
         'nivel_amenaza', CASE feature #>> '{properties,hazardLevel}' WHEN 'low' THEN 'baja' WHEN 'medium' THEN 'media' WHEN 'high' THEN 'alta' END,
         'fuente', feature #> '{properties,hazardSource}',
         'localidad', feature #> '{properties,locality}',
         'barrios', feature #> '{properties,neighborhoods}',
         'umbral_lluvia_mm_h', feature #> '{properties,rainThresholdMmH}',
         'elemento', CASE feature #>> '{properties,element}' WHEN 'zone' THEN 'zona' WHEN 'watercourse' THEN 'cauce' END
       ))) AS feature,
       deleted_at
  FROM zone_feature;

CREATE OR REPLACE VIEW auditoria AS
SELECT id, actor_id, action AS accion, ingestion_id AS ingesta_id, details AS detalle, created_at AS creado_en
  FROM audit_log;
