-- Provider Circuit Breakers — Per-provider failure protection
-- Execution Reliability Contract (ERC): Prevents cascading vendor failures

CREATE TABLE IF NOT EXISTS provider_circuit_breakers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  provider TEXT NOT NULL, -- e.g., 'slack', 'jira', 'zendesk', 'google'
  state TEXT NOT NULL DEFAULT 'closed' CHECK (state IN ('closed', 'open', 'half_open')),
  opened_at TIMESTAMPTZ NULL,
  last_error_code TEXT NULL,
  failure_count_5m INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_provider_circuit_breakers_org_provider
  ON provider_circuit_breakers(organization_id, provider);

CREATE INDEX IF NOT EXISTS idx_provider_circuit_breakers_state
  ON provider_circuit_breakers(state) WHERE state IN ('open', 'half_open');

CREATE INDEX IF NOT EXISTS idx_provider_circuit_breakers_next_retry
  ON provider_circuit_breakers(next_retry_at) WHERE next_retry_at IS NOT NULL;

COMMENT ON TABLE provider_circuit_breakers IS 'Per-provider circuit breakers for Execution Reliability Contract (ERC). Prevents cascading vendor failures.';
COMMENT ON COLUMN provider_circuit_breakers.state IS 'closed: normal operation, open: blocked after failures, half_open: testing recovery';
COMMENT ON COLUMN provider_circuit_breakers.failure_count_5m IS 'Failure count in last 5 minutes (resets when circuit closes)';
COMMENT ON COLUMN provider_circuit_breakers.next_retry_at IS 'When to retry (cooldown for open, window end for half_open)';

ALTER TABLE provider_circuit_breakers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role provider_circuit_breakers" ON provider_circuit_breakers;
CREATE POLICY "Service role provider_circuit_breakers"
  ON provider_circuit_breakers FOR ALL TO service_role USING (true) WITH CHECK (true);
