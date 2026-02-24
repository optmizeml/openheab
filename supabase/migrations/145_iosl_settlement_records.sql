-- INTER-ORGANIZATION SETTLEMENT LAYER (IOSL)
-- Shared settlement records; operational clearing network.

-- ========== SECTION 1: SHARED SETTLEMENT RECORDS ==========
CREATE TABLE IF NOT EXISTS settlement_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('cancellation', 'refund', 'payment', 'access_revocation', 'obligation_fulfilled')),
  authoritative_state_id TEXT NOT NULL REFERENCES authoritative_states(id) ON DELETE CASCADE,
  attestation_id TEXT,
  settlement_status TEXT NOT NULL DEFAULT 'pending' CHECK (settlement_status IN ('pending', 'settled', 'rejected')),
  finality_level TEXT NOT NULL DEFAULT 'soft' CHECK (finality_level IN ('soft', 'firm', 'irreversible')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_settlement_records_org_a ON settlement_records(org_a_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_org_b ON settlement_records(org_b_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_subject ON settlement_records(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_settlement_records_state ON settlement_records(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_status ON settlement_records(settlement_status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_settlement_records_unique ON settlement_records(authoritative_state_id, org_a_id, org_b_id);

-- Add 'settlement' to evidence_ledger record_type (Section 5)
ALTER TABLE evidence_ledger DROP CONSTRAINT IF EXISTS evidence_ledger_record_type_check;
ALTER TABLE evidence_ledger ADD CONSTRAINT evidence_ledger_record_type_check
  CHECK (record_type IN ('execution', 'verification', 'attestation', 'coverage', 'claim', 'settlement'));

-- RLS
ALTER TABLE settlement_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org settlement_records (a or b)" ON settlement_records FOR ALL USING (
  org_a_id IN (SELECT id FROM organizations WHERE id = org_a_id)
  OR org_b_id IN (SELECT id FROM organizations WHERE id = org_b_id)
);
