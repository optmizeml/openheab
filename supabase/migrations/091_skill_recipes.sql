-- Skill Recipes: persist successful browser skill runs per user/domain/intent
-- RLS: user can only access their own recipes

CREATE TABLE IF NOT EXISTS public.skill_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  intent_hash TEXT NOT NULL,
  intent TEXT,
  skill_id TEXT NOT NULL,
  recipe_json JSONB NOT NULL,
  success_count INTEGER NOT NULL DEFAULT 1,
  last_success_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deprecated', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, domain, intent_hash)
);

CREATE INDEX IF NOT EXISTS idx_skill_recipes_user_domain_intent
  ON public.skill_recipes(user_id, domain, intent_hash);
CREATE INDEX IF NOT EXISTS idx_skill_recipes_domain ON public.skill_recipes(domain);
CREATE INDEX IF NOT EXISTS idx_skill_recipes_updated ON public.skill_recipes(updated_at DESC);

ALTER TABLE public.skill_recipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY skill_recipes_select_own ON public.skill_recipes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY skill_recipes_insert_own ON public.skill_recipes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY skill_recipes_update_own ON public.skill_recipes
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY skill_recipes_delete_own ON public.skill_recipes
  FOR DELETE USING (auth.uid() = user_id);

COMMENT ON TABLE public.skill_recipes IS 'Persisted successful web skill recipes keyed by user, domain, and intent hash for replay';
