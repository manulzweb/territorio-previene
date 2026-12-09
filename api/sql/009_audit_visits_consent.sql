-- 008 · Audit log, field visits and Ley 1581 consent (feature/audit-reports-field).
-- Soft delete only (D-030): no table here is ever deleted from; audit_log and consent_record are append-only.

-- ---------- Audit log ----------
-- Who did what, on which entity, with which outcome. Request bodies are never stored (privacy, Ley 1581).
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS actor_role text;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS entity_type text;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS entity_id text;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS outcome text;
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_outcome_check;
ALTER TABLE audit_log ADD CONSTRAINT audit_log_outcome_check CHECK (outcome IS NULL OR outcome IN ('success','failure'));
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON audit_log (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_action_idx ON audit_log (action, created_at DESC);

CREATE OR REPLACE FUNCTION audit_log_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only' USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS audit_log_no_update ON audit_log;
CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();

-- ---------- Field zone assignment ----------
-- A field user works the zones a planner assigned (contract `assignFieldZone`). Reassigning soft-deletes the old row.
CREATE TABLE IF NOT EXISTS field_assignment (
  id bigserial PRIMARY KEY,
  user_id text NOT NULL,
  zone_id text NOT NULL,
  assigned_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deactivated_by text
);
CREATE UNIQUE INDEX IF NOT EXISTS field_assignment_active ON field_assignment (user_id) WHERE deleted_at IS NULL;

-- ---------- Field visits ----------
CREATE TABLE IF NOT EXISTS field_visit (
  id uuid PRIMARY KEY,
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  property_id text NOT NULL,
  zone_id text,
  visited_by text NOT NULL,
  visited_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  observed_structural_state text CHECK (observed_structural_state IS NULL
    OR observed_structural_state IN ('good','fair','poor','unknown')),
  latitude double precision CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  longitude double precision CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  accuracy_m double precision CHECK (accuracy_m IS NULL OR accuracy_m >= 0),
  -- Distance between the captured position and the property coordinates (null if either is missing).
  distance_to_property_m double precision,
  deleted_at timestamptz,
  deactivated_by text,
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  FOREIGN KEY (ingestion_id, property_id) REFERENCES property(ingestion_id, property_id)
);
CREATE INDEX IF NOT EXISTS field_visit_property_idx ON field_visit (ingestion_id, property_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS field_visit_zone_idx ON field_visit (ingestion_id, zone_id) WHERE deleted_at IS NULL;

-- Photos live apart from the visit row so lists never load the bytes. EXIF is stripped before storing.
CREATE TABLE IF NOT EXISTS field_visit_photo (
  id uuid PRIMARY KEY,
  visit_id uuid NOT NULL REFERENCES field_visit(id),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  sha256 char(64) NOT NULL,
  content bytea NOT NULL,
  uploaded_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deactivated_by text
);
CREATE INDEX IF NOT EXISTS field_visit_photo_visit_idx ON field_visit_photo (visit_id) WHERE deleted_at IS NULL;

-- ---------- Ley 1581 de 2012 consent ----------
-- Privacy notice versions (Decreto 1377 de 2013: the holder must be informed of purpose and rights before consenting).
CREATE TABLE IF NOT EXISTS consent_policy (
  version text PRIMARY KEY,
  purpose text NOT NULL,
  text_es text NOT NULL,
  text_sha256 char(64) NOT NULL,
  effective_from timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

INSERT INTO consent_policy (version, purpose, text_es, text_sha256)
SELECT '2026-12-v1', 'risk_notifications', t, encode(sha256(convert_to(t, 'UTF8')), 'hex')
FROM (SELECT
  'Autorizo de manera previa, expresa e informada a la Alcaldía, como responsable del tratamiento, para usar el número '
  || 'de contacto de mi hogar con la única finalidad de enviarme alertas y mensajes preventivos sobre riesgo de desastres '
  || '(Ley 1523 de 2012). Mis datos se tratan según la Ley 1581 de 2012 y el Decreto 1377 de 2013: puedo conocer, '
  || 'actualizar, rectificar y suprimir mis datos, revocar esta autorización en cualquier momento desde la ficha de mi '
  || 'hogar o con el equipo de campo, y presentar quejas ante la Superintendencia de Industria y Comercio. '
  || 'La respuesta es facultativa y no condiciona ningún apoyo del programa.' AS t) s
ON CONFLICT (version) DO NOTHING;

-- Append-only ledger: every grant or revocation, with the notice version and how it was captured (proof of consent).
CREATE TABLE IF NOT EXISTS consent_record (
  id bigserial PRIMARY KEY,
  ingestion_id uuid NOT NULL,
  household_id text NOT NULL,
  -- email: added by 008_message_queue (feature/message-queue); always needs explicit consent.
  channel text NOT NULL CHECK (channel IN ('sms','whatsapp','email')),
  purpose text NOT NULL DEFAULT 'risk_notifications',
  accepted boolean NOT NULL,
  policy_version text REFERENCES consent_policy(version),
  source text NOT NULL CHECK (source IN ('family_portal','field_visit','imported')),
  captured_by text,
  visit_id uuid REFERENCES field_visit(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (ingestion_id, household_id) REFERENCES household(ingestion_id, household_id)
);
CREATE INDEX IF NOT EXISTS consent_record_latest_idx
  ON consent_record (ingestion_id, household_id, channel, purpose, created_at DESC, id DESC);

DROP TRIGGER IF EXISTS consent_record_no_update ON consent_record;
CREATE TRIGGER consent_record_no_update BEFORE UPDATE OR DELETE ON consent_record
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();

-- Consent changed from the family portal (family_consent, owned by the notifications module) is mirrored to the
-- ledger with the current notice version. Writers that record their own entry set app.consent_ledger_written='on'.
CREATE OR REPLACE FUNCTION family_consent_to_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF coalesce(current_setting('app.consent_ledger_written', true), '') = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.accepted IS NOT DISTINCT FROM OLD.accepted
     AND (NEW.deleted_at IS NULL) = (OLD.deleted_at IS NULL) THEN
    RETURN NEW;
  END IF;
  INSERT INTO consent_record (ingestion_id, household_id, channel, accepted, policy_version, source)
  VALUES (NEW.ingestion_id, NEW.household_id, NEW.channel, NEW.accepted AND NEW.deleted_at IS NULL,
    (SELECT version FROM consent_policy WHERE deleted_at IS NULL AND effective_from <= now()
      ORDER BY effective_from DESC LIMIT 1),
    'family_portal');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS family_consent_ledger ON family_consent;
CREATE TRIGGER family_consent_ledger AFTER INSERT OR UPDATE ON family_consent
  FOR EACH ROW EXECUTE FUNCTION family_consent_to_ledger();
