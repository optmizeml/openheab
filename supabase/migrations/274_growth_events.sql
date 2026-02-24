-- V5.2 — Growth metrics. No PII. Minimal analytics.

CREATE TABLE IF NOT EXISTS growth_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_growth_events_org_hash ON growth_events(org_id_hash);
CREATE INDEX IF NOT EXISTS idx_growth_events_type ON growth_events(event_type);
CREATE INDEX IF NOT EXISTS idx_growth_events_created ON growth_events(created_at DESC);

COMMENT ON TABLE growth_events IS 'V5.2: Growth metrics. No PII. org_id_hash only.';

ALTER TABLE growth_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_growth_events" ON growth_events FOR ALL TO service_role USING (true) WITH CHECK (true);
