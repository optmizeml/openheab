-- Lead Sourcing System
-- First-class execution capability for lead discovery and management

-- Leads table
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  company TEXT,
  role TEXT,
  website TEXT,
  source TEXT NOT NULL CHECK (source IN ('csv', 'paste', 'auto', 'api')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'replied', 'qualified', 'ignored')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Deduplication: one lead per email per goal
  UNIQUE(goal_id, email)
);

CREATE INDEX idx_leads_goal_id ON public.leads(goal_id);
CREATE INDEX idx_leads_user_id ON public.leads(user_id);
CREATE INDEX idx_leads_email ON public.leads(email);
CREATE INDEX idx_leads_status ON public.leads(status);
CREATE INDEX idx_leads_source ON public.leads(source);

-- Enable RLS
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Users can view their own leads
CREATE POLICY "Users can view own leads" ON public.leads
  FOR SELECT USING (auth.uid() = user_id);

-- Users can create their own leads
CREATE POLICY "Users can create own leads" ON public.leads
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own leads
CREATE POLICY "Users can update own leads" ON public.leads
  FOR UPDATE USING (auth.uid() = user_id);

-- Function to get leads for a goal
CREATE OR REPLACE FUNCTION public.get_goal_leads(p_goal_id UUID)
RETURNS TABLE (
  id UUID,
  email TEXT,
  name TEXT,
  company TEXT,
  role TEXT,
  website TEXT,
  source TEXT,
  status TEXT,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    l.id,
    l.email,
    l.name,
    l.company,
    l.role,
    l.website,
    l.source,
    l.status,
    l.created_at
  FROM public.leads l
  WHERE l.goal_id = p_goal_id
  ORDER BY l.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to count leads by status for a goal
CREATE OR REPLACE FUNCTION public.count_goal_leads_by_status(p_goal_id UUID)
RETURNS TABLE (
  status TEXT,
  count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    l.status,
    COUNT(*)::BIGINT as count
  FROM public.leads l
  WHERE l.goal_id = p_goal_id
  GROUP BY l.status;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add new event kinds for lead sourcing
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed',
    'deliverable_created',
    'upgrade_required', 'rate_limited', 'cap_reached',
    'leads_imported', 'leads_deduped', 'lead_search_started', 'lead_found', 'leads_sourced'
  ));
