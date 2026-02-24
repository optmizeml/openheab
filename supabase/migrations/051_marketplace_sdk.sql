-- Marketplace SDK Enhancements
-- PHASE 24: Marketplace SDK + Verified Packs

-- Add signature and verification fields to marketplace_packs
ALTER TABLE marketplace_packs
ADD COLUMN IF NOT EXISTS signature JSONB,
ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'flagged')),
ADD COLUMN IF NOT EXISTS risk_score INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS validation_errors JSONB,
ADD COLUMN IF NOT EXISTS validation_warnings JSONB;

-- Pack Versions Table
CREATE TABLE IF NOT EXISTS pack_versions (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  manifest JSONB NOT NULL,
  signature JSONB,
  verified BOOLEAN DEFAULT false,
  published_at TIMESTAMPTZ,
  deprecated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pack_id, version)
);

-- Pack Ratings
CREATE TABLE IF NOT EXISTS pack_ratings (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pack_id, user_id)
);

-- Abuse Reports
CREATE TABLE IF NOT EXISTS abuse_reports (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  reported_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by TEXT REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  resolution TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pack Installations (tracking)
CREATE TABLE IF NOT EXISTS pack_installations (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  installed_at TIMESTAMPTZ DEFAULT NOW(),
  uninstalled_at TIMESTAMPTZ,
  active BOOLEAN DEFAULT true
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_pack_versions_pack_id ON pack_versions(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_versions_version ON pack_versions(version);
CREATE INDEX IF NOT EXISTS idx_pack_ratings_pack_id ON pack_ratings(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_ratings_user_id ON pack_ratings(user_id);
CREATE INDEX IF NOT EXISTS idx_abuse_reports_pack_id ON abuse_reports(pack_id);
CREATE INDEX IF NOT EXISTS idx_abuse_reports_status ON abuse_reports(status);
CREATE INDEX IF NOT EXISTS idx_pack_installations_pack_id ON pack_installations(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_user_id ON pack_installations(user_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_active ON pack_installations(active);

-- RLS Policies
ALTER TABLE pack_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE abuse_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_installations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view pack versions"
  ON pack_versions FOR SELECT
  USING (true);

CREATE POLICY "Pack authors can create versions"
  ON pack_versions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM marketplace_packs
      WHERE marketplace_packs.id = pack_versions.pack_id
      AND marketplace_packs.author_id = auth.uid()::text
    )
  );

CREATE POLICY "Anyone can view pack ratings"
  ON pack_ratings FOR SELECT
  USING (true);

CREATE POLICY "Users can create their own ratings"
  ON pack_ratings FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own ratings"
  ON pack_ratings FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Anyone can view abuse reports (limited)"
  ON abuse_reports FOR SELECT
  USING (
    auth.uid()::text = reported_by OR
    EXISTS (
      SELECT 1 FROM marketplace_packs
      WHERE marketplace_packs.id = abuse_reports.pack_id
      AND marketplace_packs.author_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create abuse reports"
  ON abuse_reports FOR INSERT
  WITH CHECK (auth.uid()::text = reported_by);

CREATE POLICY "Users can view their own installations"
  ON pack_installations FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can install packs"
  ON pack_installations FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own installations"
  ON pack_installations FOR UPDATE
  USING (auth.uid()::text = user_id);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_pack_ratings_updated_at ON pack_ratings;
CREATE TRIGGER update_pack_ratings_updated_at
  BEFORE UPDATE ON pack_ratings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_abuse_reports_updated_at ON abuse_reports;
CREATE TRIGGER update_abuse_reports_updated_at
  BEFORE UPDATE ON abuse_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Functions for pack statistics
CREATE OR REPLACE FUNCTION get_pack_rating_stats(pack_id_param TEXT)
RETURNS TABLE (
  average_rating NUMERIC,
  total_ratings INTEGER,
  rating_distribution JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COALESCE(AVG(rating), 0)::NUMERIC(3, 2) as average_rating,
    COUNT(*)::INTEGER as total_ratings,
    jsonb_build_object(
      '1', COUNT(*) FILTER (WHERE rating = 1),
      '2', COUNT(*) FILTER (WHERE rating = 2),
      '3', COUNT(*) FILTER (WHERE rating = 3),
      '4', COUNT(*) FILTER (WHERE rating = 4),
      '5', COUNT(*) FILTER (WHERE rating = 5)
    ) as rating_distribution
  FROM pack_ratings
  WHERE pack_id = pack_id_param;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE pack_versions IS 'Version history for marketplace packs';
COMMENT ON TABLE pack_ratings IS 'User ratings and reviews for packs';
COMMENT ON TABLE abuse_reports IS 'Abuse reports for packs';
COMMENT ON TABLE pack_installations IS 'Pack installation tracking';
