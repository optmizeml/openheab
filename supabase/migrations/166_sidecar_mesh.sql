-- UNIVERSAL RUNTIME MESH — Sidecar device registration and plan requests (re-runnable)

-- Device registrations: org + user + deviceId, last_seen, ephemeral token not stored
CREATE TABLE IF NOT EXISTS sidecar_device_registrations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  user_id UUID NOT NULL,
  device_id TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_sidecar_device_registrations_org
  ON sidecar_device_registrations(organization_id);
CREATE INDEX IF NOT EXISTS idx_sidecar_device_registrations_last_seen
  ON sidecar_device_registrations(last_seen_at DESC);

-- Plan requests for browser/desktop: subject + plan payload, status
CREATE TABLE IF NOT EXISTS sidecar_plan_requests (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  device_id TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  plan_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  execution_event_id TEXT NULL,
  proof_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sidecar_plan_requests_org_device
  ON sidecar_plan_requests(organization_id, device_id);
CREATE INDEX IF NOT EXISTS idx_sidecar_plan_requests_status
  ON sidecar_plan_requests(status) WHERE status = 'pending';

-- Observed state from sidecar/runtime (for drift detection)
CREATE TABLE IF NOT EXISTS sidecar_observed_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  device_id TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  observed_state_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  proof_hash TEXT NULL,
  execution_event_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, device_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_sidecar_observed_states_org_subject
  ON sidecar_observed_states(organization_id, subject_type, subject_fingerprint);

-- Divergence records when observed != operational
CREATE TABLE IF NOT EXISTS divergence_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  operational_state_snapshot JSONB NOT NULL,
  observed_state_snapshot JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'repair_queued', 'resolved', 'conflict')),
  repair_plane TEXT NULL CHECK (repair_plane IN ('cloud', 'browser', 'desktop')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_divergence_records_org_status
  ON divergence_records(organization_id, status);

ALTER TABLE sidecar_device_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE sidecar_plan_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE sidecar_observed_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE divergence_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role sidecar_device_registrations" ON sidecar_device_registrations;
CREATE POLICY "Service role sidecar_device_registrations"
  ON sidecar_device_registrations FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role sidecar_plan_requests" ON sidecar_plan_requests;
CREATE POLICY "Service role sidecar_plan_requests"
  ON sidecar_plan_requests FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role sidecar_observed_states" ON sidecar_observed_states;
CREATE POLICY "Service role sidecar_observed_states"
  ON sidecar_observed_states FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role divergence_records" ON divergence_records;
CREATE POLICY "Service role divergence_records"
  ON divergence_records FOR ALL TO service_role USING (true) WITH CHECK (true);
