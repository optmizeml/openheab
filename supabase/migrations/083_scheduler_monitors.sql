-- PHASE 3: Scheduler + Monitors
-- Enhanced scheduling with monitors and escalation

-- Responsibility Monitors: Poll events, check KPIs, trigger escalations
CREATE TABLE IF NOT EXISTS public.responsibility_monitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  monitor_type TEXT NOT NULL CHECK (monitor_type IN ('kpi_threshold', 'event_count', 'time_elapsed', 'custom')),
  condition_json JSONB NOT NULL, -- {operator: '>', value: 10, metric: 'emails_sent'}
  
  check_interval_minutes INTEGER NOT NULL DEFAULT 60,
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_checked_at TIMESTAMPTZ,
  
  escalation_action TEXT, -- What to do when triggered
  active BOOLEAN NOT NULL DEFAULT true,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_responsibility_monitors_responsibility_id ON public.responsibility_monitors(responsibility_id);
CREATE INDEX idx_responsibility_monitors_user_id ON public.responsibility_monitors(user_id);
CREATE INDEX idx_responsibility_monitors_next_check_at ON public.responsibility_monitors(next_check_at) WHERE active = true;

-- RLS Policies
ALTER TABLE public.responsibility_monitors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own monitors" ON public.responsibility_monitors
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own monitors" ON public.responsibility_monitors
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own monitors" ON public.responsibility_monitors
  FOR UPDATE USING (auth.uid() = user_id);

-- Add next_run_at to responsibilities if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'responsibilities' 
    AND column_name = 'next_run_at'
  ) THEN
    ALTER TABLE public.responsibilities
    ADD COLUMN next_run_at TIMESTAMPTZ;
  END IF;
END $$;

-- Add paused_at to responsibilities if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'responsibilities' 
    AND column_name = 'paused_at'
  ) THEN
    ALTER TABLE public.responsibilities
    ADD COLUMN paused_at TIMESTAMPTZ;
  END IF;
END $$;

-- Add index for efficient recurring responsibility queries
CREATE INDEX IF NOT EXISTS idx_responsibilities_next_run_at ON public.responsibilities(next_run_at) 
  WHERE cadence IN ('daily', 'weekly', 'monthly', 'forever') AND paused_at IS NULL;
