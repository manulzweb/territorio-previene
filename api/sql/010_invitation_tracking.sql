-- 010 · Family invitation tracking: stable id (never the token), used_at, revoked_at and list indexes.
-- The token itself is never stored (only its SHA-256 hash). Soft delete only (D-030). Idempotent.
ALTER TABLE family_invitation ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE family_invitation ADD COLUMN IF NOT EXISTS used_at timestamptz;
ALTER TABLE family_invitation ADD COLUMN IF NOT EXISTS revoked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS family_invitation_id_idx ON family_invitation (id);
CREATE INDEX IF NOT EXISTS family_invitation_household_idx ON family_invitation (ingestion_id, household_id, created_at DESC);

-- Rows soft-deleted before this migration with uses left were revoked; rows with no uses left were consumed.
UPDATE family_invitation SET revoked_at = deleted_at WHERE deleted_at IS NOT NULL AND remaining_uses > 0 AND revoked_at IS NULL;
UPDATE family_invitation SET used_at = created_at WHERE remaining_uses = 0 AND used_at IS NULL;
