/**
 * AUTONOMOUS COVERAGE EXPANSION
 * 
 * PHASE 1: Coverage Map Model
 * Tracks what surfaces are covered and what should be added next
 */

-- CoverageSurface: Tracks connected surfaces (billing portals, email inboxes, etc.)
CREATE TABLE IF NOT EXISTS coverage_surfaces (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  surface_type TEXT NOT NULL CHECK (surface_type IN (
    'billing_portal',
    'email_inbox',
    'receipts',
    'bank_portal',
    'app_store',
    'subscriptions_hub',
    'invoices_portal'
  )),
  status TEXT NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'connected', 'needs_you', 'degraded')),
  last_checked_at TIMESTAMPTZ,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain, surface_type)
);

CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_user_id ON coverage_surfaces(user_id);
CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_domain ON coverage_surfaces(domain);
CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_status ON coverage_surfaces(status);
CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_surface_type ON coverage_surfaces(surface_type);

-- CoverageSuggestion: Proposes new surfaces to connect
CREATE TABLE IF NOT EXISTS coverage_suggestions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  suggested_surface_type TEXT NOT NULL CHECK (suggested_surface_type IN (
    'billing_portal',
    'email_inbox',
    'receipts',
    'bank_portal',
    'app_store',
    'subscriptions_hub',
    'invoices_portal'
  )),
  reason TEXT NOT NULL, -- Generalized reason (no merchant names)
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  source TEXT NOT NULL CHECK (source IN ('browser_discovery', 'email_discovery', 'device_session', 'manual')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ, -- When user connects or dismisses
  dismissed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_user_id ON coverage_suggestions(user_id);
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_domain ON coverage_suggestions(domain);
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_resolved_at ON coverage_suggestions(resolved_at) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_confidence ON coverage_suggestions(confidence DESC);
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_created_at ON coverage_suggestions(created_at DESC);

-- RLS Policies
ALTER TABLE coverage_surfaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE coverage_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own coverage surfaces"
  ON coverage_surfaces FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert coverage surfaces"
  ON coverage_surfaces FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own coverage surfaces"
  ON coverage_surfaces FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own coverage suggestions"
  ON coverage_suggestions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert coverage suggestions"
  ON coverage_suggestions FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own coverage suggestions"
  ON coverage_suggestions FOR UPDATE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_coverage_surfaces_updated_at
  BEFORE UPDATE ON coverage_surfaces
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Add coverage_last_suggestion_shown to user_preferences if table exists
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    ALTER TABLE user_preferences
    ADD COLUMN IF NOT EXISTS coverage_last_suggestion_shown TIMESTAMPTZ;
  END IF;
END $$;
