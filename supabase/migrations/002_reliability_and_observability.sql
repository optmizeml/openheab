-- Sync Locks (prevent concurrent syncs)
CREATE TABLE IF NOT EXISTS public.sync_locks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lock_key TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  integration TEXT NOT NULL, -- 'gmail', 'slack', 'calendar'
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_locks_user_integration ON public.sync_locks(user_id, integration);
CREATE INDEX IF NOT EXISTS idx_sync_locks_expires ON public.sync_locks(expires_at);

-- Metrics tracking
CREATE TABLE IF NOT EXISTS public.metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_type TEXT NOT NULL, -- 'sync_run', 'action_created', 'token_refresh', etc.
  integration TEXT, -- 'gmail', 'slack', 'calendar', null for system-wide
  status TEXT NOT NULL, -- 'success', 'failure', 'error'
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_metrics_type_status ON public.metrics(metric_type, status);
CREATE INDEX IF NOT EXISTS idx_metrics_integration ON public.metrics(integration);
CREATE INDEX IF NOT EXISTS idx_metrics_created ON public.metrics(created_at DESC);

-- Structured Logs
CREATE TABLE IF NOT EXISTS public.logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  correlation_id TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info', -- 'debug', 'info', 'warn', 'error'
  message TEXT NOT NULL,
  context JSONB DEFAULT '{}'::jsonb,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  integration TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logs_correlation ON public.logs(correlation_id);
CREATE INDEX IF NOT EXISTS idx_logs_level_created ON public.logs(level, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_user_created ON public.logs(user_id, created_at DESC);

-- RLS for new tables
ALTER TABLE public.sync_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own sync locks" ON public.sync_locks
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can view own metrics" ON public.metrics
  FOR SELECT USING (auth.uid() = user_id OR auth.uid() IS NULL);

CREATE POLICY "Users can view own logs" ON public.logs
  FOR SELECT USING (auth.uid() = user_id OR auth.uid() IS NULL);

-- Update permissions table to include DRAFT_ONLY tier
-- ALTER TABLE public.permissions ALTER COLUMN permission_level TYPE TEXT;
-- No migration needed, but note: permission_level now supports 'draft_only', 'approval', 'auto', 'forbidden'

-- Update agent_actions to track overrides
ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS correlation_id TEXT,
  ADD COLUMN IF NOT EXISTS overridden BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS override_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_agent_actions_correlation ON public.agent_actions(correlation_id);
CREATE INDEX IF NOT EXISTS idx_agent_actions_overridden ON public.agent_actions(overridden);
