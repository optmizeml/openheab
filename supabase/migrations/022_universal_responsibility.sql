-- Universal Responsibility Replacement System
-- Core model for handling ANY responsibility across all domains

-- Responsibilities: Universal model for any responsibility
CREATE TABLE IF NOT EXISTS public.responsibilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.goals(id) ON DELETE CASCADE, -- Links to existing goal if migrated
  outcome TEXT NOT NULL, -- What should be achieved
  domain TEXT NOT NULL CHECK (domain IN ('business', 'work', 'school', 'home', 'life', 'admin')),
  archetype TEXT, -- e.g., 'service_business', 'student', 'employee', 'homeowner', 'freelancer'
  constraints_json JSONB DEFAULT '{}', -- budget, time, risk, platforms
  rules_json JSONB DEFAULT '{}', -- do, dont, requireApproval
  cadence TEXT NOT NULL DEFAULT 'once' CHECK (cadence IN ('once', 'daily', 'weekly', 'monthly', 'forever')),
  escalation_json JSONB DEFAULT '{}', -- triggers, actions
  memory_json JSONB DEFAULT '{}', -- whatWorked, whatFailed, preferences
  stop_conditions_json JSONB DEFAULT '{}', -- success, failure, harm
  state TEXT NOT NULL DEFAULT 'pre_validation' CHECK (state IN (
    'pre_validation', 'under_converting', 'overloaded', 'blocked', 'stable', 'scaling', 'complete'
  )),
  strategy_json JSONB DEFAULT '{}', -- Strategy object
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paused_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_responsibilities_user_id ON public.responsibilities(user_id);
CREATE INDEX idx_responsibilities_goal_id ON public.responsibilities(goal_id);
CREATE INDEX idx_responsibilities_domain ON public.responsibilities(domain);
CREATE INDEX idx_responsibilities_state ON public.responsibilities(state);
CREATE INDEX idx_responsibilities_cadence ON public.responsibilities(cadence) WHERE cadence != 'once';

-- Context Classifications: Domain and archetype detection
CREATE TABLE IF NOT EXISTS public.context_classifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  intent_text TEXT NOT NULL,
  detected_domain TEXT NOT NULL,
  detected_archetype TEXT,
  confidence DECIMAL(3, 2), -- 0.00 to 1.00
  reasoning TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_context_classifications_responsibility_id ON public.context_classifications(responsibility_id);

-- State Transitions: Track state changes
CREATE TABLE IF NOT EXISTS public.state_transitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  from_state TEXT,
  to_state TEXT NOT NULL,
  trigger_event TEXT, -- What caused the transition
  data_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_state_transitions_responsibility_id ON public.state_transitions(responsibility_id);
CREATE INDEX idx_state_transitions_created_at ON public.state_transitions(created_at);

-- Strategy Objects: Universal strategy model
CREATE TABLE IF NOT EXISTS public.strategy_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  approach TEXT NOT NULL, -- Chosen approach
  assumptions JSONB DEFAULT '{}', -- Explicit assumptions
  success_thresholds JSONB DEFAULT '{}', -- What defines success
  failure_thresholds JSONB DEFAULT '{}', -- What defines failure
  replacement_strategies JSONB DEFAULT '[]', -- Alternative approaches if this fails
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_strategy_objects_responsibility_id ON public.strategy_objects(responsibility_id);

-- Negative Intelligence: Forbidden actions and waste detection
CREATE TABLE IF NOT EXISTS public.negative_intelligence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL, -- 'forbidden', 'waste', 'harm'
  action_description TEXT NOT NULL,
  reason TEXT NOT NULL,
  prevented_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_negative_intelligence_responsibility_id ON public.negative_intelligence(responsibility_id);

-- Outcome Ownership: Verify outcomes and detect failures
CREATE TABLE IF NOT EXISTS public.outcome_ownership (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  expected_outcome TEXT NOT NULL,
  actual_outcome TEXT,
  achieved BOOLEAN DEFAULT FALSE,
  failure_reason TEXT,
  corrections_applied JSONB DEFAULT '[]',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_outcome_ownership_responsibility_id ON public.outcome_ownership(responsibility_id);
CREATE INDEX idx_outcome_ownership_achieved ON public.outcome_ownership(achieved);

-- Enable RLS
ALTER TABLE public.responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.context_classifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.state_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategy_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.negative_intelligence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outcome_ownership ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own responsibilities
CREATE POLICY "Users can view own responsibilities" ON public.responsibilities
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own responsibilities" ON public.responsibilities
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own context classifications" ON public.context_classifications
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own state transitions" ON public.state_transitions
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own strategy objects" ON public.strategy_objects
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own negative intelligence" ON public.negative_intelligence
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own outcome ownership" ON public.outcome_ownership
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));
