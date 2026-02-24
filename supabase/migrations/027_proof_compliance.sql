-- Proof & Compliance Tables

-- Action Approvals
CREATE TABLE IF NOT EXISTS action_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL,
  approved BOOLEAN DEFAULT false,
  approved_at TIMESTAMPTZ,
  approved_by TEXT, -- User ID who approved
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(action_id)
);

-- Proof Bundles
CREATE TABLE IF NOT EXISTS proof_bundles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bundle JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Compliance Settings
CREATE TABLE IF NOT EXISTS user_compliance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'safe' CHECK (mode IN ('safe', 'power')),
  approval_required BOOLEAN DEFAULT true,
  rate_limits JSONB DEFAULT '{"emailsPerDay": 50, "actionsPerHour": 20}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_action_approvals_user ON action_approvals(user_id);
CREATE INDEX IF NOT EXISTS idx_action_approvals_action ON action_approvals(action_id);
CREATE INDEX IF NOT EXISTS idx_proof_bundles_user ON proof_bundles(user_id);
CREATE INDEX IF NOT EXISTS idx_proof_bundles_created ON proof_bundles(created_at);

-- RLS Policies
ALTER TABLE action_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_compliance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own approvals"
  ON action_approvals FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own proof bundles"
  ON proof_bundles FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage own compliance"
  ON user_compliance FOR ALL
  USING (auth.uid()::text = user_id);
