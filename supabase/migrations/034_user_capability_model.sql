-- User Capability Model
-- PHASE 2: Adaptive User Model

CREATE TABLE IF NOT EXISTS user_capability_model (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Verbosity preference
  verbosity_preference TEXT DEFAULT 'medium' CHECK (verbosity_preference IN ('low', 'medium', 'high')),
  verbosity_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (verbosity_confidence >= 0 AND verbosity_confidence <= 1),
  
  -- Risk tolerance
  risk_tolerance TEXT DEFAULT 'medium' CHECK (risk_tolerance IN ('low', 'medium', 'high')),
  risk_tolerance_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (risk_tolerance_confidence >= 0 AND risk_tolerance_confidence <= 1),
  
  -- Correction frequency (0-1, where 1 = very frequent corrections)
  correction_frequency NUMERIC(3, 2) DEFAULT 0.1 CHECK (correction_frequency >= 0 AND correction_frequency <= 1),
  correction_frequency_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (correction_frequency_confidence >= 0 AND correction_frequency_confidence <= 1),
  
  -- Decisiveness
  decisiveness TEXT DEFAULT 'medium' CHECK (decisiveness IN ('low', 'medium', 'high')),
  decisiveness_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (decisiveness_confidence >= 0 AND decisiveness_confidence <= 1),
  
  -- Derived metrics
  average_response_time NUMERIC(10, 2), -- seconds
  average_correction_delay NUMERIC(10, 2), -- seconds
  
  -- Metadata
  interaction_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_capability_model_user_id ON user_capability_model(user_id);
CREATE INDEX IF NOT EXISTS idx_user_capability_model_updated_at ON user_capability_model(updated_at);

-- RLS Policies
ALTER TABLE user_capability_model ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own capability model"
  ON user_capability_model FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own capability model"
  ON user_capability_model FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own capability model"
  ON user_capability_model FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_capability_model_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_user_capability_model_updated_at ON user_capability_model;
CREATE TRIGGER update_user_capability_model_updated_at
  BEFORE UPDATE ON user_capability_model
  FOR EACH ROW
  EXECUTE FUNCTION update_user_capability_model_updated_at();

COMMENT ON TABLE user_capability_model IS 'Stores adaptive user capability model (verbosity, risk tolerance, correction frequency, decisiveness) for personalizing system behavior';
