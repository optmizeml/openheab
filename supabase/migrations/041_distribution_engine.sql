-- Distribution Engine Tables
-- PHASE 14: Distribution Engine

-- Outcome Receipts
CREATE TABLE IF NOT EXISTS outcome_receipts (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task TEXT NOT NULL,
  outcome TEXT NOT NULL,
  time_saved INTEGER NOT NULL, -- minutes
  actions_completed INTEGER NOT NULL,
  proof_bundle JSONB,
  shareable_url TEXT NOT NULL,
  public_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Public Proof Pages
CREATE TABLE IF NOT EXISTS public_proof_pages (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL REFERENCES outcome_receipts(id) ON DELETE CASCADE,
  public_slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  outcome TEXT NOT NULL,
  time_saved INTEGER NOT NULL,
  actions_completed INTEGER NOT NULL,
  proof_bundle JSONB,
  view_count INTEGER DEFAULT 0,
  share_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Referrals
CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  referrer_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id TEXT REFERENCES auth.users(id) ON DELETE SET NULL,
  referral_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'expired')),
  reward JSONB, -- { type, amount, description }
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_outcome_receipts_user_id ON outcome_receipts(user_id);
CREATE INDEX IF NOT EXISTS idx_outcome_receipts_run_id ON outcome_receipts(run_id);
CREATE INDEX IF NOT EXISTS idx_outcome_receipts_created_at ON outcome_receipts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_public_proof_pages_slug ON public_proof_pages(public_slug);
CREATE INDEX IF NOT EXISTS idx_public_proof_pages_view_count ON public_proof_pages(view_count DESC);
CREATE INDEX IF NOT EXISTS idx_public_proof_pages_share_count ON public_proof_pages(share_count DESC);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referral_code ON referrals(referral_code);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);

-- RLS Policies
ALTER TABLE outcome_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_proof_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;

-- Outcome Receipts: Users can view their own receipts
CREATE POLICY "Users can view their own receipts"
  ON outcome_receipts FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own receipts"
  ON outcome_receipts FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Public Proof Pages: Anyone can view (public)
CREATE POLICY "Anyone can view public proof pages"
  ON public_proof_pages FOR SELECT
  USING (true);

-- Referrals: Users can view their own referrals
CREATE POLICY "Users can view their own referrals"
  ON referrals FOR SELECT
  USING (auth.uid()::text = referrer_id OR auth.uid()::text = referred_id);

CREATE POLICY "Users can create their own referrals"
  ON referrals FOR INSERT
  WITH CHECK (auth.uid()::text = referrer_id);

-- Function to increment share count
CREATE OR REPLACE FUNCTION increment_share_count(page_slug TEXT)
RETURNS void AS $$
BEGIN
  UPDATE public_proof_pages
  SET share_count = share_count + 1
  WHERE public_slug = page_slug;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE outcome_receipts IS 'Shareable outcome receipts with time saved metrics';
COMMENT ON TABLE public_proof_pages IS 'Public proof pages for viral sharing';
COMMENT ON TABLE referrals IS 'Referral system for viral growth';
