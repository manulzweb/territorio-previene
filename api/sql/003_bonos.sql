BEGIN;

CREATE TABLE IF NOT EXISTS familia_invitacion (
  token_hash char(64) PRIMARY KEY,
  ingesta_id uuid NOT NULL,
  id_hogar text NOT NULL,
  creada_por text NOT NULL,
  creada_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL DEFAULT (now() + interval '168 hours'),
  usos_restantes integer NOT NULL DEFAULT 1 CHECK (usos_restantes >= 0),
  deleted_at timestamptz,
  desactivado_por text,
  FOREIGN KEY (ingesta_id, id_hogar) REFERENCES household(ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS familia_vinculo (
  usuario_id text PRIMARY KEY,
  ingesta_id uuid NOT NULL,
  id_hogar text NOT NULL,
  deleted_at timestamptz,
  desactivado_por text,
  FOREIGN KEY (ingesta_id, id_hogar) REFERENCES household(ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS familia_consentimiento (
  ingesta_id uuid NOT NULL,
  id_hogar text NOT NULL,
  canal text NOT NULL CHECK (canal IN ('sms','whatsapp')),
  acepta boolean NOT NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  desactivado_por text,
  PRIMARY KEY (ingesta_id, id_hogar, canal),
  FOREIGN KEY (ingesta_id, id_hogar) REFERENCES household(ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS notificacion (
  id uuid PRIMARY KEY,
  ingesta_id uuid NOT NULL REFERENCES ingestion(id),
  id_zona text NOT NULL,
  nombre_zona text NOT NULL,
  canal text NOT NULL CHECK (canal IN ('sms','whatsapp')),
  tipo text NOT NULL CHECK (tipo IN ('alerta_zona','mensaje_hogares')),
  mensaje text NOT NULL,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','aprobada','enviada_simulada','fallida')),
  hogares_total integer NOT NULL CHECK (hogares_total >= 0),
  hogares_elegibles integer NOT NULL CHECK (hogares_elegibles BETWEEN 0 AND hogares_total),
  creada_en timestamptz NOT NULL DEFAULT now(),
  aprobada_en timestamptz,
  procedencia text NOT NULL DEFAULT 'simulacion_notificacion' CHECK (procedencia IN ('simulacion_notificacion','calculado')),
  deleted_at timestamptz,
  desactivado_por text
);

COMMIT;
