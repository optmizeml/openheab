-- Phase 44: Autopilot mode — safe, deterministic auto-execution within scopes

CREATE TABLE IF NOT EXISTS autopilot_policies (
  org_id UUID PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT false,
  planes_allowed TEXT[] NOT NULL DEFAULT '{}',
  max_actions_per_hour INT NOT NULL DEFAULT 30,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS autopilot_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  actions_count INT NOT NULL DEFAULT 0,
  UNIQUE(org_id, window_start)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_activity_org_window ON autopilot_activity(org_id, window_start DESC);

ALTER TABLE autopilot_policies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role autopilot_policies" ON autopilot_policies;
CREATE POLICY "Service role autopilot_policies" ON autopilot_policies FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE autopilot_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role autopilot_activity" ON autopilot_activity;
CREATE POLICY "Service role autopilot_activity" ON autopilot_activity FOR ALL TO service_role USING (true) WITH CHECK (true);
