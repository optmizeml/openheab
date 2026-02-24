-- Lightweight persistence for responsibility confirmation continuity.
-- Used only to improve future confirmation phrasing (e.g. "You asked me to follow up — I've sent another message.").

CREATE TABLE IF NOT EXISTS public.handled_responsibility_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL,
  run_id TEXT,
  summary_short TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_handled_summaries_user_created
  ON public.handled_responsibility_summaries(user_id, created_at DESC);

ALTER TABLE public.handled_responsibility_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own handled summaries"
  ON public.handled_responsibility_summaries
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
