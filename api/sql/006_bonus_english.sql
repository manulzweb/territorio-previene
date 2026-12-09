CREATE TABLE IF NOT EXISTS family_invitation (
  token_hash char(64) PRIMARY KEY,
  ingestion_id uuid NOT NULL,
  household_id text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '168 hours'),
  remaining_uses integer NOT NULL DEFAULT 1 CHECK (remaining_uses >= 0),
  deleted_at timestamptz,
  deactivated_by text,
  FOREIGN KEY (ingestion_id, household_id) REFERENCES household(ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS family_link (
  user_id text PRIMARY KEY,
  ingestion_id uuid NOT NULL,
  household_id text NOT NULL,
  deleted_at timestamptz,
  deactivated_by text,
  FOREIGN KEY (ingestion_id, household_id) REFERENCES household(ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS family_consent (
  ingestion_id uuid NOT NULL,
  household_id text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('sms','whatsapp')),
  accepted boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deactivated_by text,
  PRIMARY KEY (ingestion_id, household_id, channel),
  FOREIGN KEY (ingestion_id, household_id) REFERENCES household(ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS notification (
  id uuid PRIMARY KEY,
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  zone_id text NOT NULL,
  zone_name text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('sms','whatsapp')),
  type text NOT NULL CHECK (type IN ('zone_alert','household_message')),
  message text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','sent_simulated','failed')),
  households_total integer NOT NULL CHECK (households_total >= 0),
  households_eligible integer NOT NULL CHECK (households_eligible BETWEEN 0 AND households_total),
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  provenance text NOT NULL DEFAULT 'notification_simulation' CHECK (provenance IN ('notification_simulation','calculated')),
  deleted_at timestamptz,
  deactivated_by text
);


-- Preserve invitations, consent and notification history from migration 003.
INSERT INTO family_invitation (token_hash, ingestion_id, household_id, created_by, created_at, expires_at, remaining_uses, deleted_at, deactivated_by)
SELECT token_hash, ingesta_id, id_hogar, creada_por, creada_en, vence_en, usos_restantes, deleted_at, desactivado_por
FROM familia_invitacion ON CONFLICT DO NOTHING;

INSERT INTO family_link (user_id, ingestion_id, household_id, deleted_at, deactivated_by)
SELECT usuario_id, ingesta_id, id_hogar, deleted_at, desactivado_por FROM familia_vinculo ON CONFLICT DO NOTHING;

INSERT INTO family_consent (ingestion_id, household_id, channel, accepted, updated_at, deleted_at, deactivated_by)
SELECT ingesta_id, id_hogar, canal, acepta, actualizado_en, deleted_at, desactivado_por
FROM familia_consentimiento ON CONFLICT DO NOTHING;

INSERT INTO notification (id, ingestion_id, zone_id, zone_name, channel, type, message, status, households_total,
  households_eligible, created_at, approved_at, provenance, deleted_at, deactivated_by)
SELECT id, ingesta_id, id_zona, nombre_zona, canal,
  CASE tipo WHEN 'alerta_zona' THEN 'zone_alert' ELSE 'household_message' END, mensaje,
  CASE estado WHEN 'borrador' THEN 'draft' WHEN 'aprobada' THEN 'approved'
    WHEN 'enviada_simulada' THEN 'sent_simulated' ELSE 'failed' END,
  hogares_total, hogares_elegibles, creada_en, aprobada_en,
  CASE procedencia WHEN 'simulacion_notificacion' THEN 'notification_simulation' ELSE 'calculated' END,
  deleted_at, desactivado_por
FROM notificacion ON CONFLICT DO NOTHING;
