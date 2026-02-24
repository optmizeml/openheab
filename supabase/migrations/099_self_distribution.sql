/**
 * SELF DISTRIBUTION ENGINE
 * 
 * ExecutionOS spreads as a consequence of doing work
 * Every successful protection event creates shareable incident pages
 */

-- PHASE 1: Shareable Incident Pages
CREATE TABLE IF NOT EXISTS incident_pages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id TEXT REFERENCES execution_runs(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL,
  generalized_description TEXT NOT NULL,
  proof_type TEXT NOT NULL,
  prevented_category TEXT NOT NULL CHECK (prevented_category IN ('billing_issue', 'subscription_renewal', 'refund_problem', 'duplicate_charge', 'price_increase', 'unused_subscription')),
  public_token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  view_count INTEGER NOT NULL DEFAULT 0,
  share_count INTEGER NOT NULL DEFAULT 0,
  acquired_users INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_incident_pages_public_token ON incident_pages(public_token);
CREATE INDEX IF NOT EXISTS idx_incident_pages_prevented_category ON incident_pages(prevented_category);
CREATE INDEX IF NOT EXISTS idx_incident_pages_created_at ON incident_pages(created_at DESC);

-- RLS Policies
ALTER TABLE incident_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view incident pages"
  ON incident_pages FOR SELECT
  USING (true);

CREATE POLICY "Users can view their own incident pages"
  ON incident_pages FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert incident pages"
  ON incident_pages FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update incident pages"
  ON incident_pages FOR UPDATE
  USING (true);

-- PHASE 7: Silent Growth Metrics
CREATE TABLE IF NOT EXISTS acquisition_tracking (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  acquisition_source TEXT NOT NULL CHECK (acquisition_source IN ('outcome', 'share', 'problem_search', 'direct', 'other')),
  incident_page_id TEXT REFERENCES incident_pages(id),
  referrer_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_acquisition_tracking_user_id ON acquisition_tracking(user_id);
CREATE INDEX IF NOT EXISTS idx_acquisition_tracking_source ON acquisition_tracking(acquisition_source);
CREATE INDEX IF NOT EXISTS idx_acquisition_tracking_created_at ON acquisition_tracking(created_at DESC);

-- RLS Policies
ALTER TABLE acquisition_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view acquisition tracking"
  ON acquisition_tracking FOR SELECT
  USING (true);

CREATE POLICY "System can insert acquisition tracking"
  ON acquisition_tracking FOR INSERT
  WITH CHECK (true);
