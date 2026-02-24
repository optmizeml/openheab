-- Operational Profiles v2
-- Durable profile table used by engine + UI. Real personalization, not just settings.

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

-- top_context: { role: string, primary_goals: string[], common_tools: string[] }
-- approval_policy: { payments: bool, browser: string, connectors: string }

CREATE INDEX IF NOT EXISTS idx_operational_profiles_user ON public.operational_profiles(user_id);

ALTER TABLE public.operational_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own operational profile" ON public.operational_profiles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own operational profile" ON public.operational_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own operational profile" ON public.operational_profiles
  FOR UPDATE USING (auth.uid() = user_id);
