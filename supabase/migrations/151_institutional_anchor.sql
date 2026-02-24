-- INSTITUTIONAL ANCHOR LAYER
-- ExecutionOS events become referenced outside software systems, making them part of operational reality.
-- ExecutionOS records are relied upon even when the software is offline.

-- ========== SECTION 1: CANONICAL EVENT IDENTITY ==========
CREATE TABLE IF NOT EXISTS execution_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  execution_event_id TEXT NOT NULL UNIQUE, -- Globally unique, time-stable public identifier (e.g., 7F4A-92C1)
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  event_type TEXT NOT NULL, -- 'settlement_finalized', 'state_authorized', 'delegation_completed', etc.
  settlement_id TEXT REFERENCES settlement_records(id) ON DELETE SET NULL,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE SET NULL,
  delegation_intent_id TEXT REFERENCES delegation_intents(id) ON DELETE SET NULL,
  finality_level TEXT NOT NULL CHECK (finality_level IN ('soft', 'firm', 'irreversible')),
  confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  event_hash TEXT NOT NULL, -- SHA256 hash of event payload for verification
  chain_proof JSONB, -- Blockchain or merkle tree proof for offline verification
  signed_payload TEXT, -- Signed JWT or cryptographic signature
  evidence_classification TEXT NOT NULL DEFAULT 'operational' CHECK (evidence_classification IN ('operational', 'financial', 'access_control', 'compliance')),
  retention_guarantee_years INTEGER NOT NULL DEFAULT 7, -- Retention period based on classification
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(execution_event_id)
);

CREATE INDEX IF NOT EXISTS idx_execution_events_event_id ON execution_events(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_org ON execution_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_subject ON execution_events(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_execution_events_settlement ON execution_events(settlement_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_state ON execution_events(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_classification ON execution_events(evidence_classification);
CREATE INDEX IF NOT EXISTS idx_execution_events_timestamp ON execution_events(event_timestamp);

ALTER TABLE execution_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view execution_events" ON execution_events FOR SELECT USING (true);
CREATE POLICY "Org execution_events" ON execution_events FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 3: EXTERNAL REFERENCE MODE ==========
-- execution_reference field added to responses (application layer)

-- ========== SECTION 5: RECORD LINKING ==========
CREATE TABLE IF NOT EXISTS linked_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  execution_event_id TEXT NOT NULL REFERENCES execution_events(execution_event_id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  local_record_id TEXT NOT NULL, -- External system's internal ID
  record_type TEXT NOT NULL, -- 'ticket', 'invoice', 'access_grant', 'compliance_action'
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, local_record_id, execution_event_id)
);

CREATE INDEX IF NOT EXISTS idx_linked_records_event ON linked_records(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_linked_records_org ON linked_records(organization_id);
CREATE INDEX IF NOT EXISTS idx_linked_records_system ON linked_records(external_system, local_record_id);
CREATE INDEX IF NOT EXISTS idx_linked_records_type ON linked_records(record_type);

ALTER TABLE linked_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view linked_records" ON linked_records FOR SELECT USING (true);
CREATE POLICY "Org linked_records" ON linked_records FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 6: LEGAL EVIDENCE MODE ==========
-- Evidence classification and retention already in execution_events table

-- Retention policy based on classification
CREATE OR REPLACE FUNCTION get_retention_years(classification TEXT) RETURNS INTEGER AS $$
BEGIN
  CASE classification
    WHEN 'operational' THEN RETURN 7;
    WHEN 'financial' THEN RETURN 10;
    WHEN 'access_control' THEN RETURN 5;
    WHEN 'compliance' THEN RETURN 15;
    ELSE RETURN 7;
  END CASE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to generate canonical event ID (time-stable, globally unique)
CREATE OR REPLACE FUNCTION generate_execution_event_id() RETURNS TEXT AS $$
DECLARE
  timestamp_part TEXT;
  random_part TEXT;
BEGIN
  -- Format: YYYYMMDD-HHMMSS-RRRR (timestamp + random)
  timestamp_part := TO_CHAR(NOW(), 'YYYYMMDD-HHMMSS');
  random_part := UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 4));
  RETURN timestamp_part || '-' || random_part;
END;
$$ LANGUAGE plpgsql;
