-- Public invites table (solo to team upgrade path)

CREATE TABLE IF NOT EXISTS public_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES auth.users(id),
  token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  claimed_at TIMESTAMPTZ,
  claimed_by_user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_invites_org
ON public_invites(organization_id, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_invites_created_by
ON public_invites(created_by_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_invites_token
ON public_invites(token) WHERE claimed_at IS NULL;

COMMENT ON TABLE public_invites IS 'One-time invite links for solo to team upgrade';
COMMENT ON COLUMN public_invites.token IS 'HMAC token for invite URL';
COMMENT ON COLUMN public_invites.expires_at IS 'Invite expires 10 minutes after creation';

ALTER TABLE public_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role public_invites" ON public_invites;
CREATE POLICY "Service role public_invites" ON public_invites
  FOR ALL TO service_role USING (true) WITH CHECK (true);
