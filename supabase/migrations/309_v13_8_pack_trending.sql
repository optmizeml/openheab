-- V13.8 — Pack trending, featured, and public proof columns. Append-only / service_role only.

-- A) pack_trending_daily (materialized-ish)
CREATE TABLE IF NOT EXISTS pack_trending_daily (
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  day DATE NOT NULL,
  views INT NOT NULL DEFAULT 0,
  installs INT NOT NULL DEFAULT 0,
  shares INT NOT NULL DEFAULT 0,
  score INT NOT NULL DEFAULT 0,
  PRIMARY KEY (pack_code, day)
);

CREATE INDEX IF NOT EXISTS idx_pack_trending_daily_day_score ON pack_trending_daily(day, score DESC);

ALTER TABLE pack_trending_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pack_trending_daily" ON pack_trending_daily FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE pack_trending_daily IS 'V13.8: Daily aggregates for trending. Service_role only.';

-- B) pack_featured (manual + auto list)
CREATE TABLE IF NOT EXISTS pack_featured (
  pack_code TEXT PRIMARY KEY REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  featured_rank INT NOT NULL DEFAULT 100,
  reason TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE pack_featured ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pack_featured" ON pack_featured FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE pack_featured IS 'V13.8: Featured packs. reason internal only.';

-- C) pack_definitions safe proof columns
ALTER TABLE pack_definitions ADD COLUMN IF NOT EXISTS last_installed_at TIMESTAMPTZ NULL;
ALTER TABLE pack_definitions ADD COLUMN IF NOT EXISTS installs_7d INT NOT NULL DEFAULT 0;
ALTER TABLE pack_definitions ADD COLUMN IF NOT EXISTS shares_7d INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_pack_definitions_installs_7d ON pack_definitions(installs_7d DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_shares_7d ON pack_definitions(shares_7d DESC) WHERE is_listed = true;

COMMENT ON COLUMN pack_definitions.last_installed_at IS 'V13.8: Last install event time.';
COMMENT ON COLUMN pack_definitions.installs_7d IS 'V13.8: Install count last 7 days.';
COMMENT ON COLUMN pack_definitions.shares_7d IS 'V13.8: Share/copy count last 7 days.';
