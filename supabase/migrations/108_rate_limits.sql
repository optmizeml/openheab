-- Rate limits table for public-facing endpoints.
-- Keyed by (scope, ip_hash, user_id). Rolling window with TTL.

CREATE TABLE IF NOT EXISTS public.rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  user_id TEXT,
  count INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_scope_ip ON public.rate_limits(scope, ip_hash);
CREATE INDEX IF NOT EXISTS idx_rate_limits_scope_user ON public.rate_limits(scope, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON public.rate_limits(window_start);

-- RLS: No policies = deny anon. Service role (createServiceClient) bypasses RLS.
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
