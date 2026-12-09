-- Message queue outbox (BullMQ on Redis carries the jobs; PostgreSQL keeps the durable record).
-- Privacy (Ley 1581): no full phone number or email address is stored, only the masked recipient.

-- Email is a new consent channel. Consent stays explicit: email is only sent after accepted = true.
ALTER TABLE family_consent DROP CONSTRAINT IF EXISTS family_consent_channel_check;
ALTER TABLE family_consent ADD CONSTRAINT family_consent_channel_check CHECK (channel IN ('sms','whatsapp','email'));

CREATE TABLE IF NOT EXISTS message_dispatch (
  id uuid PRIMARY KEY,
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  zone_id text NOT NULL,
  zone_name text NOT NULL,
  channels text[] NOT NULL,
  notification_id uuid REFERENCES notification(id),
  requested_by text NOT NULL,
  simulated boolean NOT NULL,
  households_total integer NOT NULL CHECK (households_total >= 0),
  messages_queued integer NOT NULL CHECK (messages_queued >= 0),
  skipped_without_consent integer NOT NULL CHECK (skipped_without_consent >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS outbound_message (
  id uuid PRIMARY KEY,
  dispatch_id uuid NOT NULL REFERENCES message_dispatch(id),
  ingestion_id uuid NOT NULL REFERENCES ingestion(id),
  household_id text NOT NULL,
  property_id text NOT NULL,
  zone_id text NOT NULL,
  zone_name text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email','sms','whatsapp')),
  risk_level text NOT NULL CHECK (risk_level IN ('low','medium','high','critical')),
  priority integer NOT NULL CHECK (priority BETWEEN 1 AND 10),
  template_id text NOT NULL,
  template_version text NOT NULL,
  subject text,
  body_text text NOT NULL,
  recipient_masked text,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','sending','sent','sent_simulated','failed','cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  -- Short error code only (never provider payloads or addresses).
  last_error text,
  provider_message_id text,
  simulated boolean NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  failed_at timestamptz,
  deleted_at timestamptz,
  UNIQUE (dispatch_id, household_id, channel)
);
CREATE INDEX IF NOT EXISTS outbound_message_status_idx ON outbound_message (status, queued_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS outbound_message_dispatch_idx ON outbound_message (dispatch_id);
