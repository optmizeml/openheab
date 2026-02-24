-- PHASE B: Risk Intelligence
-- Store risk assessments and acceptances

CREATE TABLE IF NOT EXISTS risk_assessments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assessment_id TEXT NOT NULL,
  domain TEXT NOT NULL CHECK (domain IN ('financial', 'legal', 'compliance', 'reputation', 'operational', 'low_risk')),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  requires_confirmation BOOLEAN NOT NULL DEFAULT false,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  risk_explanation TEXT NOT NULL,
  mitigation_steps JSONB,
  examples JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS risk_acceptances (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assessment_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  severity TEXT NOT NULL,
  accepted BOOLEAN NOT NULL,
  explanation TEXT,
  risk_explanation TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_risk_assessments_user_id ON risk_assessments(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_assessments_assessment_id ON risk_assessments(assessment_id);
CREATE INDEX IF NOT EXISTS idx_risk_acceptances_user_id ON risk_acceptances(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_acceptances_assessment_id ON risk_acceptances(assessment_id);

-- RLS
ALTER TABLE risk_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE risk_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own risk assessments"
  ON risk_assessments FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own risk assessments"
  ON risk_assessments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own risk acceptances"
  ON risk_acceptances FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own risk acceptances"
  ON risk_acceptances FOR INSERT
  WITH CHECK (auth.uid() = user_id);
