-- ExecutionOS v2.3 — Infrastructure: dependencies, latency, webhook idempotency.

-- Multi-subject dependency (no cycles; application-enforced)
CREATE TABLE IF NOT EXISTS subject_dependencies (
  parent_subject_hash TEXT NOT NULL,
  child_subject_hash TEXT NOT NULL,
  relation_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (parent_subject_hash, child_subject_hash),
  CHECK (parent_subject_hash <> child_subject_hash)
);
CREATE INDEX IF NOT EXISTS idx_subject_dependencies_child ON subject_dependencies(child_subject_hash);
COMMENT ON TABLE subject_dependencies IS 'v2.3: Optional parent-child subject links. No cycles.';

-- Clearing latency (enterprise SLA; no raw org in public)
CREATE TABLE IF NOT EXISTS clearing_latency_metrics (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  avg_latency_ms NUMERIC NOT NULL DEFAULT 0,
  p95_latency_ms NUMERIC NOT NULL DEFAULT 0,
  sample_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, month)
);
COMMENT ON TABLE clearing_latency_metrics IS 'v2.3: SLA monitoring. Enterprise p95 < 500ms.';

-- Idempotent webhook ingestion (replay protection)
CREATE TABLE IF NOT EXISTS webhook_events (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_events_provider_hash ON webhook_events(provider, event_hash);
COMMENT ON TABLE webhook_events IS 'v2.3: Replay protection. Never drop verification.';

ALTER TABLE subject_dependencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_dependencies" ON subject_dependencies FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE clearing_latency_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_clearing_latency" ON clearing_latency_metrics FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_webhook_events" ON webhook_events FOR ALL TO service_role USING (true) WITH CHECK (true);
