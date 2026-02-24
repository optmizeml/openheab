-- Durable browser introspection requests (survives restarts).
-- Used when paired but introspection missing: create request, poll until fulfilled or expired.

CREATE TABLE IF NOT EXISTS public.browser_introspection_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  url TEXT,
  run_id UUID,
  task_id UUID,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fulfilled', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes'),
  fulfilled_at TIMESTAMPTZ
);

CREATE INDEX idx_browser_introspection_requests_user_status_created
  ON public.browser_introspection_requests(user_id, status, created_at DESC);

ALTER TABLE public.browser_introspection_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own introspection requests" ON public.browser_introspection_requests
  FOR ALL USING (auth.uid() = user_id);
