-- Deliverables System
-- Guaranteed Value Mode: Every goal produces tangible deliverables

-- Deliverables table
CREATE TABLE IF NOT EXISTS public.deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  type TEXT NOT NULL, -- 'plan', 'draft', 'list', 'next_actions', 'script', 'template', 'schedule'
  title TEXT NOT NULL,
  content_json JSONB, -- Structured content (for lists, plans, etc.)
  content_text TEXT, -- Plain text content (for drafts, scripts, etc.)
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deliverables_goal_id ON public.deliverables(goal_id);
CREATE INDEX idx_deliverables_type ON public.deliverables(type);
CREATE INDEX idx_deliverables_status ON public.deliverables(status);

-- RLS Policies
ALTER TABLE public.deliverables ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own deliverables" ON public.deliverables
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = deliverables.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own deliverables" ON public.deliverables
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = deliverables.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own deliverables" ON public.deliverables
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = deliverables.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Add deliverable_created event kind
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed',
    'deliverable_created'
  ));
