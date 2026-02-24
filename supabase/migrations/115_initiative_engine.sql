/**
 * INITIATIVE ENGINE (PROACTIVE WORK LAYER)
 * 
 * ExecutionOS generates valuable work without user request
 */

-- ObligationCandidate: Detected work opportunities
CREATE TABLE IF NOT EXISTS obligation_candidates (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('refund_pending', 'trial_ending', 'invoice_available', 'price_increase', 'account_inactivity', 'ticket_open', 'confirmation_needed', 'response_awaiting')),
  source TEXT NOT NULL CHECK (source IN ('email', 'account_portal', 'historical_pattern', 'calendar', 'previous_action')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  time_sensitivity TEXT NOT NULL DEFAULT 'low' CHECK (time_sensitivity IN ('low', 'medium', 'high', 'urgent')),
  user_impact_score INTEGER NOT NULL DEFAULT 0 CHECK (user_impact_score >= 0 AND user_impact_score <= 100),
  domain TEXT,
  description TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actionability_status TEXT NOT NULL DEFAULT 'pending' CHECK (actionability_status IN ('pending', 'safe_auto', 'medium_approval', 'unsafe_awareness', 'executed', 'dismissed')),
  executed_at TIMESTAMPTZ,
  goal_id UUID, -- References goals(id) if executed
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_obligation_candidates_user_id ON obligation_candidates(user_id);
CREATE INDEX IF NOT EXISTS idx_obligation_candidates_actionability_status ON obligation_candidates(actionability_status);
CREATE INDEX IF NOT EXISTS idx_obligation_candidates_time_sensitivity ON obligation_candidates(time_sensitivity);
CREATE INDEX IF NOT EXISTS idx_obligation_candidates_detected_at ON obligation_candidates(detected_at DESC);

-- RLS Policies
ALTER TABLE obligation_candidates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own obligation candidates"
  ON obligation_candidates FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert obligation candidates"
  ON obligation_candidates FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update obligation candidates"
  ON obligation_candidates FOR UPDATE
  USING (true);

-- UnfinishedOutcome: Track work that needs follow-up
CREATE TABLE IF NOT EXISTS unfinished_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID, -- References goals(id) if exists
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('refund_promised', 'ticket_open', 'pending_confirmation', 'awaiting_response')),
  domain TEXT,
  description TEXT NOT NULL,
  expected_resolution_date TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_count INTEGER NOT NULL DEFAULT 0,
  resolved_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_unfinished_outcomes_user_id ON unfinished_outcomes(user_id);
CREATE INDEX IF NOT EXISTS idx_unfinished_outcomes_resolved_at ON unfinished_outcomes(resolved_at) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_unfinished_outcomes_expected_resolution_date ON unfinished_outcomes(expected_resolution_date) WHERE resolved_at IS NULL;

-- RLS Policies
ALTER TABLE unfinished_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own unfinished outcomes"
  ON unfinished_outcomes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert unfinished outcomes"
  ON unfinished_outcomes FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update unfinished outcomes"
  ON unfinished_outcomes FOR UPDATE
  USING (true);

-- PersonalPattern: Learned user behaviors
CREATE TABLE IF NOT EXISTS personal_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pattern_type TEXT NOT NULL CHECK (pattern_type IN ('always_cancels_trials', 'always_downloads_invoices', 'always_disputes_charges', 'always_reviews_price_changes')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  occurrence_count INTEGER NOT NULL DEFAULT 0,
  last_observed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, pattern_type)
);

CREATE INDEX IF NOT EXISTS idx_personal_patterns_user_id ON personal_patterns(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_patterns_pattern_type ON personal_patterns(pattern_type);

-- RLS Policies
ALTER TABLE personal_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own personal patterns"
  ON personal_patterns FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert personal patterns"
  ON personal_patterns FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update personal patterns"
  ON personal_patterns FOR UPDATE
  USING (true);

-- InitiativeFeed: Chronological feed of proactive actions
CREATE TABLE IF NOT EXISTS initiative_feed (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feed_type TEXT NOT NULL CHECK (feed_type IN ('handled_automatically', 'followed_up_automatically', 'prevented_automatically')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  domain TEXT,
  goal_id UUID, -- References goals(id) if exists
  obligation_candidate_id TEXT REFERENCES obligation_candidates(id) ON DELETE SET NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_initiative_feed_user_id ON initiative_feed(user_id);
CREATE INDEX IF NOT EXISTS idx_initiative_feed_occurred_at ON initiative_feed(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_initiative_feed_feed_type ON initiative_feed(feed_type);

-- RLS Policies
ALTER TABLE initiative_feed ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own initiative feed"
  ON initiative_feed FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert initiative feed"
  ON initiative_feed FOR INSERT
  WITH CHECK (true);

-- Trigger to update updated_at for personal_patterns
CREATE OR REPLACE FUNCTION update_personal_patterns_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_personal_patterns_updated_at
  BEFORE UPDATE ON personal_patterns
  FOR EACH ROW
  EXECUTE FUNCTION update_personal_patterns_updated_at();
