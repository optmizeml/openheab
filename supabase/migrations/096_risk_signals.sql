/**
 * PERCEIVED RISK ENGINE - Risk Signals
 * 
 * PHASE 1: Passive scan generates risk signals before guards exist
 */

CREATE TABLE IF NOT EXISTS risk_signals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('recurring_charge', 'trial_ending', 'duplicate_charge', 'price_increase', 'unused_subscription')),
  confidence DECIMAL(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  description TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_signals_user_id ON risk_signals(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_signals_type ON risk_signals(type);
CREATE INDEX IF NOT EXISTS idx_risk_signals_detected_at ON risk_signals(detected_at);
CREATE INDEX IF NOT EXISTS idx_risk_signals_resolved_at ON risk_signals(resolved_at) WHERE resolved_at IS NULL;

-- RLS Policies
ALTER TABLE risk_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own risk signals"
  ON risk_signals FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert risk signals"
  ON risk_signals FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own risk signals"
  ON risk_signals FOR UPDATE
  USING (auth.uid() = user_id);

/**
 * PHASE 6: Continuous watch feedback
 */
CREATE TABLE IF NOT EXISTS watch_check_ins (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issues_found INTEGER NOT NULL DEFAULT 0,
  accounts_checked INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watch_check_ins_user_id ON watch_check_ins(user_id);
CREATE INDEX IF NOT EXISTS idx_watch_check_ins_checked_at ON watch_check_ins(checked_at DESC);

-- RLS Policies
ALTER TABLE watch_check_ins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own watch check-ins"
  ON watch_check_ins FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert watch check-ins"
  ON watch_check_ins FOR INSERT
  WITH CHECK (true);
