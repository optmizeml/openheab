-- Browser Storage State
-- Phase 2: Per-user encrypted storage state for browser automation

CREATE TABLE IF NOT EXISTS public.browser_storage_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  state JSONB NOT NULL, -- Encrypted browser storage state (cookies, localStorage, etc.)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX idx_browser_storage_state_user_id ON public.browser_storage_state(user_id);

ALTER TABLE public.browser_storage_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own browser storage state" ON public.browser_storage_state
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update own browser storage state" ON public.browser_storage_state
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own browser storage state" ON public.browser_storage_state
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Execution Screenshots (if not exists)
CREATE TABLE IF NOT EXISTS public.execution_screenshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES public.execution_runs(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  screenshot_data TEXT NOT NULL, -- Base64 encoded
  dom_snapshot TEXT, -- HTML snapshot
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_screenshots_goal_id ON public.execution_screenshots(goal_id);
CREATE INDEX idx_execution_screenshots_run_id ON public.execution_screenshots(run_id);
CREATE INDEX idx_execution_screenshots_user_id ON public.execution_screenshots(user_id);

ALTER TABLE public.execution_screenshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own screenshots" ON public.execution_screenshots
  FOR SELECT USING (auth.uid() = user_id);
