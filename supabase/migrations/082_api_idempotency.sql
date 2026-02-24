-- API Route Idempotency Support
-- PHASE 5: API Hardening - Idempotency on mutations

CREATE TABLE IF NOT EXISTS idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  operation TEXT NOT NULL, -- e.g., 'stop_goal', 'pause_goal', 'update_memory'
  result JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, idempotency_key, operation)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_user_key ON idempotency_keys(user_id, idempotency_key, operation);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at ON idempotency_keys(created_at);

-- RLS Policies
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own idempotency keys"
  ON idempotency_keys FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own idempotency keys"
  ON idempotency_keys FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Cleanup old entries (older than 24 hours)
CREATE OR REPLACE FUNCTION cleanup_old_idempotency_keys()
RETURNS void AS $$
BEGIN
  DELETE FROM idempotency_keys WHERE created_at < NOW() - INTERVAL '24 hours';
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE idempotency_keys IS 'Stores idempotency keys for API mutations to prevent duplicate operations';
COMMENT ON FUNCTION cleanup_old_idempotency_keys IS 'Cleans up idempotency keys older than 24 hours';
