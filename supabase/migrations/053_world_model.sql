-- World Model Engine
-- PHASE A — WORLD MODEL ENGINE

-- World Beliefs Table
CREATE TABLE IF NOT EXISTS world_beliefs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('user', 'business', 'person', 'project', 'risk', 'constraint', 'preference', 'fact')),
  entity_id TEXT NOT NULL,
  attribute TEXT NOT NULL,
  value JSONB NOT NULL,
  confidence NUMERIC(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  source TEXT NOT NULL CHECK (source IN ('user_explicit', 'user_implicit', 'inference', 'external', 'system')),
  source_details TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decay_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.01 CHECK (decay_rate >= 0 AND decay_rate <= 1),
  last_verified TIMESTAMPTZ,
  contradictions TEXT[] DEFAULT '{}',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- World Contradictions Table
CREATE TABLE IF NOT EXISTS world_contradictions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  belief_ids TEXT[] NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('direct', 'temporal', 'logical')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'minor')),
  description TEXT NOT NULL,
  resolution TEXT CHECK (resolution IN ('resolved', 'pending', 'ignored')),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_world_beliefs_user_id ON world_beliefs(user_id);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_entity ON world_beliefs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_attribute ON world_beliefs(entity_type, entity_id, attribute);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_timestamp ON world_beliefs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_confidence ON world_beliefs(confidence DESC);
CREATE INDEX IF NOT EXISTS idx_world_contradictions_user_id ON world_contradictions(user_id);
CREATE INDEX IF NOT EXISTS idx_world_contradictions_resolution ON world_contradictions(resolution) WHERE resolution = 'pending';

-- RLS Policies
ALTER TABLE world_beliefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE world_contradictions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own beliefs"
  ON world_beliefs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own beliefs"
  ON world_beliefs FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own beliefs"
  ON world_beliefs FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can delete their own beliefs"
  ON world_beliefs FOR DELETE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own contradictions"
  ON world_contradictions FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own contradictions"
  ON world_contradictions FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own contradictions"
  ON world_contradictions FOR UPDATE
  USING (auth.uid()::text = user_id);

-- Triggers
CREATE OR REPLACE FUNCTION update_world_beliefs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_world_beliefs_updated_at
  BEFORE UPDATE ON world_beliefs
  FOR EACH ROW
  EXECUTE FUNCTION update_world_beliefs_updated_at();

CREATE OR REPLACE FUNCTION update_world_contradictions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_world_contradictions_updated_at
  BEFORE UPDATE ON world_contradictions
  FOR EACH ROW
  EXECUTE FUNCTION update_world_contradictions_updated_at();

-- Comments
COMMENT ON TABLE world_beliefs IS 'Persistent world model beliefs with confidence, source, and decay';
COMMENT ON TABLE world_contradictions IS 'Detected contradictions in world model beliefs';
COMMENT ON COLUMN world_beliefs.decay_rate IS 'Exponential decay rate per day (0-1, higher = faster decay)';
COMMENT ON COLUMN world_beliefs.confidence IS 'Confidence score 0-1, decays over time based on decay_rate';
