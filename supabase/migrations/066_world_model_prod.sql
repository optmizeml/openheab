-- PHASE 4: Production-Grade World Model Engine
-- Enhanced tables for gentle clarification and extended entity types

-- Gentle Clarifications (for contradiction resolution)
CREATE TABLE IF NOT EXISTS world_gentle_clarifications (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contradiction_id TEXT NOT NULL REFERENCES world_contradictions(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  options JSONB DEFAULT '[]',
  suggested_resolution TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  presented_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_gentle_clarifications_user ON world_gentle_clarifications(user_id);
CREATE INDEX idx_gentle_clarifications_contradiction ON world_gentle_clarifications(contradiction_id);
CREATE INDEX idx_gentle_clarifications_resolved ON world_gentle_clarifications(resolved_at);

-- Update world_beliefs to support extended entity types
ALTER TABLE world_beliefs 
  DROP CONSTRAINT IF EXISTS world_beliefs_entity_type_check;

ALTER TABLE world_beliefs
  ADD CONSTRAINT world_beliefs_entity_type_check 
  CHECK (entity_type IN (
    'user', 'business', 'offers', 'icp', 'contacts', 'projects', 
    'constraints', 'person', 'risk', 'preference', 'fact'
  ));

-- Add fields for enhanced beliefs
ALTER TABLE world_beliefs
  ADD COLUMN IF NOT EXISTS related_entities TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS importance TEXT CHECK (importance IN ('critical', 'high', 'medium', 'low'));

CREATE INDEX idx_world_beliefs_importance ON world_beliefs(importance);
CREATE INDEX idx_world_beliefs_tags ON world_beliefs USING GIN(tags);

-- RLS Policies
ALTER TABLE world_gentle_clarifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own gentle clarifications"
  ON world_gentle_clarifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own gentle clarifications"
  ON world_gentle_clarifications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own gentle clarifications"
  ON world_gentle_clarifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
