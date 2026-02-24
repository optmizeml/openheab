/**
 * TRUST INFRASTRUCTURE LAYER
 * 
 * Makes ExecutionOS safe, reversible, explainable, and accountable
 */

-- ActionRecord: Every real-world change creates a record with reversibility info
CREATE TABLE IF NOT EXISTS action_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL, -- References execution_runs(id) if exists
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID, -- References goals(id) if exists
  domain TEXT NOT NULL,
  action_type TEXT NOT NULL, -- 'cancel_subscription', 'send_email', 'submit_form', 'download', etc.
  action_description TEXT NOT NULL, -- Human-readable description
  reversible BOOLEAN NOT NULL DEFAULT false,
  reversal_method TEXT CHECK (reversal_method IN ('browser_path', 'email', 'support', 'api', 'none')),
  reversal_path TEXT, -- Specific path/instructions for reversal
  reversal_window_minutes INTEGER, -- Minutes until action becomes irreversible
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ, -- When verification confirmed the action
  reversal_attempted_at TIMESTAMPTZ,
  reversal_succeeded_at TIMESTAMPTZ,
  confidence_level TEXT NOT NULL DEFAULT 'needs_review' CHECK (confidence_level IN ('certain', 'very_likely', 'needs_review')),
  proof_json JSONB DEFAULT '{}', -- Screenshots, receipts, confirmation pages
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_action_records_run_id ON action_records(run_id);
CREATE INDEX IF NOT EXISTS idx_action_records_user_id ON action_records(user_id);
CREATE INDEX IF NOT EXISTS idx_action_records_goal_id ON action_records(goal_id) WHERE goal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_action_records_reversible ON action_records(reversible) WHERE reversible = true;
CREATE INDEX IF NOT EXISTS idx_action_records_performed_at ON action_records(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_action_records_confidence_level ON action_records(confidence_level);

-- Add FK constraints if tables exist
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'execution_runs') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'action_records_run_id_fkey'
    ) THEN
      ALTER TABLE action_records
      ADD CONSTRAINT action_records_run_id_fkey
      FOREIGN KEY (run_id) REFERENCES public.execution_runs(id) ON DELETE SET NULL;
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'goals') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'action_records_goal_id_fkey'
    ) THEN
      ALTER TABLE action_records
      ADD CONSTRAINT action_records_goal_id_fkey
      FOREIGN KEY (goal_id) REFERENCES public.goals(id) ON DELETE SET NULL;
    END IF;
  END IF;
END $$;

-- RLS Policies
ALTER TABLE action_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own action records"
  ON action_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert action records"
  ON action_records FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own action records"
  ON action_records FOR UPDATE
  USING (auth.uid() = user_id);

-- Human-Readable Explanations: Non-technical explanations for each action
CREATE TABLE IF NOT EXISTS action_explanations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  action_record_id TEXT NOT NULL REFERENCES action_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  why_this_worked TEXT NOT NULL, -- Human-readable explanation
  confirmation_page TEXT, -- What page confirmed it
  signal_matched TEXT, -- What signal matched
  what_would_happen_otherwise TEXT, -- What would have happened without action
  technical_details JSONB DEFAULT '{}', -- Hidden technical details (not shown to user)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_action_explanations_action_record_id ON action_explanations(action_record_id);
CREATE INDEX IF NOT EXISTS idx_action_explanations_user_id ON action_explanations(user_id);

-- RLS Policies
ALTER TABLE action_explanations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own action explanations"
  ON action_explanations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert action explanations"
  ON action_explanations FOR INSERT
  WITH CHECK (true);

-- Risk Previews: Pre-action risk assessment
CREATE TABLE IF NOT EXISTS risk_previews (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  what_could_go_wrong TEXT NOT NULL,
  mitigation TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  shown_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_previews_run_id ON risk_previews(run_id);
CREATE INDEX IF NOT EXISTS idx_risk_previews_user_id ON risk_previews(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_previews_risk_level ON risk_previews(risk_level);

-- RLS Policies
ALTER TABLE risk_previews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own risk previews"
  ON risk_previews FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert risk previews"
  ON risk_previews FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own risk previews"
  ON risk_previews FOR UPDATE
  USING (auth.uid() = user_id);

-- Accountability Log: Immutable timeline of all changes
CREATE TABLE IF NOT EXISTS accountability_log (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_record_id TEXT NOT NULL REFERENCES action_records(id) ON DELETE CASCADE,
  change_description TEXT NOT NULL, -- What changed
  verification_status TEXT NOT NULL CHECK (verification_status IN ('pending', 'verified', 'failed', 'reversed')),
  reversibility_status TEXT NOT NULL CHECK (reversibility_status IN ('reversible', 'reversing', 'reversed', 'irreversible', 'expired')),
  proof_available BOOLEAN NOT NULL DEFAULT false,
  proof_url TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Immutable: no updated_at, no UPDATE policy
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_accountability_log_user_id ON accountability_log(user_id);
CREATE INDEX IF NOT EXISTS idx_accountability_log_action_record_id ON accountability_log(action_record_id);
CREATE INDEX IF NOT EXISTS idx_accountability_log_logged_at ON accountability_log(logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_accountability_log_verification_status ON accountability_log(verification_status);

-- RLS Policies (read-only for accountability)
ALTER TABLE accountability_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own accountability log"
  ON accountability_log FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert accountability log"
  ON accountability_log FOR INSERT
  WITH CHECK (true);

-- No UPDATE policy - log is immutable

-- Recovery Actions: Automatic recovery attempts when verification fails
CREATE TABLE IF NOT EXISTS recovery_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  action_record_id TEXT NOT NULL REFERENCES action_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recovery_type TEXT NOT NULL CHECK (recovery_type IN ('retry', 'alternate_path', 'notify', 'manual_suggestion')),
  recovery_status TEXT NOT NULL DEFAULT 'pending' CHECK (recovery_status IN ('pending', 'attempting', 'succeeded', 'failed', 'escalated')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempted_at TIMESTAMPTZ,
  succeeded_at TIMESTAMPTZ,
  failure_reason TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recovery_actions_action_record_id ON recovery_actions(action_record_id);
CREATE INDEX IF NOT EXISTS idx_recovery_actions_user_id ON recovery_actions(user_id);
CREATE INDEX IF NOT EXISTS idx_recovery_actions_recovery_status ON recovery_actions(recovery_status) WHERE recovery_status IN ('pending', 'attempting');

-- RLS Policies
ALTER TABLE recovery_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own recovery actions"
  ON recovery_actions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert recovery actions"
  ON recovery_actions FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update recovery actions"
  ON recovery_actions FOR UPDATE
  USING (true);

-- Trigger to update updated_at for recovery_actions
CREATE OR REPLACE FUNCTION update_recovery_actions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_recovery_actions_updated_at
  BEFORE UPDATE ON recovery_actions
  FOR EACH ROW
  EXECUTE FUNCTION update_recovery_actions_updated_at();
