/**
 * PREVENTIVE OPERATIONS BRAIN
 * 
 * Predict and eliminate operational work before it exists
 */

-- PredictedEvent: Future operational issues that don't exist yet
CREATE TABLE IF NOT EXISTS predicted_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('billing', 'renewal', 'invoice', 'access', 'vendor', 'compliance', 'account')),
  predicted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expected_occurrence_at TIMESTAMPTZ NOT NULL,
  expected_impact TEXT NOT NULL, -- Human-readable description of what would happen
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  prevention_possible BOOLEAN NOT NULL DEFAULT true,
  source_signals JSONB DEFAULT '{}', -- Array of signal IDs/types that led to prediction
  status TEXT NOT NULL DEFAULT 'watching' CHECK (status IN ('watching', 'intervening', 'prevented', 'became_real', 'false_positive')),
  intervention_action_id TEXT, -- References preventive_actions(id) if intervention taken
  became_operation_item_id TEXT REFERENCES operation_items(id) ON DELETE SET NULL,
  prevented_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_predicted_events_org_id ON predicted_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_predicted_events_status ON predicted_events(status);
CREATE INDEX IF NOT EXISTS idx_predicted_events_category ON predicted_events(category);
CREATE INDEX IF NOT EXISTS idx_predicted_events_expected_occurrence ON predicted_events(expected_occurrence_at) WHERE status IN ('watching', 'intervening');
CREATE INDEX IF NOT EXISTS idx_predicted_events_confidence ON predicted_events(confidence DESC) WHERE status = 'watching';

-- RLS Policies
ALTER TABLE predicted_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view predicted events"
  ON predicted_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = predicted_events.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage predicted events"
  ON predicted_events FOR ALL
  USING (true);

-- PredictiveSignals: Signals that contribute to predictions
CREATE TABLE IF NOT EXISTS predictive_signals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  signal_type TEXT NOT NULL CHECK (signal_type IN (
    'historical_operation_item',
    'guarantee_degradation',
    'billing_cycle',
    'vendor_pattern',
    'refund_history',
    'payment_retry',
    'trial_expiration',
    'silence_anomaly',
    'calendar_event',
    'obligation_candidate'
  )),
  domain TEXT,
  category TEXT NOT NULL,
  signal_data JSONB DEFAULT '{}',
  risk_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (risk_score >= 0 AND risk_score <= 1),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_predictive_signals_org_id ON predictive_signals(organization_id);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_type ON predictive_signals(signal_type);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_category ON predictive_signals(category);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_risk_score ON predictive_signals(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_detected_at ON predictive_signals(detected_at DESC);

-- RLS Policies
ALTER TABLE predictive_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view predictive signals"
  ON predictive_signals FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = predictive_signals.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage predictive signals"
  ON predictive_signals FOR ALL
  USING (true);

-- PreventiveActions: Actions taken to prevent predicted events
CREATE TABLE IF NOT EXISTS preventive_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  predicted_event_id TEXT REFERENCES predicted_events(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL CHECK (action_type IN (
    'pre_cancel_renewal',
    'request_invoice_early',
    're_authorize_payment',
    'confirm_account_status',
    'ask_vendor_clarification',
    'pre_escalate_support',
    'update_payment_method',
    'verify_subscription_status'
  )),
  action_description TEXT NOT NULL,
  executed_at TIMESTAMPTZ,
  execution_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  outcome TEXT CHECK (outcome IN ('prevented', 'failed', 'partial', 'pending')),
  outcome_details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_preventive_actions_org_id ON preventive_actions(organization_id);
CREATE INDEX IF NOT EXISTS idx_preventive_actions_predicted_event_id ON preventive_actions(predicted_event_id);
CREATE INDEX IF NOT EXISTS idx_preventive_actions_outcome ON preventive_actions(outcome) WHERE outcome IS NOT NULL;

-- RLS Policies
ALTER TABLE preventive_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view preventive actions"
  ON preventive_actions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = preventive_actions.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage preventive actions"
  ON preventive_actions FOR ALL
  USING (true);

-- PreventiveOutcomes: Track feedback on predictions
CREATE TABLE IF NOT EXISTS preventive_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  predicted_event_id TEXT NOT NULL REFERENCES predicted_events(id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('prevented', 'false_positive', 'unavoidable', 'became_real')),
  outcome_details JSONB DEFAULT '{}',
  confidence_adjustment DECIMAL(3, 2), -- How much to adjust confidence (+ or -)
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_preventive_outcomes_predicted_event_id ON preventive_outcomes(predicted_event_id);
CREATE INDEX IF NOT EXISTS idx_preventive_outcomes_type ON preventive_outcomes(outcome_type);

-- RLS Policies
ALTER TABLE preventive_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view preventive outcomes"
  ON preventive_outcomes FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM predicted_events
      WHERE predicted_events.id = preventive_outcomes.predicted_event_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = predicted_events.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage preventive outcomes"
  ON preventive_outcomes FOR ALL
  USING (true);

-- Add preventive_authority to user_policies
ALTER TABLE user_policies ADD COLUMN IF NOT EXISTS preventive_authority TEXT CHECK (preventive_authority IN ('never_intervene', 'ask_first', 'safe_interventions_auto', 'full_prevention_auto'));

-- Add prevented_count to guarantees
ALTER TABLE guarantees ADD COLUMN IF NOT EXISTS prevented_count INTEGER NOT NULL DEFAULT 0;

-- Triggers
CREATE OR REPLACE FUNCTION update_predicted_events_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_predicted_events_updated_at
  BEFORE UPDATE ON predicted_events
  FOR EACH ROW
  EXECUTE FUNCTION update_predicted_events_updated_at();

CREATE TRIGGER update_preventive_actions_updated_at
  BEFORE UPDATE ON preventive_actions
  FOR EACH ROW
  EXECUTE FUNCTION update_predicted_events_updated_at();
