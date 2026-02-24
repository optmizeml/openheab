-- Voice DNA Tables
-- PHASE 6: Style & Voice DNA

-- Voice Profiles
CREATE TABLE IF NOT EXISTS voice_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('personal', 'brand', 'custom')),
  tone TEXT NOT NULL CHECK (tone IN ('formal', 'casual', 'professional', 'friendly', 'authoritative', 'conversational')),
  formality NUMERIC(3, 2) DEFAULT 0.5 CHECK (formality >= 0 AND formality <= 1),
  average_length TEXT CHECK (average_length IN ('short', 'medium', 'long')),
  rhythm TEXT CHECK (rhythm IN ('fast', 'moderate', 'deliberate')),
  sentence_structure TEXT CHECK (sentence_structure IN ('simple', 'moderate', 'complex')),
  vocabulary TEXT CHECK (vocabulary IN ('simple', 'moderate', 'sophisticated')),
  punctuation TEXT CHECK (punctuation IN ('minimal', 'standard', 'liberal')),
  use_of_emojis TEXT CHECK (use_of_emojis IN ('none', 'rare', 'occasional', 'frequent')),
  use_of_contractions TEXT CHECK (use_of_contractions IN ('never', 'rare', 'sometimes', 'always')),
  active_voice NUMERIC(3, 2) DEFAULT 0.7 CHECK (active_voice >= 0 AND active_voice <= 1),
  examples TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Writing Samples
CREATE TABLE IF NOT EXISTS writing_samples (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  voice_profile_id TEXT REFERENCES voice_profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  source TEXT, -- e.g., "email", "blog_post", "social_media"
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_profiles_user_id ON voice_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_voice_profiles_type ON voice_profiles(type);
CREATE INDEX IF NOT EXISTS idx_writing_samples_user_id ON writing_samples(user_id);
CREATE INDEX IF NOT EXISTS idx_writing_samples_voice_profile_id ON writing_samples(voice_profile_id);

-- RLS Policies
ALTER TABLE voice_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE writing_samples ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own voice profiles"
  ON voice_profiles FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own voice profiles"
  ON voice_profiles FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own writing samples"
  ON writing_samples FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own writing samples"
  ON writing_samples FOR ALL
  USING (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_voice_profile_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_voice_profiles_updated_at ON voice_profiles;
CREATE TRIGGER update_voice_profiles_updated_at
  BEFORE UPDATE ON voice_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_voice_profile_updated_at();

COMMENT ON TABLE voice_profiles IS 'Stores user voice profiles (personal, brand, custom) for consistent writing style';
COMMENT ON TABLE writing_samples IS 'Stores writing samples used to create voice profiles';
