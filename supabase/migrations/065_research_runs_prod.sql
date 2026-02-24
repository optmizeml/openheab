-- PHASE 3: Evidence-Grade Research Runtime
-- Enhanced tables for research run storage and rerun capability

-- Research runs (for storing and rerunning research)
CREATE TABLE IF NOT EXISTS research_runs (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  brief JSONB NOT NULL, -- EvidenceGradeResearchBrief
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  can_rerun BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX idx_research_runs_user ON research_runs(user_id);
CREATE INDEX idx_research_runs_created ON research_runs(created_at DESC);
CREATE INDEX idx_research_runs_query ON research_runs(query);

-- Research proof anchors (for evidence-grade verification)
CREATE TABLE IF NOT EXISTS research_proof_anchors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  research_id TEXT NOT NULL REFERENCES research_runs(id) ON DELETE CASCADE,
  claim_id TEXT NOT NULL,
  source_ids TEXT[] NOT NULL,
  source_urls TEXT[] NOT NULL,
  source_titles TEXT[] NOT NULL,
  extracted_at TIMESTAMPTZ NOT NULL,
  verification_hash TEXT NOT NULL,
  triangulation_score REAL NOT NULL,
  confidence REAL NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_proof_anchors_research ON research_proof_anchors(research_id);
CREATE INDEX idx_proof_anchors_claim ON research_proof_anchors(claim_id);
CREATE INDEX idx_proof_anchors_verification ON research_proof_anchors(verification_hash);

-- RLS Policies
ALTER TABLE research_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_proof_anchors ENABLE ROW LEVEL SECURITY;

-- Users can only access their own research runs
CREATE POLICY "Users can view their own research runs"
  ON research_runs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own research runs"
  ON research_runs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own research runs"
  ON research_runs FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only access proof anchors for their research runs
CREATE POLICY "Users can view proof anchors for their research"
  ON research_proof_anchors FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_runs
      WHERE research_runs.id = research_proof_anchors.research_id
      AND research_runs.user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert proof anchors"
  ON research_proof_anchors FOR INSERT
  WITH CHECK (true); -- System can insert for any research run
