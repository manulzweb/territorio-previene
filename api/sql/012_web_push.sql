-- 012 · Web Push (browser notifications): "push" becomes a consent and message channel, and each household can
-- register devices. Soft delete only (D-030). Idempotent.
-- Privacy (Ley 1581): a push endpoint is a capability URL, so it is never logged, never returned by the API after
-- it is stored, and the admin screens only see "2 celulares" (masked recipient).

ALTER TABLE family_consent DROP CONSTRAINT IF EXISTS family_consent_channel_check;
ALTER TABLE family_consent ADD CONSTRAINT family_consent_channel_check CHECK (channel IN ('sms','whatsapp','email','push'));
ALTER TABLE consent_record DROP CONSTRAINT IF EXISTS consent_record_channel_check;
ALTER TABLE consent_record ADD CONSTRAINT consent_record_channel_check CHECK (channel IN ('sms','whatsapp','email','push'));
ALTER TABLE outbound_message DROP CONSTRAINT IF EXISTS outbound_message_channel_check;
ALTER TABLE outbound_message ADD CONSTRAINT outbound_message_channel_check CHECK (channel IN ('email','sms','whatsapp','push'));

CREATE TABLE IF NOT EXISTS push_subscription (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ingestion_id uuid NOT NULL,
  household_id text NOT NULL,
  user_id text NOT NULL,
  endpoint text NOT NULL,
  p256dh text,
  auth text,
  -- Short human label ("Chrome · Android"), never the raw user agent.
  device_label text NOT NULL DEFAULT 'Celular',
  -- True for demo devices created while VAPID keys are not configured: nothing is ever sent to them.
  simulated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz,
  last_error text,
  deleted_at timestamptz,
  -- user_unsubscribed | endpoint_expired (404/410 from the push service) | replaced | household_anonymized
  deactivated_reason text,
  FOREIGN KEY (ingestion_id, household_id) REFERENCES household(ingestion_id, household_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS push_subscription_endpoint_idx ON push_subscription (endpoint) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS push_subscription_household_idx ON push_subscription (household_id) WHERE deleted_at IS NULL;
