-- Intent events: persist every IntentEnvelope for audit and "wrong task" debugging
CREATE TABLE IF NOT EXISTS public.intent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_action_id text NOT NULL,
  source text NOT NULL CHECK (source IN ('chat_input', 'chip', 'widget', 'command', 'resume_button')),
  user_text text NOT NULL DEFAULT '',
  normalized_text text,
  thread_id text,
  goal_id uuid REFERENCES public.goals(id) ON DELETE SET NULL,
  run_id uuid REFERENCES public.execution_runs(id) ON DELETE SET NULL,
  ui_context jsonb DEFAULT '{}',
  timestamp timestamptz NOT NULL DEFAULT now(),
  confidence_dial_setting numeric,
  autopilot_mode text,
  strict_mode boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_intent_events_user_created ON public.intent_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_intent_events_client_action ON public.intent_events(client_action_id);
CREATE INDEX IF NOT EXISTS idx_intent_events_goal ON public.intent_events(goal_id) WHERE goal_id IS NOT NULL;

ALTER TABLE public.intent_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY intent_events_user ON public.intent_events
  FOR ALL USING (auth.uid() = user_id);

COMMENT ON TABLE public.intent_events IS 'Every user submission wrapped in IntentEnvelope; single source of truth for intent audit';
