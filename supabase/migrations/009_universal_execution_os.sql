-- Universal Execution OS: Projects + Deliverables System
-- This enables zero-config execution without requiring integrations

-- Projects table: High-level goals users want executed
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal TEXT NOT NULL, -- Natural language goal: "Build me a SaaS", "Launch a landing page"
  success_definition TEXT, -- Optional explicit success criteria
  constraints JSONB DEFAULT '{}', -- {time, budget, risk, etc.}
  state TEXT NOT NULL DEFAULT 'running' CHECK (state IN ('running', 'blocked', 'completed', 'paused')),
  playbook_id TEXT, -- Which playbook is handling this (internal)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_projects_user_id ON public.projects(user_id);
CREATE INDEX idx_projects_state ON public.projects(state);

-- Deliverables table: Real outputs from projects
CREATE TABLE IF NOT EXISTS public.deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL, -- "Landing page copy", "App scaffold", "Pitch deck"
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('shipped', 'in_progress', 'needs_you')),
  artifact_type TEXT, -- 'code', 'document', 'message', 'design', 'other'
  artifact_path TEXT, -- Path to generated artifact (e.g., /generated/<project_id>/landing-page.html)
  artifact_url TEXT, -- Download URL
  explanation TEXT, -- "What I did" + "Why"
  metadata JSONB DEFAULT '{}', -- Additional context
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  shipped_at TIMESTAMPTZ
);

CREATE INDEX idx_deliverables_project_id ON public.deliverables(project_id);
CREATE INDEX idx_deliverables_status ON public.deliverables(status);

-- Playbooks table: Internal execution strategies (invisible to users)
CREATE TABLE IF NOT EXISTS public.playbooks (
  id TEXT PRIMARY KEY, -- 'build_saas', 'launch_landing_page', 'create_business'
  name TEXT NOT NULL,
  description TEXT,
  strategy JSONB NOT NULL, -- Execution strategy definition
  required_integrations TEXT[], -- Optional: which integrations enhance this playbook
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Human Delegation: Track contractor/outsourcing tasks
CREATE TABLE IF NOT EXISTS public.delegation_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  deliverable_id UUID REFERENCES public.deliverables(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  task_description TEXT NOT NULL, -- "Design a logo", "Build the backend"
  contractor_email TEXT, -- If known
  outreach_message TEXT, -- Generated message
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'responded', 'scheduled', 'in_progress', 'completed', 'declined')),
  response_data JSONB DEFAULT '{}', -- Contractor responses
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_delegation_tasks_user_id ON public.delegation_tasks(user_id);
CREATE INDEX idx_delegation_tasks_status ON public.delegation_tasks(status);

-- RLS Policies
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegation_tasks ENABLE ROW LEVEL SECURITY;

-- Projects: Users can only see their own
CREATE POLICY "Users can view own projects" ON public.projects
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own projects" ON public.projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects" ON public.projects
  FOR UPDATE USING (auth.uid() = user_id);

-- Deliverables: Users can only see their own (via project)
CREATE POLICY "Users can view own deliverables" ON public.deliverables
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = deliverables.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own deliverables" ON public.deliverables
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = deliverables.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own deliverables" ON public.deliverables
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = deliverables.project_id
      AND projects.user_id = auth.uid()
    )
  );

-- Playbooks: Read-only for all authenticated users (internal use)
CREATE POLICY "Authenticated users can view playbooks" ON public.playbooks
  FOR SELECT USING (auth.role() = 'authenticated');

-- Delegation tasks: Users can only see their own
CREATE POLICY "Users can view own delegation tasks" ON public.delegation_tasks
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own delegation tasks" ON public.delegation_tasks
  FOR ALL USING (auth.uid() = user_id);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_deliverables_updated_at BEFORE UPDATE ON public.deliverables
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_delegation_tasks_updated_at BEFORE UPDATE ON public.delegation_tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert default playbooks
INSERT INTO public.playbooks (id, name, description, strategy, required_integrations) VALUES
('build_saas', 'Build a SaaS', 'Complete SaaS creation playbook', '{"steps": ["market_research", "pricing_strategy", "landing_page", "mvp_spec", "code_scaffold"]}', ARRAY[]::TEXT[]),
('launch_landing_page', 'Launch Landing Page', 'Create and deploy a landing page', '{"steps": ["copy_generation", "design_spec", "html_generation", "deployment_guide"]}', ARRAY[]::TEXT[]),
('create_business', 'Create a Business', 'Full business creation from idea to launch', '{"steps": ["idea_validation", "business_plan", "legal_structure", "branding", "go_to_market"]}', ARRAY[]::TEXT[]),
('build_app', 'Build an App', 'Generate complete app scaffold', '{"steps": ["architecture", "code_scaffold", "readme", "deployment"]}', ARRAY[]::TEXT[]),
('get_clients', 'Get Clients', 'Outreach and client acquisition', '{"steps": ["target_research", "outreach_messages", "follow_up"]}', ARRAY[]::TEXT[])
ON CONFLICT (id) DO NOTHING;
