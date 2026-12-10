-- 013 · Alerts (notification drafts) can also target the push channel. Idempotent.
ALTER TABLE notification DROP CONSTRAINT IF EXISTS notification_channel_check;
ALTER TABLE notification ADD CONSTRAINT notification_channel_check CHECK (channel IN ('sms','whatsapp','push'));
