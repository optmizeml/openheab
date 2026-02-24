-- Evaluation Reports Table
-- PHASE H: Quality & Self-Improvement

CREATE TABLE IF NOT EXISTS evaluation_reports (
  id TEXT PRIMARY KEY,
  total_prompts INTEGER NOT NULL,
  passed INTEGER NOT NULL,
  failed INTEGER NOT NULL,
  pass_rate NUMERIC NOT NULL CHECK (pass_rate >= 0 AND pass_rate <= 1),
  category_breakdown JSONB DEFAULT '{}',
  degradation_alerts TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evaluation_reports_created_at ON evaluation_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_evaluation_reports_pass_rate ON evaluation_reports(pass_rate);

-- RLS Policies
ALTER TABLE evaluation_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can insert evaluation reports"
  ON evaluation_reports FOR INSERT
  WITH CHECK (true); -- System can create reports

CREATE POLICY "Users can view evaluation reports"
  ON evaluation_reports FOR SELECT
  USING (true); -- Public read access

COMMENT ON TABLE evaluation_reports IS 'Stores evaluation suite results for quality monitoring';
