-- Ediciones de datos (D-031, ADR-04). Solo soft delete (D-030): ninguna fila se borra físicamente.
CREATE TABLE IF NOT EXISTS ingesta (
  id uuid PRIMARY KEY,
  estado text NOT NULL CHECK (estado IN ('en_revision','publicada','reemplazada','rechazada','fallida')),
  creada_por text NOT NULL,
  creada_en timestamptz NOT NULL DEFAULT now(),
  publicada_en timestamptz,
  motivo_rechazo text,
  justificacion text,
  error text,
  reporte jsonb,
  archivos jsonb,
  deleted_at timestamptz
);
-- Solo puede haber una edición publicada vigente.
CREATE UNIQUE INDEX IF NOT EXISTS ingesta_una_publicada ON ingesta ((estado)) WHERE estado = 'publicada' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS inmueble (
  ingesta_id uuid NOT NULL REFERENCES ingesta(id),
  id_inmueble text NOT NULL,
  id_zona text,
  tipo_amenaza text,
  nivel_amenaza text,
  barrio text,
  localidad text,
  latitud double precision,
  longitud double precision,
  num_personas integer,
  coordenada_corregida boolean NOT NULL DEFAULT false,
  barrio_normalizado boolean NOT NULL DEFAULT false,
  dato_imputado boolean NOT NULL DEFAULT false,
  construccion_nueva boolean NOT NULL DEFAULT false,
  construccion_nueva_sin_visita boolean NOT NULL DEFAULT false,
  datos jsonb NOT NULL,
  deleted_at timestamptz,
  PRIMARY KEY (ingesta_id, id_inmueble)
);
CREATE INDEX IF NOT EXISTS inmueble_zona ON inmueble (ingesta_id, id_zona);

CREATE TABLE IF NOT EXISTS hogar (
  ingesta_id uuid NOT NULL REFERENCES ingesta(id),
  id_hogar text NOT NULL,
  id_inmueble text NOT NULL,
  num_personas integer,
  acepta_notificaciones boolean,
  datos jsonb NOT NULL,
  deleted_at timestamptz,
  PRIMARY KEY (ingesta_id, id_hogar)
);

CREATE TABLE IF NOT EXISTS zona_elemento (
  id bigserial PRIMARY KEY,
  ingesta_id uuid NOT NULL REFERENCES ingesta(id),
  id_zona text,
  geometria_tipo text,
  feature jsonb NOT NULL,
  deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS zona_elemento_ingesta ON zona_elemento (ingesta_id);

CREATE TABLE IF NOT EXISTS auditoria (
  id bigserial PRIMARY KEY,
  actor_id text NOT NULL,
  accion text NOT NULL,
  ingesta_id uuid,
  detalle jsonb,
  creado_en timestamptz NOT NULL DEFAULT now()
);
