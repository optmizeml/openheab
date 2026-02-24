-- V14 — Assist Mode: append-only events (no PII)

CREATE TABLE IF NOT EXISTS assist_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  org_id_sentinel TEXT NOT NULL DEFAULT 'org',
  event_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assist_events_device_created ON assist_events(device_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assist_events_type ON assist_events(event_type);

ALTER TABLE assist_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_assist_events_all" ON assist_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE assist_events IS 'V14: Append-only assist events. org_id_sentinel is placeholder; no PII.';
