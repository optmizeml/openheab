-- Canary Rollout System
-- v1.10.1 Controlled Rollout Mode

CREATE TABLE IF NOT EXISTS canary_orgs (
  organization_id UUID NOT NULL PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  cohort TEXT NOT NULL CHECK (cohort IN ('alpha', 'beta', 'ga')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_canary_orgs_cohort ON canary_orgs(cohort);

-- RLS Policies
ALTER TABLE canary_orgs ENABLE ROW LEVEL SECURITY;

-- Service role has full access
CREATE POLICY "service_role_full_access_canary_orgs" ON canary_orgs
  FOR ALL USING (auth.role() = 'service_role');

-- Org members can read their canary status
CREATE POLICY "org_members_read_canary_status" ON canary_orgs
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );
