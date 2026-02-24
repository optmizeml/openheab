-- INVARIANT ENFORCEMENT — ExecutionOS as coordination protocol
-- Enforces irreversible operational reality across all boundaries

-- ========== SECTION 1: OPERATIONAL VIOLATIONS ==========
CREATE TABLE IF NOT EXISTS operational_violations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT,
  workflow_name TEXT,
  violation_type TEXT NOT NULL CHECK (violation_type IN (
    'invalid_finality_transition',
    'contradiction_ignored',
    'manual_action_after_deny',
    'bypass_executionos',
    'finality_downgrade_attempt',
    'duplicate_execution',
    'idempotency_violation'
  )),
  violation_reason TEXT NOT NULL,
  subject_type TEXT,
  subject_fingerprint TEXT,
  conflict_basis TEXT, -- attestation_id | state_id | verification_hash
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  escalation_level TEXT DEFAULT 'warning' CHECK (escalation_level IN ('warning', 'gate_mode', 'blocked'))
);

CREATE INDEX IF NOT EXISTS idx_operational_violations_org ON operational_violations(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_violations_system ON operational_violations(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_operational_violations_type ON operational_violations(violation_type);
CREATE INDEX IF NOT EXISTS idx_operational_violations_unresolved ON operational_violations(organization_id, external_system, resolved_at) WHERE resolved_at IS NULL;

ALTER TABLE operational_violations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org operational_violations" ON operational_violations FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 2: FINALITY MONOTONICITY ENFORCEMENT ==========
-- Function to check finality transition validity
CREATE OR REPLACE FUNCTION check_finality_transition(
  old_finality TEXT,
  new_finality TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  -- Allowed transitions: soft → firm → irreversible
  -- Forbidden: any downgrade
  IF old_finality IS NULL THEN
    RETURN TRUE; -- New record, any finality allowed
  END IF;
  
  IF old_finality = 'soft' AND new_finality IN ('firm', 'irreversible') THEN
    RETURN TRUE;
  END IF;
  
  IF old_finality = 'firm' AND new_finality = 'irreversible' THEN
    RETURN TRUE;
  END IF;
  
  IF old_finality = new_finality THEN
    RETURN TRUE; -- Same level is allowed (idempotent updates)
  END IF;
  
  -- All other cases are downgrades → forbidden
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Trigger function to enforce finality monotonicity on UPDATE
CREATE OR REPLACE FUNCTION enforce_finality_monotonicity()
RETURNS TRIGGER AS $$
DECLARE
  old_finality TEXT;
  new_finality TEXT;
BEGIN
  old_finality := OLD.finality_level;
  new_finality := NEW.finality_level;
  
  IF NOT check_finality_transition(old_finality, new_finality) THEN
    -- Log violation
    INSERT INTO operational_violations (
      organization_id,
      external_system,
      violation_type,
      violation_reason,
      subject_type,
      subject_fingerprint,
      conflict_basis,
      escalation_level
    ) VALUES (
      NEW.org_a_id,
      'settlement_engine',
      'finality_downgrade_attempt',
      format('Attempted finality downgrade: %s → %s', old_finality, new_finality),
      NEW.subject_type,
      NEW.subject_fingerprint,
      NEW.authoritative_state_id,
      'gate_mode'
    );
    
    -- Reject the update
    RAISE EXCEPTION 'invalid_finality_transition: Cannot downgrade finality from % to %', old_finality, new_finality;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_enforce_finality_monotonicity ON settlement_records;
CREATE TRIGGER trigger_enforce_finality_monotonicity
  BEFORE UPDATE ON settlement_records
  FOR EACH ROW
  WHEN (OLD.finality_level IS DISTINCT FROM NEW.finality_level)
  EXECUTE FUNCTION enforce_finality_monotonicity();

-- ========== SECTION 3: IDEMPOTENCY TRACKING ==========
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  key_hash TEXT NOT NULL UNIQUE, -- SHA256 hash of idempotency key
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL, -- 'pre-check' | 'delegate-execute' | etc.
  response_body JSONB NOT NULL,
  response_status INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '2 minutes')
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_hash ON idempotency_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires ON idempotency_keys(expires_at);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_org ON idempotency_keys(organization_id);

-- Cleanup expired keys (run periodically)
CREATE OR REPLACE FUNCTION cleanup_expired_idempotency_keys()
RETURNS void AS $$
BEGIN
  DELETE FROM idempotency_keys WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org idempotency_keys" ON idempotency_keys FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 4: OBSERVABILITY METRICS ==========
CREATE TABLE IF NOT EXISTS protocol_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  metric_name TEXT NOT NULL,
  metric_value BIGINT NOT NULL DEFAULT 0,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT,
  window_start TIMESTAMPTZ NOT NULL DEFAULT DATE_TRUNC('day', NOW()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_protocol_metrics_unique ON protocol_metrics(
  metric_name, organization_id, COALESCE(external_system, ''), window_start
);

CREATE INDEX IF NOT EXISTS idx_protocol_metrics_name ON protocol_metrics(metric_name, window_start);

ALTER TABLE protocol_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org protocol_metrics" ON protocol_metrics FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
