/**
 * OPERATOR CORE PERFECTION PASS
 * Verification independence classes, auth families, progress signals.
 */

-- Verification: independence class per source
ALTER TABLE verification_sources
  ADD COLUMN IF NOT EXISTS independence_class TEXT
  CHECK (independence_class IN (
    'ui_state', 'out_of_band_message', 'artifact', 'counterparty_ack', 'time_delayed_recheck', 'payment_ledger'
  ));

CREATE INDEX IF NOT EXISTS idx_verification_sources_independence ON verification_sources(independence_class);

-- Domain access: auth family and related domains (SSO + subdomains)
ALTER TABLE domain_access_profiles
  ADD COLUMN IF NOT EXISTS auth_family_key TEXT,
  ADD COLUMN IF NOT EXISTS related_domains TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_domain_access_profiles_auth_family ON domain_access_profiles(auth_family_key);

-- Action plans: progress signals for strategy switching
ALTER TABLE action_plans
  ADD COLUMN IF NOT EXISTS progress_signals JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS max_hops INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS persistent_case_id TEXT REFERENCES persistent_cases(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_action_plans_persistent_case ON action_plans(persistent_case_id);

-- Case retry runs: link execution to case (goal metadata already can hold source)
-- persistent_cases already has goal_id/run_id; we create new goal+run per retry with metadata source='case_retry'
-- No new table; use goals.metadata->>'source' = 'case_retry' and metadata->>'persistentCaseId'

-- Re-verification: track if browser action needed
ALTER TABLE re_verification_schedules
  ADD COLUMN IF NOT EXISTS requires_browser_action BOOLEAN NOT NULL DEFAULT false;
