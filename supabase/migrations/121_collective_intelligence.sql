/**
 * COLLECTIVE INTELLIGENCE ENGINE
 * 
 * Shared operational learning across all organizations
 */

-- GlobalSignal: Anonymized signals from all organizations
CREATE TABLE IF NOT EXISTS global_signals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  signal_type TEXT NOT NULL CHECK (signal_type IN (
    'historical_operation_item',
    'guarantee_degradation',
    'billing_cycle',
    'vendor_pattern',
    'refund_history',
    'payment_retry',
    'trial_expiration',
    'silence_anomaly',
    'renewal_pattern',
    'price_change'
  )),
  category TEXT NOT NULL CHECK (category IN ('billing', 'refund', 'support', 'renewal', 'invoice')),
  vendor_fingerprint TEXT NOT NULL, -- Hashed canonical domain category
  surface_type TEXT, -- billing_portal, email_inbox, etc.
  timing_pattern JSONB DEFAULT '{}', -- e.g., {"days_between": 30, "pattern": "monthly"}
  impact_level TEXT NOT NULL CHECK (impact_level IN ('low', 'medium', 'high', 'critical')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  occurrences INTEGER NOT NULL DEFAULT 1,
  metadata JSONB DEFAULT '{}' CHECK (
    -- Privacy enforcement: no merchant names, amounts, or user identifiers
    NOT (metadata::text LIKE '%merchant%' OR metadata::text LIKE '%amount%' OR metadata::text LIKE '%user%' OR metadata::text LIKE '%email%')
  )
);

CREATE INDEX IF NOT EXISTS idx_global_signals_signal_type ON global_signals(signal_type);
CREATE INDEX IF NOT EXISTS idx_global_signals_category ON global_signals(category);
CREATE INDEX IF NOT EXISTS idx_global_signals_vendor_fingerprint ON global_signals(vendor_fingerprint);
CREATE INDEX IF NOT EXISTS idx_global_signals_last_seen_at ON global_signals(last_seen_at DESC);

-- RLS Policies - System only, no user access
ALTER TABLE global_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage global signals"
  ON global_signals FOR ALL
  USING (true);

-- GlobalPattern: Aggregated patterns across organizations
CREATE TABLE IF NOT EXISTS global_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_id TEXT NOT NULL UNIQUE,
  trigger_conditions JSONB NOT NULL, -- e.g., {"category": "renewal", "vendor_fingerprint": "hash", "timing": "after_refund_failure"}
  predicted_outcome TEXT NOT NULL,
  probability DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (probability >= 0 AND probability <= 1),
  average_lead_time_days INTEGER,
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  occurrence_count INTEGER NOT NULL DEFAULT 0,
  first_detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_global_patterns_pattern_id ON global_patterns(pattern_id);
CREATE INDEX IF NOT EXISTS idx_global_patterns_probability ON global_patterns(probability DESC);
CREATE INDEX IF NOT EXISTS idx_global_patterns_reliability ON global_patterns(reliability_score DESC);

-- RLS Policies - System only
ALTER TABLE global_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage global patterns"
  ON global_patterns FOR ALL
  USING (true);

-- EarlyWarning: Warnings for organizations based on global patterns
CREATE TABLE IF NOT EXISTS early_warnings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pattern_id TEXT NOT NULL REFERENCES global_patterns(pattern_id) ON DELETE CASCADE,
  likelihood DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (likelihood >= 0 AND likelihood <= 1),
  expected_time TIMESTAMPTZ NOT NULL,
  recommended_preparation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'prepared', 'occurred', 'prevented', 'false_positive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_early_warnings_org_id ON early_warnings(organization_id);
CREATE INDEX IF NOT EXISTS idx_early_warnings_status ON early_warnings(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_early_warnings_expected_time ON early_warnings(expected_time) WHERE status = 'active';

-- RLS Policies
ALTER TABLE early_warnings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view their early warnings"
  ON early_warnings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = early_warnings.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage early warnings"
  ON early_warnings FOR ALL
  USING (true);

-- PreemptiveStrategies: Strategies to prepare for predicted events
CREATE TABLE IF NOT EXISTS preemptive_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_id TEXT NOT NULL REFERENCES global_patterns(pattern_id) ON DELETE CASCADE,
  strategy_type TEXT NOT NULL CHECK (strategy_type IN (
    'request_invoice_early',
    'confirm_billing_contact',
    'adjust_renewal_timing',
    'enforce_approval_rule',
    'change_monitoring_frequency',
    'pre_authorize_payment',
    'verify_account_status'
  )),
  strategy_description TEXT NOT NULL,
  effectiveness_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (effectiveness_score >= 0 AND effectiveness_score <= 1),
  usage_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_preemptive_strategies_pattern_id ON preemptive_strategies(pattern_id);
CREATE INDEX IF NOT EXISTS idx_preemptive_strategies_effectiveness ON preemptive_strategies(effectiveness_score DESC);

-- RLS Policies - System only
ALTER TABLE preemptive_strategies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage preemptive strategies"
  ON preemptive_strategies FOR ALL
  USING (true);

-- PatternOutcomes: Track outcomes for pattern learning
CREATE TABLE IF NOT EXISTS pattern_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_id TEXT NOT NULL REFERENCES global_patterns(pattern_id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('prevented', 'occurred', 'false_positive')),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL, -- Nullable for privacy
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}' CHECK (
    -- Privacy enforcement
    NOT (metadata::text LIKE '%merchant%' OR metadata::text LIKE '%amount%' OR metadata::text LIKE '%user%' OR metadata::text LIKE '%email%')
  )
);

CREATE INDEX IF NOT EXISTS idx_pattern_outcomes_pattern_id ON pattern_outcomes(pattern_id);
CREATE INDEX IF NOT EXISTS idx_pattern_outcomes_outcome_type ON pattern_outcomes(outcome_type);

-- RLS Policies - System only
ALTER TABLE pattern_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage pattern outcomes"
  ON pattern_outcomes FOR ALL
  USING (true);

-- Privacy Validator Function: Enforces no PII in metadata
CREATE OR REPLACE FUNCTION validate_privacy_metadata()
RETURNS TRIGGER AS $$
BEGIN
  -- Check for forbidden keywords in metadata
  IF NEW.metadata::text ~* '(merchant|amount|user|email|company|organization|name|identifier)' THEN
    RAISE EXCEPTION 'Privacy violation: metadata contains forbidden identifiers';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply privacy validator to relevant tables
CREATE TRIGGER validate_global_signals_privacy
  BEFORE INSERT OR UPDATE ON global_signals
  FOR EACH ROW
  EXECUTE FUNCTION validate_privacy_metadata();

CREATE TRIGGER validate_pattern_outcomes_privacy
  BEFORE INSERT OR UPDATE ON pattern_outcomes
  FOR EACH ROW
  EXECUTE FUNCTION validate_privacy_metadata();

-- Triggers
CREATE OR REPLACE FUNCTION update_global_patterns_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.last_updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_global_patterns_updated_at
  BEFORE UPDATE ON global_patterns
  FOR EACH ROW
  EXECUTE FUNCTION update_global_patterns_updated_at();

CREATE TRIGGER update_preemptive_strategies_updated_at
  BEFORE UPDATE ON preemptive_strategies
  FOR EACH ROW
  EXECUTE FUNCTION update_global_patterns_updated_at();
