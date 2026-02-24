-- PHASE 9: Viral Growth & Status
-- Shareable receipts, referrals, status mechanics

-- Shareable Receipts (enhanced receipts with before/after, how it worked)
CREATE TABLE IF NOT EXISTS public.shareable_receipts (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL REFERENCES public.outcome_receipts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  task TEXT NOT NULL,
  outcome TEXT NOT NULL,
  time_saved INTEGER NOT NULL, -- minutes
  before_after JSONB, -- {before: string, after: string}
  how_it_worked TEXT,
  actions_completed INTEGER NOT NULL,
  proof_bundle JSONB,
  shareable_url TEXT NOT NULL,
  public_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shareable_receipts_user_id ON public.shareable_receipts(user_id);
CREATE INDEX idx_shareable_receipts_receipt_id ON public.shareable_receipts(receipt_id);
CREATE INDEX idx_shareable_receipts_public_url ON public.shareable_receipts(public_url);

-- Receipt Shares (track sharing)
CREATE TABLE IF NOT EXISTS public.receipt_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id TEXT NOT NULL REFERENCES public.shareable_receipts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, -- 'twitter', 'linkedin', 'facebook', 'email', etc.
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_receipt_shares_receipt_id ON public.receipt_shares(receipt_id);
CREATE INDEX idx_receipt_shares_platform ON public.receipt_shares(platform);

-- User Status (operating level, streaks, etc.)
CREATE TABLE IF NOT EXISTS public.user_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
  operating_level INTEGER NOT NULL DEFAULT 1 CHECK (operating_level >= 1 AND operating_level <= 10),
  streak_days INTEGER NOT NULL DEFAULT 0,
  total_time_saved INTEGER NOT NULL DEFAULT 0, -- minutes
  total_tasks_completed INTEGER NOT NULL DEFAULT 0,
  handled_while_away INTEGER NOT NULL DEFAULT 0,
  leaderboard_opt_in BOOLEAN NOT NULL DEFAULT false,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_status_operating_level ON public.user_status(operating_level DESC);
CREATE INDEX idx_user_status_streak_days ON public.user_status(streak_days DESC);
CREATE INDEX idx_user_status_total_time_saved ON public.user_status(total_time_saved DESC);
CREATE INDEX idx_user_status_leaderboard_opt_in ON public.user_status(leaderboard_opt_in) WHERE leaderboard_opt_in = true;

-- Add leaderboard_opt_in to user_preferences if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_preferences' 
    AND column_name = 'leaderboard_opt_in'
  ) THEN
    ALTER TABLE public.user_preferences
    ADD COLUMN leaderboard_opt_in BOOLEAN DEFAULT false;
  END IF;
END $$;

-- RLS Policies
ALTER TABLE public.shareable_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipt_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_status ENABLE ROW LEVEL SECURITY;

-- Users can view their own shareable receipts
CREATE POLICY "Users can view own shareable receipts" ON public.shareable_receipts
  FOR SELECT USING (auth.uid() = user_id);

-- Public can view shareable receipts via public_url
CREATE POLICY "Public can view shareable receipts" ON public.shareable_receipts
  FOR SELECT USING (true); -- Public receipts are viewable by anyone

-- Users can insert their own receipt shares
CREATE POLICY "Users can insert own receipt shares" ON public.receipt_shares
  FOR INSERT WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Users can view their own status
CREATE POLICY "Users can view own status" ON public.user_status
  FOR SELECT USING (auth.uid() = user_id);

-- Users can update their own status
CREATE POLICY "Users can update own status" ON public.user_status
  FOR UPDATE USING (auth.uid() = user_id);

-- Public can view leaderboard (for opted-in users only)
CREATE POLICY "Public can view leaderboard" ON public.user_status
  FOR SELECT USING (leaderboard_opt_in = true);
