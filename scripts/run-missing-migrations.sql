-- Run this in Supabase SQL Editor (same way you ran 110).
-- Copy the ENTIRE file and paste → Run.
-- Order: 098, 101, 104 (delegation table), 105, 106, 108, 109.

-- ========== 098: user_preferences unique on user_id ==========
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_preferences' AND column_name = 'id') THEN
      IF NOT EXISTS (
        SELECT 1 FROM pg_indexes WHERE tablename = 'user_preferences' AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
      ) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS idx_user_preferences_user_id_unique ON public.user_preferences(user_id);
      END IF;
    END IF;
  END IF;
END $$;

-- ========== 101: run_waits ==========
CREATE TABLE IF NOT EXISTS run_waits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  wait_reason TEXT NOT NULL DEFAULT 'AUTHENTICATION',
  connector_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_run_waits_user_connector_created ON run_waits (user_id, connector_id, created_at DESC);

-- ========== 104: delegation_links + delegation_intakes (needed before 109) ==========
CREATE TABLE IF NOT EXISTS public.delegation_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_delegation_links_slug ON public.delegation_links(slug);
CREATE TABLE IF NOT EXISTS public.delegation_intakes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id UUID NOT NULL REFERENCES public.delegation_links(id) ON DELETE CASCADE,
  responsibility_text TEXT NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined'))
);
CREATE INDEX IF NOT EXISTS idx_delegation_intakes_link ON public.delegation_intakes(link_id);
ALTER TABLE public.delegation_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegation_intakes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read delegation links by slug" ON public.delegation_links FOR SELECT USING (true);
CREATE POLICY "Users can manage own delegation links" ON public.delegation_links FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Anyone can insert delegation intakes" ON public.delegation_intakes FOR INSERT WITH CHECK (true);
CREATE POLICY "Link owners can read intakes" ON public.delegation_intakes FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.delegation_links dl WHERE dl.id = link_id AND dl.user_id = auth.uid())
);

-- ========== 105: operational_profiles ==========
CREATE TABLE IF NOT EXISTS public.operational_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  timezone TEXT DEFAULT 'UTC',
  working_hours JSONB DEFAULT '{"days":[1,2,3,4,5],"start":"09:00","end":"17:00"}',
  communication_style TEXT DEFAULT 'direct' CHECK (communication_style IN ('direct','warm','concise','detailed')),
  risk_tolerance TEXT DEFAULT 'medium' CHECK (risk_tolerance IN ('low','medium','high')),
  approval_policy JSONB DEFAULT '{"payments":true,"browser":"mode","connectors":"jit"}',
  default_proof_level TEXT DEFAULT 'standard' CHECK (default_proof_level IN ('standard','strict')),
  priorities_ranked JSONB DEFAULT '["Money","Time","Health","Relationships","Compliance"]',
  top_context JSONB DEFAULT '{}',
  pos_brief TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_operational_profiles_user ON public.operational_profiles(user_id);
ALTER TABLE public.operational_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own operational profile" ON public.operational_profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own operational profile" ON public.operational_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own operational profile" ON public.operational_profiles FOR UPDATE USING (auth.uid() = user_id);

-- ========== 106: public_artifacts ==========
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
CREATE POLICY "Owners can create artifacts" ON public.public_artifacts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners and public can read artifacts" ON public.public_artifacts FOR SELECT USING (auth.uid() = user_id OR public_url IS NOT NULL);

-- ========== 108: rate_limits ==========
CREATE TABLE IF NOT EXISTS public.rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  user_id TEXT,
  count INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_scope_ip ON public.rate_limits(scope, ip_hash);
CREATE INDEX IF NOT EXISTS idx_rate_limits_scope_user ON public.rate_limits(scope, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON public.rate_limits(window_start);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- ========== 109: delegation_status_machine ==========
ALTER TABLE public.delegation_intakes
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS declined_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS goal_id UUID,
  ADD COLUMN IF NOT EXISTS run_id UUID;
UPDATE public.delegation_intakes SET status = 'approved' WHERE status = 'accepted';
ALTER TABLE public.delegation_intakes DROP CONSTRAINT IF EXISTS delegation_intakes_status_check;
ALTER TABLE public.delegation_intakes ADD CONSTRAINT delegation_intakes_status_check
  CHECK (status IN ('pending', 'approved', 'declined'));
