-- PHASE F: Taste & Originality Engine
-- Tracks user style preferences and taste configuration

CREATE TABLE IF NOT EXISTS style_priors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  preference TEXT NOT NULL,
  examples TEXT[] NOT NULL DEFAULT '{}',
  strength DECIMAL(3, 2) NOT NULL DEFAULT 0.7 CHECK (strength >= 0 AND strength <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain, preference)
);

CREATE TABLE IF NOT EXISTS user_taste_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  use_contrastive_ideation BOOLEAN NOT NULL DEFAULT false,
  require_opinionated BOOLEAN NOT NULL DEFAULT false,
  apply_style_priors BOOLEAN NOT NULL DEFAULT true,
  creative_risk_mode BOOLEAN NOT NULL DEFAULT false,
  originality_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.3 CHECK (originality_weight >= 0 AND originality_weight <= 1),
  quality_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.4 CHECK (quality_weight >= 0 AND quality_weight <= 1),
  opinionated_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.2 CHECK (opinionated_weight >= 0 AND opinionated_weight <= 1),
  style_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.1 CHECK (style_weight >= 0 AND style_weight <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_style_priors_user_id ON style_priors(user_id);
CREATE INDEX IF NOT EXISTS idx_style_priors_domain ON style_priors(domain);
CREATE INDEX IF NOT EXISTS idx_user_taste_config_user_id ON user_taste_config(user_id);

-- RLS Policies
ALTER TABLE style_priors ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_taste_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own style priors"
  ON style_priors FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own style priors"
  ON style_priors FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own style priors"
  ON style_priors FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own style priors"
  ON style_priors FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own taste config"
  ON user_taste_config FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own taste config"
  ON user_taste_config FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own taste config"
  ON user_taste_config FOR UPDATE
  USING (auth.uid() = user_id);

-- Triggers to update updated_at
CREATE OR REPLACE FUNCTION update_style_priors_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_style_priors_updated_at
  BEFORE UPDATE ON style_priors
  FOR EACH ROW
  EXECUTE FUNCTION update_style_priors_updated_at();

CREATE OR REPLACE FUNCTION update_user_taste_config_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_taste_config_updated_at
  BEFORE UPDATE ON user_taste_config
  FOR EACH ROW
  EXECUTE FUNCTION update_user_taste_config_updated_at();
