/**
 * PERMANENT OWNERSHIP LAYER - Obligation Memory
 * 
 * PHASE 1: Obligation Memory
 * Tracks recurring obligations so users don't have to remember them
 */

-- Obligations: Things the system remembers so the user doesn't have to
CREATE TABLE IF NOT EXISTS obligations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'subscription',
    'payment',
    'account',
    'document',
    'renewal',
    'service'
  )),
  related_domain TEXT,
  recurrence TEXT CHECK (recurrence IN ('monthly', 'yearly', 'irregular', 'unknown')),
  risk_level TEXT NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low', 'medium', 'high')),
  last_handled_at TIMESTAMPTZ,
  next_expected_at TIMESTAMPTZ,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  source TEXT NOT NULL CHECK (source IN ('execution', 'discovery', 'user_declared')),
  responsibility_id UUID,
  goal_id UUID,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_obligations_user_id ON obligations(user_id);
CREATE INDEX IF NOT EXISTS idx_obligations_category ON obligations(category);
CREATE INDEX IF NOT EXISTS idx_obligations_next_expected_at ON obligations(next_expected_at) WHERE next_expected_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_obligations_recurrence ON obligations(recurrence);
CREATE INDEX IF NOT EXISTS idx_obligations_risk_level ON obligations(risk_level);
CREATE INDEX IF NOT EXISTS idx_obligations_responsibility_id ON obligations(responsibility_id) WHERE responsibility_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_obligations_goal_id ON obligations(goal_id) WHERE goal_id IS NOT NULL;

-- Add foreign key constraints if tables exist (run after dependencies are created)
DO $$
BEGIN
  -- Add FK to responsibilities if table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'responsibilities') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'obligations_responsibility_id_fkey'
    ) THEN
      ALTER TABLE obligations
      ADD CONSTRAINT obligations_responsibility_id_fkey
      FOREIGN KEY (responsibility_id) REFERENCES public.responsibilities(id) ON DELETE SET NULL;
    END IF;
  END IF;

  -- Add FK to goals if table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'goals') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'obligations_goal_id_fkey'
    ) THEN
      ALTER TABLE obligations
      ADD CONSTRAINT obligations_goal_id_fkey
      FOREIGN KEY (goal_id) REFERENCES public.goals(id) ON DELETE SET NULL;
    END IF;
  END IF;
END $$;

-- RLS Policies
ALTER TABLE obligations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own obligations"
  ON obligations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert obligations"
  ON obligations FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own obligations"
  ON obligations FOR UPDATE
  USING (auth.uid() = user_id);

-- Prevention History: Problems avoided, not just actions taken
CREATE TABLE IF NOT EXISTS prevention_history (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  obligation_id TEXT REFERENCES obligations(id) ON DELETE SET NULL,
  prevention_type TEXT NOT NULL CHECK (prevention_type IN (
    'prevented_charge',
    'avoided_follow_up',
    'auto_handled_renewal',
    'caught_price_increase',
    'prevented_duplicate',
    'other'
  )),
  description TEXT NOT NULL, -- Consumer-friendly description
  estimated_value DECIMAL(10, 2), -- Estimated money/time saved
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prevention_history_user_id ON prevention_history(user_id);
CREATE INDEX IF NOT EXISTS idx_prevention_history_obligation_id ON prevention_history(obligation_id);
CREATE INDEX IF NOT EXISTS idx_prevention_history_occurred_at ON prevention_history(occurred_at DESC);

-- RLS Policies
ALTER TABLE prevention_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own prevention history"
  ON prevention_history FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert prevention history"
  ON prevention_history FOR INSERT
  WITH CHECK (true);

-- User Trust Level: Tracks trust transition after successful outcomes
CREATE TABLE IF NOT EXISTS user_trust_levels (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  autonomous_outcomes_count INTEGER NOT NULL DEFAULT 0,
  trust_level TEXT NOT NULL DEFAULT 'review_before' CHECK (trust_level IN (
    'review_before',
    'handle_unless_review',
    'fully_autonomous'
  )),
  last_trust_update_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_trust_levels_trust_level ON user_trust_levels(trust_level);

-- RLS Policies
ALTER TABLE user_trust_levels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own trust level"
  ON user_trust_levels FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can update trust levels"
  ON user_trust_levels FOR UPDATE
  USING (true);

-- Forgetting Index: Tracks what users stop interacting with
CREATE TABLE IF NOT EXISTS forgetting_index (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  last_interaction_at TIMESTAMPTZ NOT NULL,
  marked_automatic_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_forgetting_index_user_id ON forgetting_index(user_id);
CREATE INDEX IF NOT EXISTS idx_forgetting_index_last_interaction_at ON forgetting_index(last_interaction_at);

-- RLS Policies
ALTER TABLE forgetting_index ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own forgetting index"
  ON forgetting_index FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can update forgetting index"
  ON forgetting_index FOR UPDATE
  USING (true);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_obligation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_obligations_updated_at
  BEFORE UPDATE ON obligations
  FOR EACH ROW
  EXECUTE FUNCTION update_obligation_updated_at();

CREATE TRIGGER update_user_trust_levels_updated_at
  BEFORE UPDATE ON user_trust_levels
  FOR EACH ROW
  EXECUTE FUNCTION update_obligation_updated_at();

CREATE TRIGGER update_forgetting_index_updated_at
  BEFORE UPDATE ON forgetting_index
  FOR EACH ROW
  EXECUTE FUNCTION update_obligation_updated_at();
