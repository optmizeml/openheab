-- Research Sessions Tables
-- PHASE 19: Web Research Agent (Manus++ with Trust)

-- Research Sessions
CREATE TABLE IF NOT EXISTS research_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  summary TEXT,
  confidence NUMERIC(3, 2), -- 0-1
  claim_graph JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Research Sources
CREATE TABLE IF NOT EXISTS research_sources (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT,
  snippet TEXT,
  content TEXT,
  published_date DATE,
  author TEXT,
  domain TEXT,
  recency_score NUMERIC(3, 2), -- 0-1
  source_score NUMERIC(3, 2), -- 0-1
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Research Claims
CREATE TABLE IF NOT EXISTS research_claims (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES research_sources(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  confidence NUMERIC(3, 2) NOT NULL, -- 0-1
  uncertainty TEXT,
  extracted_at TIMESTAMPTZ DEFAULT NOW()
);

-- Research Contradictions
CREATE TABLE IF NOT EXISTS research_contradictions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
  claim1_id TEXT NOT NULL REFERENCES research_claims(id) ON DELETE CASCADE,
  claim2_id TEXT NOT NULL REFERENCES research_claims(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  explanation TEXT,
  detected_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_research_sessions_user_id ON research_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_research_sessions_created_at ON research_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_research_sources_session_id ON research_sources(session_id);
CREATE INDEX IF NOT EXISTS idx_research_sources_domain ON research_sources(domain);
CREATE INDEX IF NOT EXISTS idx_research_claims_session_id ON research_claims(session_id);
CREATE INDEX IF NOT EXISTS idx_research_claims_source_id ON research_claims(source_id);
CREATE INDEX IF NOT EXISTS idx_research_contradictions_session_id ON research_contradictions(session_id);

-- RLS Policies
ALTER TABLE research_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_contradictions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own research sessions"
  ON research_sessions FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own research sessions"
  ON research_sessions FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own sources"
  ON research_sources FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_sources.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own sources"
  ON research_sources FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_sources.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can view their own claims"
  ON research_claims FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_claims.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own claims"
  ON research_claims FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_claims.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can view their own contradictions"
  ON research_contradictions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_contradictions.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own contradictions"
  ON research_contradictions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_contradictions.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

COMMENT ON TABLE research_sessions IS 'Stores research sessions with claim graphs and summaries';
COMMENT ON TABLE research_sources IS 'Stores research sources with recency and reliability scores';
COMMENT ON TABLE research_claims IS 'Stores extracted claims linked to sources';
COMMENT ON TABLE research_contradictions IS 'Stores detected contradictions between claims';
