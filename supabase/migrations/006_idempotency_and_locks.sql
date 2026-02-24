-- Idempotency and Concurrency Control
-- Priority 0: Prevent duplicate executions and concurrent runs

-- Add dedupe_key to agent_actions for deterministic idempotency
ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT;

-- Create unique index on (user_id, dedupe_key) to prevent duplicates at DB level
-- This ensures that even if two orchestrator runs happen simultaneously, only one action is created
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_actions_dedupe 
  ON public.agent_actions(user_id, dedupe_key) 
  WHERE dedupe_key IS NOT NULL;

-- Execution locks table to prevent concurrent orchestrator/sync runs
CREATE TABLE IF NOT EXISTS public.execution_locks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lock_type TEXT NOT NULL, -- 'orchestrator', 'gmail_sync', 'calendar_sync', 'slack_sync', 'command'
  lock_key TEXT NOT NULL, -- Specific identifier (e.g., user_id for orchestrator, user_id+integration for sync)
  acquired_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL, -- TTL for automatic expiration
  metadata JSONB, -- Store run_id, correlation_id, etc.
  UNIQUE(user_id, lock_type, lock_key)
);

-- Index for cleanup of expired locks
CREATE INDEX IF NOT EXISTS idx_execution_locks_expires 
  ON public.execution_locks(expires_at);

-- Function to clean up expired locks (run periodically via cron)
CREATE OR REPLACE FUNCTION cleanup_expired_locks()
RETURNS void AS $$
BEGIN
  DELETE FROM public.execution_locks WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Add risk_reason_code to agent_actions for deterministic risk classification
ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS risk_reason_code TEXT; -- 'FINANCIAL', 'LEGAL', 'HR', 'REPUTATION', 'MEDICAL', 'EXPLICIT', 'UNCLEAR_INTENT', 'OTHER', null for safe

-- Orchestrator run summaries table for observability
CREATE TABLE IF NOT EXISTS public.orchestrator_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  run_id TEXT NOT NULL UNIQUE, -- Correlation ID for this run
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  finished_at TIMESTAMP WITH TIME ZONE,
  status TEXT DEFAULT 'running', -- 'running', 'completed', 'failed', 'exceeded_budget'
  actions_created INTEGER DEFAULT 0,
  actions_executed INTEGER DEFAULT 0,
  actions_failed INTEGER DEFAULT 0,
  actions_needs_user INTEGER DEFAULT 0,
  actions_blocked INTEGER DEFAULT 0,
  max_actions_per_run INTEGER DEFAULT 25,
  max_sends_per_run INTEGER DEFAULT 10,
  provider_errors JSONB DEFAULT '[]'::jsonb, -- Array of error objects
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_orchestrator_runs_user_created 
  ON public.orchestrator_runs(user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_orchestrator_runs_run_id 
  ON public.orchestrator_runs(run_id);
