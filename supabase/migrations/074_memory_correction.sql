-- PHASE E: Memory Correction & Forgiveness
-- Store memory corrections and versioning

CREATE TABLE IF NOT EXISTS memory_corrections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_belief_id TEXT NOT NULL,
  correction_type TEXT NOT NULL CHECK (correction_type IN ('forget', 'correct', 'update')),
  correction TEXT NOT NULL,
  new_value JSONB,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Add versioning columns to world_model_beliefs if not exists
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS previous_version_id TEXT;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS forgotten BOOLEAN DEFAULT false;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS forgotten_at TIMESTAMPTZ;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS forgotten_reason TEXT;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS superseded BOOLEAN DEFAULT false;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMPTZ;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS superseded_by_version INTEGER;

CREATE INDEX IF NOT EXISTS idx_memory_corrections_user_id ON memory_corrections(user_id);
CREATE INDEX IF NOT EXISTS idx_memory_corrections_belief_id ON memory_corrections(original_belief_id);
CREATE INDEX IF NOT EXISTS idx_world_model_beliefs_version ON world_model_beliefs(version);
CREATE INDEX IF NOT EXISTS idx_world_model_beliefs_forgotten ON world_model_beliefs(forgotten);

-- RLS
ALTER TABLE memory_corrections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own memory corrections"
  ON memory_corrections FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own memory corrections"
  ON memory_corrections FOR INSERT
  WITH CHECK (auth.uid() = user_id);
