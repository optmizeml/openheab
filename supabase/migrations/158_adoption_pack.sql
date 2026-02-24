-- ADOPTION PACK — Deletion Scans Storage
-- Stores scan results for Proof-of-Deletion reports

CREATE TABLE IF NOT EXISTS deletion_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  cron_jobs JSONB DEFAULT '[]',
  polling_loops JSONB DEFAULT '[]',
  reconciliation_code JSONB DEFAULT '[]',
  workflow_engines JSONB DEFAULT '[]',
  retry_logic JSONB DEFAULT '[]',
  estimated_lines_removed INTEGER NOT NULL DEFAULT 0,
  files_to_delete TEXT[] DEFAULT '{}',
  replay_determinism_passed BOOLEAN DEFAULT false,
  idempotency_passed BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system)
);

CREATE INDEX IF NOT EXISTS idx_deletion_scans_org_system 
ON deletion_scans(organization_id, external_system);

-- RLS
ALTER TABLE deletion_scans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view deletion scans"
  ON deletion_scans FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deletion_scans.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage deletion scans"
  ON deletion_scans FOR ALL
  USING (true);
