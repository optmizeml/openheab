-- Phase 6: Public Sharing and Gallery
-- Enables shareable execution receipts and public gallery

-- Add public flag to goals
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS public BOOLEAN DEFAULT FALSE NOT NULL;

-- Add share_token for secure sharing (optional, for future)
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS share_token TEXT;

-- Create index for gallery queries
CREATE INDEX IF NOT EXISTS idx_goals_public ON public.goals(public, status, created_at DESC) WHERE public = TRUE;

-- Create unique index on share_token (if using tokens)
CREATE UNIQUE INDEX IF NOT EXISTS idx_goals_share_token ON public.goals(share_token) WHERE share_token IS NOT NULL;

-- Function to generate share token (optional)
CREATE OR REPLACE FUNCTION public.generate_share_token()
RETURNS TEXT AS $$
BEGIN
  RETURN encode(gen_random_bytes(16), 'base64url');
END;
$$ LANGUAGE plpgsql;
