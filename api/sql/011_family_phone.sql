-- Family mobile numbers (verified with a one-time code) and delivery status of outbound messages.
-- Privacy (Ley 1581): the number is stored encrypted (AES-256-GCM, key from PHONE_ENCRYPTION_KEY); only the masked form
-- and a keyed hash (uniqueness / lookups) are readable. It never goes to audit logs, public data or API responses.

CREATE TABLE IF NOT EXISTS family_phone (
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  household_id text NOT NULL,
  phone_ciphertext text NOT NULL,
  phone_hash text NOT NULL,
  phone_masked text NOT NULL,
  verified_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (ingestion_id, household_id)
);

CREATE TABLE IF NOT EXISTS phone_verification (
  id uuid PRIMARY KEY,
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  household_id text NOT NULL,
  phone_ciphertext text NOT NULL,
  phone_hash text NOT NULL,
  phone_masked text NOT NULL,
  -- Own-code flow: HMAC of the code. NULL when Twilio Verify holds the code.
  code_hash text,
  provider text NOT NULL CHECK (provider IN ('local','twilio_verify')),
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS phone_verification_household_idx ON phone_verification (ingestion_id, household_id, created_at DESC);
CREATE INDEX IF NOT EXISTS phone_verification_phone_idx ON phone_verification (phone_hash, created_at DESC);

ALTER TABLE outbound_message ADD COLUMN IF NOT EXISTS delivery_status text;
ALTER TABLE outbound_message ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
CREATE INDEX IF NOT EXISTS outbound_message_provider_idx ON outbound_message (provider_message_id) WHERE provider_message_id IS NOT NULL;
