-- EXECUTIONOS — ENTERPRISE RELIABILITY LAYER
-- Observability, guarantees, and auditability

-- Run Guarantees: Track reliability guarantees for each run
CREATE TABLE IF NOT EXISTS run_guarantees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id TEXT NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  guarantee_type TEXT NOT NULL CHECK (guarantee_type IN ('verified', 'timed', 'retried', 'manual_required')),
  satisfied BOOLEAN NOT NULL DEFAULT false,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_run_guarantees_run_id ON run_guarantees(run_id);
CREATE INDEX idx_run_guarantees_type ON run_guarantees(guarantee_type);
CREATE INDEX idx_run_guarantees_satisfied ON run_guarantees(satisfied);

-- System Incidents: Track system-wide incidents
CREATE TABLE IF NOT EXISTS system_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL, -- 'domain_outage', 'connector_failure', 'rate_limit', etc.
  affected_domain TEXT,
  description TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  impact_level TEXT NOT NULL DEFAULT 'medium' CHECK (impact_level IN ('low', 'medium', 'high')),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_system_incidents_type ON system_incidents(type);
CREATE INDEX idx_system_incidents_domain ON system_incidents(affected_domain);
CREATE INDEX idx_system_incidents_resolved ON system_incidents(resolved_at);
CREATE INDEX idx_system_incidents_started ON system_incidents(started_at DESC);

-- Run Immutability: Track when runs become immutable (24h after completion)
CREATE TABLE IF NOT EXISTS run_immutability (
  run_id TEXT PRIMARY KEY REFERENCES execution_runs(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL,
  immutable_after TIMESTAMPTZ NOT NULL,
  is_immutable BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_run_immutability_immutable_after ON run_immutability(immutable_after);
CREATE INDEX idx_run_immutability_is_immutable ON run_immutability(is_immutable);

-- Domain Reliability Metrics: Track reliability per domain
CREATE TABLE IF NOT EXISTS domain_reliability_metrics (
  domain TEXT NOT NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  success_count INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  manual_assist_count INTEGER NOT NULL DEFAULT 0,
  total_runs INTEGER NOT NULL DEFAULT 0,
  last_success_at TIMESTAMPTZ,
  last_failure_at TIMESTAMPTZ,
  last_manual_assist_at TIMESTAMPTZ,
  average_duration_ms INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (domain, COALESCE(organization_id::TEXT, user_id::TEXT))
);

CREATE INDEX idx_domain_reliability_domain ON domain_reliability_metrics(domain);
CREATE INDEX idx_domain_reliability_org ON domain_reliability_metrics(organization_id);
CREATE INDEX idx_domain_reliability_user ON domain_reliability_metrics(user_id);
CREATE INDEX idx_domain_reliability_updated ON domain_reliability_metrics(updated_at DESC);

-- SLA Events: Events for monitoring systems
CREATE TABLE IF NOT EXISTS sla_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN ('RunDelayed', 'RunRecovered', 'ManualAssistRequired', 'RunCompleted', 'RunFailed')),
  run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  domain TEXT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sla_events_type ON sla_events(event_type);
CREATE INDEX idx_sla_events_run_id ON sla_events(run_id);
CREATE INDEX idx_sla_events_org ON sla_events(organization_id);
CREATE INDEX idx_sla_events_user ON sla_events(user_id);
CREATE INDEX idx_sla_events_created ON sla_events(created_at DESC);

-- RLS Policies
ALTER TABLE run_guarantees ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE run_immutability ENABLE ROW LEVEL SECURITY;
ALTER TABLE domain_reliability_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_events ENABLE ROW LEVEL SECURITY;

-- Run Guarantees: Users can view guarantees for their runs
CREATE POLICY "Users can view their run guarantees"
  ON run_guarantees FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM execution_runs er
      JOIN goals g ON er.goal_id = g.id
      WHERE er.id = run_guarantees.run_id
      AND g.user_id = auth.uid()
    )
  );

-- System Incidents: Public read access (transparency)
CREATE POLICY "Public can view system incidents"
  ON system_incidents FOR SELECT
  USING (true);

-- Run Immutability: Users can view their run immutability
CREATE POLICY "Users can view their run immutability"
  ON run_immutability FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM execution_runs er
      JOIN goals g ON er.goal_id = g.id
      WHERE er.id = run_immutability.run_id
      AND g.user_id = auth.uid()
    )
  );

-- Domain Reliability: Users can view their domain metrics
CREATE POLICY "Users can view their domain reliability"
  ON domain_reliability_metrics FOR SELECT
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = domain_reliability_metrics.organization_id
      AND om.user_id = auth.uid()
    )
  );

-- SLA Events: Users can view their SLA events
CREATE POLICY "Users can view their SLA events"
  ON sla_events FOR SELECT
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = sla_events.organization_id
      AND om.user_id = auth.uid()
    )
  );
