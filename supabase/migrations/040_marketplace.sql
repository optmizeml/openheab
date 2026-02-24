-- Marketplace & Ecosystem Tables
-- PHASE 12: Marketplace & Ecosystem

-- Marketplace Packs
CREATE TABLE IF NOT EXISTS marketplace_packs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('connector', 'workflow', 'template', 'integration')),
  author_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0.0',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected', 'published', 'deprecated')),
  verification TEXT NOT NULL DEFAULT 'unverified' CHECK (verification IN ('verified', 'community', 'unverified')),
  category TEXT,
  tags TEXT[] DEFAULT '{}',
  icon TEXT,
  documentation TEXT,
  code TEXT, -- Pack definition/code
  config JSONB, -- Configuration schema
  price INTEGER, -- In cents
  revenue_share NUMERIC(5, 2) DEFAULT 70.00, -- Percentage (0-100)
  download_count INTEGER DEFAULT 0,
  rating NUMERIC(3, 1) DEFAULT 0.0 CHECK (rating >= 0 AND rating <= 5),
  review_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

-- Pack Reviews
CREATE TABLE IF NOT EXISTS pack_reviews (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pack_id, user_id) -- One review per user per pack
);

-- Pack Installations
CREATE TABLE IF NOT EXISTS pack_installations (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  installed_at TIMESTAMPTZ DEFAULT NOW(),
  version TEXT NOT NULL,
  config JSONB,
  UNIQUE(pack_id, user_id) -- One installation per user per pack
);

-- Revenue Shares
CREATE TABLE IF NOT EXISTS revenue_shares (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL, -- In cents
  period TEXT NOT NULL, -- e.g., "2024-01"
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_status ON marketplace_packs(status);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_verification ON marketplace_packs(verification);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_type ON marketplace_packs(type);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_category ON marketplace_packs(category);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_author_id ON marketplace_packs(author_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_download_count ON marketplace_packs(download_count DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_rating ON marketplace_packs(rating DESC);
CREATE INDEX IF NOT EXISTS idx_pack_reviews_pack_id ON pack_reviews(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_reviews_user_id ON pack_reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_pack_id ON pack_installations(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_user_id ON pack_installations(user_id);
CREATE INDEX IF NOT EXISTS idx_revenue_shares_author_id ON revenue_shares(author_id);
CREATE INDEX IF NOT EXISTS idx_revenue_shares_period ON revenue_shares(period);
CREATE INDEX IF NOT EXISTS idx_revenue_shares_status ON revenue_shares(status);

-- RLS Policies
ALTER TABLE marketplace_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE revenue_shares ENABLE ROW LEVEL SECURITY;

-- Marketplace Packs: Anyone can view published packs, authors can manage their own
CREATE POLICY "Anyone can view published packs"
  ON marketplace_packs FOR SELECT
  USING (status = 'published');

CREATE POLICY "Authors can manage their own packs"
  ON marketplace_packs FOR ALL
  USING (auth.uid()::text = author_id);

-- Pack Reviews: Anyone can view, users can create their own
CREATE POLICY "Anyone can view pack reviews"
  ON pack_reviews FOR SELECT
  USING (true);

CREATE POLICY "Users can create their own reviews"
  ON pack_reviews FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own reviews"
  ON pack_reviews FOR UPDATE
  USING (auth.uid()::text = user_id);

-- Pack Installations: Users can view and manage their own
CREATE POLICY "Users can view their own installations"
  ON pack_installations FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can install packs"
  ON pack_installations FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can uninstall their packs"
  ON pack_installations FOR DELETE
  USING (auth.uid()::text = user_id);

-- Revenue Shares: Authors can view their own
CREATE POLICY "Authors can view their own revenue shares"
  ON revenue_shares FOR SELECT
  USING (auth.uid()::text = author_id);

-- Triggers
CREATE OR REPLACE FUNCTION update_marketplace_packs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_marketplace_packs_updated_at ON marketplace_packs;
CREATE TRIGGER update_marketplace_packs_updated_at
  BEFORE UPDATE ON marketplace_packs
  FOR EACH ROW
  EXECUTE FUNCTION update_marketplace_packs_updated_at();

-- Set published_at when status changes to published
CREATE OR REPLACE FUNCTION set_published_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'published' AND OLD.status != 'published' THEN
    NEW.published_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_published_at ON marketplace_packs;
CREATE TRIGGER set_published_at
  BEFORE UPDATE ON marketplace_packs
  FOR EACH ROW
  EXECUTE FUNCTION set_published_at();

COMMENT ON TABLE marketplace_packs IS 'Marketplace packs (connectors, workflows, templates, integrations)';
COMMENT ON TABLE pack_reviews IS 'User reviews and ratings for packs';
COMMENT ON TABLE pack_installations IS 'User installations of marketplace packs';
COMMENT ON TABLE revenue_shares IS 'Revenue share tracking for paid packs';
