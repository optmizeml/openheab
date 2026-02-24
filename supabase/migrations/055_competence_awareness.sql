-- PHASE E: Competence Awareness Layer
-- Tracks system competence per domain with confidence and success rates

CREATE TABLE IF NOT EXISTS competence_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  success_rate DECIMAL(5, 4) NOT NULL DEFAULT 0.0 CHECK (success_rate >= 0 AND success_rate <= 1),
  average_confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.0 CHECK (average_confidence >= 0 AND average_confidence <= 1),
  competence_level TEXT NOT NULL DEFAULT 'learning' CHECK (competence_level IN ('expert', 'proficient', 'capable', 'learning', 'novice')),
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_success_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_competence_tracking_user_id ON competence_tracking(user_id);
CREATE INDEX IF NOT EXISTS idx_competence_tracking_domain ON competence_tracking(domain);
CREATE INDEX IF NOT EXISTS idx_competence_tracking_competence_level ON competence_tracking(competence_level);

-- RLS Policies
ALTER TABLE competence_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own competence tracking"
  ON competence_tracking FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own competence tracking"
  ON competence_tracking FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own competence tracking"
  ON competence_tracking FOR UPDATE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_competence_tracking_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_competence_tracking_updated_at
  BEFORE UPDATE ON competence_tracking
  FOR EACH ROW
  EXECUTE FUNCTION update_competence_tracking_updated_at();
