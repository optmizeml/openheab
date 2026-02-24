-- PHASE 1: Responsibility Contract Engine
-- Extends responsibilities with explicit contracts, KPIs, and verification

-- Responsibility Contracts: Explicit "done means" definitions
CREATE TABLE IF NOT EXISTS public.responsibility_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  -- Contract definition
  objective TEXT NOT NULL, -- Plain language: "Get 10 qualified calls this week"
  authority_scopes JSONB NOT NULL DEFAULT '[]', -- ["email_send", "calendar_write", "crm_read"]
  budget_caps JSONB DEFAULT '{}', -- {money: 100, time: "1 week", risk: "medium"}
  verification_plan JSONB NOT NULL DEFAULT '{}', -- How to confirm done
  persistence TEXT NOT NULL DEFAULT 'once' CHECK (persistence IN ('once', 'ongoing', 'recurring')),
  
  -- SLAs
  target_completion_date TIMESTAMPTZ,
  check_in_frequency INTERVAL, -- How often to verify progress
  
  -- Status
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'failed', 'cancelled')),
  verified_at TIMESTAMPTZ,
  verified_by TEXT, -- 'system' | 'user' | 'third_party'
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_responsibility_contracts_responsibility_id ON public.responsibility_contracts(responsibility_id);
CREATE INDEX idx_responsibility_contracts_user_id ON public.responsibility_contracts(user_id);
CREATE INDEX idx_responsibility_contracts_status ON public.responsibility_contracts(status);

-- Responsibility KPIs: Measurable outcomes
CREATE TABLE IF NOT EXISTS public.responsibility_kpis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.responsibility_contracts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  kpi_key TEXT NOT NULL, -- e.g., "qualified_calls", "emails_sent", "revenue"
  target_value NUMERIC,
  current_value NUMERIC DEFAULT 0,
  unit TEXT, -- "calls", "emails", "dollars"
  
  last_checked_at TIMESTAMPTZ,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(responsibility_id, kpi_key)
);

CREATE INDEX idx_responsibility_kpis_responsibility_id ON public.responsibility_kpis(responsibility_id);
CREATE INDEX idx_responsibility_kpis_contract_id ON public.responsibility_kpis(contract_id);

-- Responsibility Events: Append-only log with proof pointers
CREATE TABLE IF NOT EXISTS public.responsibility_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.responsibility_contracts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  event_type TEXT NOT NULL, -- 'action_taken', 'verification_check', 'kpi_updated', 'state_changed'
  event_data JSONB NOT NULL DEFAULT '{}',
  
  -- Proof pointers
  proof_id UUID, -- References execution_actions.id or other proof sources
  proof_type TEXT, -- 'execution_action', 'browser_snapshot', 'api_response', 'user_confirmation'
  proof_url TEXT, -- Link to proof if external
  
  -- Verification
  verified BOOLEAN DEFAULT false,
  verified_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_responsibility_events_responsibility_id ON public.responsibility_events(responsibility_id);
CREATE INDEX idx_responsibility_events_contract_id ON public.responsibility_events(contract_id);
CREATE INDEX idx_responsibility_events_event_type ON public.responsibility_events(event_type);
CREATE INDEX idx_responsibility_events_created_at ON public.responsibility_events(created_at DESC);

-- RLS Policies
ALTER TABLE public.responsibility_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responsibility_kpis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responsibility_events ENABLE ROW LEVEL SECURITY;

-- Users can only see their own contracts
CREATE POLICY "Users can view own contracts" ON public.responsibility_contracts
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own contracts" ON public.responsibility_contracts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own contracts" ON public.responsibility_contracts
  FOR UPDATE USING (auth.uid() = user_id);

-- Users can only see their own KPIs
CREATE POLICY "Users can view own KPIs" ON public.responsibility_kpis
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own KPIs" ON public.responsibility_kpis
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own KPIs" ON public.responsibility_kpis
  FOR UPDATE USING (auth.uid() = user_id);

-- Users can only see their own events
CREATE POLICY "Users can view own events" ON public.responsibility_events
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own events" ON public.responsibility_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);
