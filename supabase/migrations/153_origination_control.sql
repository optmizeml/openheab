-- ORIGINATION CONTROL LAYER
-- ExecutionOS becomes the mandatory origin of shared operational facts.
-- Systems may store state. Only ExecutionOS may originate shared state.

-- ========== SECTION 1: EVENT ORIGINATION REQUIREMENT ==========
-- Multi-party operational actions must reference execution_event_id
-- (Enforced in application layer)

-- ========== SECTION 3: EXTERNAL SYSTEM CONTRACT ==========
-- Update linked_records to track canonical status
ALTER TABLE linked_records
  ADD COLUMN IF NOT EXISTS canonical BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_linked_records_canonical ON linked_records(canonical) WHERE canonical = true;

-- Track non-canonical actions (actions performed without execution_event_id)
CREATE TABLE IF NOT EXISTS non_canonical_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  action_type TEXT NOT NULL, -- 'payment', 'cancellation', 'refund', 'access_grant', 'compliance'
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  local_record_id TEXT NOT NULL,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  canonicalized_at TIMESTAMPTZ, -- When linked to execution_event_id
  execution_event_id TEXT REFERENCES execution_events(execution_event_id) ON DELETE SET NULL,
  UNIQUE(organization_id, external_system, local_record_id)
);

CREATE INDEX IF NOT EXISTS idx_non_canonical_actions_org ON non_canonical_actions(organization_id);
CREATE INDEX IF NOT EXISTS idx_non_canonical_actions_system ON non_canonical_actions(external_system);
CREATE INDEX IF NOT EXISTS idx_non_canonical_actions_canonicalized ON non_canonical_actions(canonicalized_at) WHERE canonicalized_at IS NULL;

ALTER TABLE non_canonical_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org non_canonical_actions" ON non_canonical_actions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
