-- ExecuteOS Core Schema
-- Outcome-Only Execution Layer

-- Goals: User's desired outcomes
CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'paused', 'completed', 'failed')),
  input_json JSONB NOT NULL DEFAULT '{}', -- User's answers to start questions
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  paused_at TIMESTAMPTZ,
  error_message TEXT
);

CREATE INDEX idx_goals_user_id ON public.goals(user_id);
CREATE INDEX idx_goals_type ON public.goals(type);
CREATE INDEX idx_goals_status ON public.goals(status);

-- Execution Runs: Individual execution attempts
CREATE TABLE IF NOT EXISTS public.execution_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'canceled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  error TEXT,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_execution_runs_goal_id ON public.execution_runs(goal_id);
CREATE INDEX idx_execution_runs_status ON public.execution_runs(status);

-- Execution Events: Timeline feed
CREATE TABLE IF NOT EXISTS public.execution_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.execution_runs(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind TEXT NOT NULL CHECK (kind IN ('action', 'result', 'error', 'metric', 'info')),
  message TEXT NOT NULL,
  data_json JSONB DEFAULT '{}'
);

CREATE INDEX idx_execution_events_run_id ON public.execution_events(run_id);
CREATE INDEX idx_execution_events_goal_id ON public.execution_events(goal_id);
CREATE INDEX idx_execution_events_ts ON public.execution_events(ts DESC);

-- Outcome Metrics: Counter metrics per goal
CREATE TABLE IF NOT EXISTS public.outcome_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  key TEXT NOT NULL, -- e.g., 'clients_contacted', 'applications_submitted', 'posts_published'
  value NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(goal_id, key)
);

CREATE INDEX idx_outcome_metrics_goal_id ON public.outcome_metrics(goal_id);
CREATE INDEX idx_outcome_metrics_key ON public.outcome_metrics(key);

-- RLS Policies
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.execution_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.execution_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outcome_metrics ENABLE ROW LEVEL SECURITY;

-- Goals: Users can only see their own
CREATE POLICY "Users can view own goals" ON public.goals
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own goals" ON public.goals
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own goals" ON public.goals
  FOR UPDATE USING (auth.uid() = user_id);

-- Execution Runs: Users can only see their own (via goal)
CREATE POLICY "Users can view own execution runs" ON public.execution_runs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_runs.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own execution runs" ON public.execution_runs
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_runs.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own execution runs" ON public.execution_runs
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_runs.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Execution Events: Users can only see their own (via goal)
CREATE POLICY "Users can view own execution events" ON public.execution_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_events.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own execution events" ON public.execution_events
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_events.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Outcome Metrics: Users can only see their own (via goal)
CREATE POLICY "Users can view own outcome metrics" ON public.outcome_metrics
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = outcome_metrics.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own outcome metrics" ON public.outcome_metrics
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = outcome_metrics.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Function to update outcome metric
CREATE OR REPLACE FUNCTION update_outcome_metric(
  p_goal_id UUID,
  p_key TEXT,
  p_value NUMERIC
) RETURNS void AS $$
BEGIN
  INSERT INTO public.outcome_metrics (goal_id, key, value, updated_at)
  VALUES (p_goal_id, p_key, p_value, NOW())
  ON CONFLICT (goal_id, key)
  DO UPDATE SET
    value = p_value,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
