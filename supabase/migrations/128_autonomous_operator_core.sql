/**
 * AUTONOMOUS OPERATOR CORE
 * Responsibility Loop: Responsibility → Attempts → Verification → Monitoring → Recovery → Maintained Reality
 * A run ending does NOT end responsibility.
 */

-- ========== LAYER 1 — ACCESS ENGINE ==========
-- Domain-aware authentication; never hardcode login flows.

CREATE TABLE IF NOT EXISTS domain_access_profiles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  login_methods_seen TEXT[] NOT NULL DEFAULT '{}',
  known_entry_points TEXT[] NOT NULL DEFAULT '{}',
  session_validity_pattern JSONB DEFAULT '{}',
  mfa_types_seen TEXT[] NOT NULL DEFAULT '{}',
  last_success_strategy_id TEXT,
  failure_patterns JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_domain_access_profiles_user_domain ON domain_access_profiles(user_id, domain);

CREATE TABLE IF NOT EXISTS session_vaults (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  encrypted_cookies BYTEA,
  local_storage_snapshot BYTEA,
  fingerprint TEXT NOT NULL,
  last_validated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expiry_estimate TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_session_vaults_user_domain ON session_vaults(user_id, domain);

CREATE TABLE IF NOT EXISTS login_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain_access_profile_id TEXT NOT NULL REFERENCES domain_access_profiles(id) ON DELETE CASCADE,
  strategy_type TEXT NOT NULL CHECK (strategy_type IN ('password', 'magic_link', 'otp', 'oauth', 'recovery', 'step_up')),
  steps JSONB NOT NULL DEFAULT '[]',
  success_rate DECIMAL(5, 4) NOT NULL DEFAULT 0,
  last_used TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_strategies_profile ON login_strategies(domain_access_profile_id);

CREATE TABLE IF NOT EXISTS challenge_resolver_state (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  challenge_type TEXT NOT NULL CHECK (challenge_type IN ('email_code', 'sms_otp', 'authenticator', 'confirmation_prompt', 'captcha', 'unusual_activity')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolving', 'resolved', 'human_input_required', 'failed')),
  minimal_input_hint TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_challenge_resolver_run ON challenge_resolver_state(run_id);

-- ========== LAYER 2 — ACTION ENGINE ==========
-- Multi-path execution; semantic targeting (no fixed selectors).

CREATE TABLE IF NOT EXISTS action_plans (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  goal TEXT NOT NULL,
  expected_state_change JSONB NOT NULL DEFAULT '{}',
  reversible BOOLEAN NOT NULL DEFAULT false,
  strategies JSONB NOT NULL DEFAULT '[]',
  verification_methods JSONB NOT NULL DEFAULT '[]',
  fallback_tree JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_action_plans_run ON action_plans(run_id);
CREATE INDEX IF NOT EXISTS idx_action_plans_responsibility ON action_plans(responsibility_id);

CREATE TABLE IF NOT EXISTS element_targets (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT NOT NULL,
  visual_label TEXT,
  surrounding_text TEXT,
  relative_position JSONB,
  historical_match TEXT,
  role_prediction TEXT,
  ranking_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_element_targets_domain ON element_targets(domain);

-- ========== LAYER 3 — VERIFICATION ENGINE ==========
-- (verification_reports and verification_sources created after persistent_cases)

-- ========== LAYER 4 — RECOVERY ENGINE ==========
-- Persistent case until real-world state is confirmed; retry ladder.

CREATE TABLE IF NOT EXISTS persistent_cases (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  run_id UUID,
  target_state JSONB NOT NULL DEFAULT '{}',
  current_state JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'attempting', 'verifying', 'maintained', 'escalated', 'closed')),
  next_retry_at TIMESTAMPTZ,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0,
  last_attempt_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_persistent_cases_responsibility ON persistent_cases(responsibility_id);
CREATE INDEX IF NOT EXISTS idx_persistent_cases_goal ON persistent_cases(goal_id);
CREATE INDEX IF NOT EXISTS idx_persistent_cases_next_retry ON persistent_cases(next_retry_at) WHERE status IN ('open', 'attempting');

CREATE TABLE IF NOT EXISTS case_attempts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  persistent_case_id TEXT NOT NULL REFERENCES persistent_cases(id) ON DELETE CASCADE,
  run_id UUID,
  strategy_used TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('progress', 'no_progress', 'blocked', 'error')),
  details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_attempts_case ON case_attempts(persistent_case_id);

CREATE TABLE IF NOT EXISTS case_escalations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  persistent_case_id TEXT NOT NULL REFERENCES persistent_cases(id) ON DELETE CASCADE,
  escalation_type TEXT NOT NULL CHECK (escalation_type IN ('retry_immediate', 'retry_delayed', 'alternate_path', 'support_contact', 'scheduled_recheck', 'future_event_verification')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  executed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_escalations_case ON case_escalations(persistent_case_id);

-- Verification reports (after persistent_cases exists)
CREATE TABLE IF NOT EXISTS verification_reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  persistent_case_id TEXT REFERENCES persistent_cases(id) ON DELETE SET NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('confirmed', 'uncertain', 'disputed')),
  sources_agreed INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_reports_run ON verification_reports(run_id);
CREATE INDEX IF NOT EXISTS idx_verification_reports_case ON verification_reports(persistent_case_id);

CREATE TABLE IF NOT EXISTS verification_sources (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  verification_report_id TEXT NOT NULL REFERENCES verification_reports(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('interface_state', 'confirmation_message', 'email_received', 'future_state_check', 'counterparty_ack', 'document_proof')),
  value JSONB NOT NULL DEFAULT '{}',
  agrees BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_sources_report ON verification_sources(verification_report_id);

-- ========== RE-VERIFICATION (REALITY MAINTENANCE) ==========
-- After success: schedule periodic re-verification; if state reverts → reopen case.

CREATE TABLE IF NOT EXISTS re_verification_schedules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  persistent_case_id TEXT NOT NULL REFERENCES persistent_cases(id) ON DELETE CASCADE,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE CASCADE,
  next_check_at TIMESTAMPTZ NOT NULL,
  check_reason TEXT NOT NULL,
  last_checked_at TIMESTAMPTZ,
  state_reverted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_re_verification_next_check ON re_verification_schedules(next_check_at) WHERE state_reverted = false;

-- RLS
ALTER TABLE domain_access_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_vaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_resolver_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE element_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE persistent_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE re_verification_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users own domain access profiles" ON domain_access_profiles FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users own session vaults" ON session_vaults FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users own login strategies via profile" ON login_strategies FOR ALL USING (
  EXISTS (SELECT 1 FROM domain_access_profiles d WHERE d.id = domain_access_profile_id AND d.user_id = auth.uid())
);
CREATE POLICY "System challenge resolver" ON challenge_resolver_state FOR ALL USING (true);
CREATE POLICY "System action plans" ON action_plans FOR ALL USING (true);
CREATE POLICY "System element targets" ON element_targets FOR ALL USING (true);
CREATE POLICY "System verification reports" ON verification_reports FOR ALL USING (true);
CREATE POLICY "System verification sources" ON verification_sources FOR ALL USING (true);
CREATE POLICY "Users own persistent cases via responsibility" ON persistent_cases FOR ALL USING (
  responsibility_id IS NULL OR EXISTS (SELECT 1 FROM responsibilities r WHERE r.id = responsibility_id AND r.user_id = auth.uid())
);
CREATE POLICY "System case attempts" ON case_attempts FOR ALL USING (true);
CREATE POLICY "System case escalations" ON case_escalations FOR ALL USING (true);
CREATE POLICY "System re-verification" ON re_verification_schedules FOR ALL USING (true);

-- Trigger
CREATE OR REPLACE FUNCTION update_autonomous_operator_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_domain_access_profiles_updated_at
  BEFORE UPDATE ON domain_access_profiles FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_session_vaults_updated_at
  BEFORE UPDATE ON session_vaults FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_login_strategies_updated_at
  BEFORE UPDATE ON login_strategies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_challenge_resolver_state_updated_at
  BEFORE UPDATE ON challenge_resolver_state FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_action_plans_updated_at
  BEFORE UPDATE ON action_plans FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_persistent_cases_updated_at
  BEFORE UPDATE ON persistent_cases FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_re_verification_schedules_updated_at
  BEFORE UPDATE ON re_verification_schedules FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
