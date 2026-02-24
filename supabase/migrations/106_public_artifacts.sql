-- Public Artifacts
-- Shareable outcome artifacts (Receipt / Brief / Before-After). Redacted payloads only.

CREATE TABLE IF NOT EXISTS public.public_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('receipt','brief','before_after')),
  payload_json JSONB NOT NULL DEFAULT '{}',
  public_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_public_artifacts_user ON public.public_artifacts(user_id);
CREATE INDEX IF NOT EXISTS idx_public_artifacts_id ON public.public_artifacts(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_public_artifacts_public_url ON public.public_artifacts(public_url) WHERE public_url IS NOT NULL;

ALTER TABLE public.public_artifacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can create artifacts" ON public.public_artifacts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owners and public can read artifacts" ON public.public_artifacts
  FOR SELECT USING (auth.uid() = user_id OR public_url IS NOT NULL);
