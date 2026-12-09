BEGIN;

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
  FOREIGN KEY (ingestion_id, household_id) REFERENCES hogar(ingesta_id, id_hogar)
);

CREATE TABLE IF NOT EXISTS family_link (
  user_id text PRIMARY KEY,
  ingestion_id uuid NOT NULL,
  household_id text NOT NULL,
  deleted_at timestamptz,
  deactivated_by text,
  FOREIGN KEY (ingestion_id, household_id) REFERENCES hogar(ingesta_id, id_hogar)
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
  FOREIGN KEY (ingestion_id, household_id) REFERENCES hogar(ingesta_id, id_hogar)
);

CREATE TABLE IF NOT EXISTS notification (
  id uuid PRIMARY KEY,
  ingestion_id uuid NOT NULL REFERENCES ingesta(id),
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

COMMIT;
