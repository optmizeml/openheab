-- Circuit Breaker Escalation Policy
-- v1.10.1 Controlled Rollout Mode

-- Add locked_open state to circuit breakers
ALTER TABLE provider_circuit_breakers
  DROP CONSTRAINT IF EXISTS provider_circuit_breakers_state_check;

ALTER TABLE provider_circuit_breakers
  ADD CONSTRAINT provider_circuit_breakers_state_check
  CHECK (state IN ('closed', 'open', 'half_open', 'locked_open'));

-- Add escalation tracking
ALTER TABLE provider_circuit_breakers
  ADD COLUMN IF NOT EXISTS open_count_1h INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_open_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lock_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_circuit_breakers_locked ON provider_circuit_breakers(state, locked_at)
  WHERE state = 'locked_open';
