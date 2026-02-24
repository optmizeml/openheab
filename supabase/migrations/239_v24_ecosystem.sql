-- ExecutionOS v2.4 — Ecosystem: verification log, subject integrators, drift webhooks.

-- Cross-system verification log (no raw IP; SHA256 only)
CREATE TABLE IF NOT EXISTS verification_log (
  id BIGSERIAL PRIMARY KEY,
  execution_event_id TEXT NOT NULL,
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_ip_hash TEXT NOT NULL,
  user_agent_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_verification_log_event ON verification_log(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_verification_log_accessed ON verification_log(accessed_at);
COMMENT ON TABLE verification_log IS 'v2.4: How often counterparties verify references. Internal metric only.';

-- Counterparty auto-discovery: which systems touch which subjects (hashed)
CREATE TABLE IF NOT EXISTS subject_integrators (
  subject_hash TEXT NOT NULL,
  integrator_hash TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, integrator_hash)
);
CREATE INDEX IF NOT EXISTS idx_subject_integrators_subject ON subject_integrators(subject_hash);
COMMENT ON TABLE subject_integrators IS 'v2.4: Ecosystem overlap. Hashed integrator names only.';

-- Drift webhook registration (enterprise)
CREATE TABLE IF NOT EXISTS org_drift_webhooks (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  webhook_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id)
);
COMMENT ON TABLE org_drift_webhooks IS 'v2.4: Enterprise drift alerts. POST on drift_status diverged.';

-- Last reported drift per subject (to detect "became diverged" and fire webhook once)
CREATE TABLE IF NOT EXISTS subject_drift_last_reported (
  subject_hash TEXT NOT NULL PRIMARY KEY,
  last_drift_status TEXT NOT NULL,
  last_webhook_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE subject_drift_last_reported IS 'v2.4: Track when we last sent drift webhook for subject.';

ALTER TABLE verification_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_verification_log" ON verification_log FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE subject_integrators ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_integrators" ON subject_integrators FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE org_drift_webhooks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_org_drift_webhooks" ON org_drift_webhooks FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE subject_drift_last_reported ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_drift_last" ON subject_drift_last_reported FOR ALL TO service_role USING (true) WITH CHECK (true);
