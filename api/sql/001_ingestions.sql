-- 001 · Data editions (D-031, ADR-04). Soft delete only (D-030): no row is ever physically deleted.
-- Names: docs/coordination/NAMING.md §9. Idempotent.
--
-- Legacy databases created with the Spanish schema (ingesta, inmueble, hogar, zona_elemento, auditoria) are
-- renamed in place so their data is kept; fresh databases get the English schema directly.

DO $$
BEGIN
  -- Only a real legacy table (relkind 'r'); after 005 `ingesta` is a compatibility view.
  IF to_regclass('public.ingestion') IS NULL
     AND (SELECT relkind FROM pg_class WHERE oid = to_regclass('public.ingesta')) = 'r' THEN
    -- ingesta -> ingestion
    ALTER TABLE ingesta DROP CONSTRAINT IF EXISTS ingesta_estado_check;
    DROP INDEX IF EXISTS ingesta_una_publicada;
    ALTER TABLE ingesta RENAME TO ingestion;
    ALTER TABLE ingestion RENAME COLUMN estado TO status;
    ALTER TABLE ingestion RENAME COLUMN creada_por TO created_by;
    ALTER TABLE ingestion RENAME COLUMN creada_en TO created_at;
    ALTER TABLE ingestion RENAME COLUMN publicada_en TO published_at;
    ALTER TABLE ingestion RENAME COLUMN motivo_rechazo TO rejection_reason;
    ALTER TABLE ingestion RENAME COLUMN justificacion TO justification;
    ALTER TABLE ingestion RENAME COLUMN reporte TO report;
    ALTER TABLE ingestion RENAME COLUMN archivos TO files;
    UPDATE ingestion SET status = CASE status
      WHEN 'borrador' THEN 'draft' WHEN 'en_revision' THEN 'in_review' WHEN 'publicada' THEN 'published'
      WHEN 'reemplazada' THEN 'replaced' WHEN 'rechazada' THEN 'rejected' WHEN 'fallida' THEN 'failed' ELSE status END;

    -- inmueble -> property
    ALTER TABLE inmueble RENAME TO property;
    ALTER TABLE property RENAME COLUMN ingesta_id TO ingestion_id;
    ALTER TABLE property RENAME COLUMN id_inmueble TO property_id;
    ALTER TABLE property RENAME COLUMN id_zona TO zone_id;
    ALTER TABLE property RENAME COLUMN tipo_amenaza TO hazard_type;
    ALTER TABLE property RENAME COLUMN nivel_amenaza TO hazard_level;
    ALTER TABLE property RENAME COLUMN barrio TO neighborhood;
    ALTER TABLE property RENAME COLUMN localidad TO locality;
    ALTER TABLE property RENAME COLUMN latitud TO latitude;
    ALTER TABLE property RENAME COLUMN longitud TO longitude;
    ALTER TABLE property RENAME COLUMN num_personas TO people_count;
    ALTER TABLE property RENAME COLUMN coordenada_corregida TO coordinates_corrected;
    ALTER TABLE property RENAME COLUMN barrio_normalizado TO neighborhood_normalized;
    ALTER TABLE property RENAME COLUMN dato_imputado TO is_imputed;
    ALTER TABLE property RENAME COLUMN construccion_nueva TO new_construction;
    ALTER TABLE property RENAME COLUMN construccion_nueva_sin_visita TO new_construction_unvisited;
    ALTER TABLE property RENAME COLUMN datos TO data;
    ALTER INDEX IF EXISTS inmueble_zona RENAME TO property_zone_idx;
    UPDATE property SET
      hazard_type = CASE hazard_type WHEN 'inundacion' THEN 'flood' WHEN 'deslizamiento' THEN 'landslide'
                                     WHEN 'incendio_forestal' THEN 'wildfire' ELSE hazard_type END,
      hazard_level = CASE hazard_level WHEN 'baja' THEN 'low' WHEN 'media' THEN 'medium' WHEN 'alta' THEN 'high' ELSE hazard_level END;

    -- hogar -> household
    ALTER TABLE hogar RENAME TO household;
    ALTER TABLE household RENAME COLUMN ingesta_id TO ingestion_id;
    ALTER TABLE household RENAME COLUMN id_hogar TO household_id;
    ALTER TABLE household RENAME COLUMN id_inmueble TO property_id;
    ALTER TABLE household RENAME COLUMN num_personas TO people_count;
    ALTER TABLE household RENAME COLUMN acepta_notificaciones TO accepts_notifications;
    ALTER TABLE household RENAME COLUMN datos TO data;

    -- zona_elemento -> zone_feature (feature properties keep the source keys in legacy rows)
    ALTER TABLE zona_elemento RENAME TO zone_feature;
    ALTER TABLE zone_feature RENAME COLUMN ingesta_id TO ingestion_id;
    ALTER TABLE zone_feature RENAME COLUMN id_zona TO zone_id;
    ALTER TABLE zone_feature RENAME COLUMN geometria_tipo TO geometry_type;
    ALTER INDEX IF EXISTS zona_elemento_ingesta RENAME TO zone_feature_ingestion_idx;
    ALTER SEQUENCE IF EXISTS zona_elemento_id_seq RENAME TO zone_feature_id_seq;

    -- auditoria -> audit_log
    ALTER TABLE auditoria RENAME TO audit_log;
    ALTER TABLE audit_log RENAME COLUMN accion TO action;
    ALTER TABLE audit_log RENAME COLUMN ingesta_id TO ingestion_id;
    ALTER TABLE audit_log RENAME COLUMN detalle TO details;
    ALTER TABLE audit_log RENAME COLUMN creado_en TO created_at;
    ALTER SEQUENCE IF EXISTS auditoria_id_seq RENAME TO audit_log_id_seq;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS ingestion (
  id uuid PRIMARY KEY,
  status text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  rejection_reason text,
  justification text,
  error text,
  report jsonb,
  files jsonb,
  deleted_at timestamptz
);
ALTER TABLE ingestion DROP CONSTRAINT IF EXISTS ingestion_status_check;
ALTER TABLE ingestion ADD CONSTRAINT ingestion_status_check
  CHECK (status IN ('draft','in_review','published','replaced','rejected','failed'));
-- Only one current published edition.
CREATE UNIQUE INDEX IF NOT EXISTS ingestion_single_published ON ingestion ((status)) WHERE status = 'published' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS property (
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  property_id text NOT NULL,
  zone_id text,
  hazard_type text,
  hazard_level text,
  neighborhood text,
  locality text,
  latitude double precision,
  longitude double precision,
  people_count integer,
  coordinates_corrected boolean NOT NULL DEFAULT false,
  neighborhood_normalized boolean NOT NULL DEFAULT false,
  is_imputed boolean NOT NULL DEFAULT false,
  new_construction boolean NOT NULL DEFAULT false,
  new_construction_unvisited boolean NOT NULL DEFAULT false,
  -- Clean pipeline row. Keys are still the source column names (NAMING.md §8.1, pending: see claude-backend.md).
  data jsonb NOT NULL,
  deleted_at timestamptz,
  PRIMARY KEY (ingestion_id, property_id)
);
CREATE INDEX IF NOT EXISTS property_zone_idx ON property (ingestion_id, zone_id);

CREATE TABLE IF NOT EXISTS household (
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  household_id text NOT NULL,
  property_id text NOT NULL,
  people_count integer,
  accepts_notifications boolean,
  data jsonb NOT NULL,
  deleted_at timestamptz,
  PRIMARY KEY (ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS zone_feature (
  id bigserial PRIMARY KEY,
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  zone_id text,
  geometry_type text,
  -- GeoJSON feature; `properties` keys in English (NAMING.md §8.3).
  feature jsonb NOT NULL,
  deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS zone_feature_ingestion_idx ON zone_feature (ingestion_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  actor_id text NOT NULL,
  action text NOT NULL,
  ingestion_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
