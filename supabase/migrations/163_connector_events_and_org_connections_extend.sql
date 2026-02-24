-- ZERO-TOUCH CONNECTORS — Extend events and org_connections (re-runnable)
-- Adds event types for OAuth/test/execute/revoke and last_test_at/last_error_code.

-- ========== org_connections: last_test_at, last_error_code ==========
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'org_connections' AND column_name = 'last_test_at'
  ) THEN
    ALTER TABLE org_connections ADD COLUMN last_test_at TIMESTAMPTZ NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'org_connections' AND column_name = 'last_error_code'
  ) THEN
    ALTER TABLE org_connections ADD COLUMN last_error_code TEXT NULL;
  END IF;
END $$;

-- ========== connector_events: extend event_type, optional connection_id for oauth_start ==========
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.connector_events'::regclass AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%event_type%'
  LOOP
    EXECUTE format('ALTER TABLE connector_events DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE connector_events
  ADD CONSTRAINT connector_events_event_type_check
  CHECK (event_type IN (
    'connected', 'disconnected', 'reauth_required', 'action_executed', 'action_failed',
    'token_refreshed', 'error',
    'oauth_start', 'oauth_callback', 'token_refresh', 'test_ok', 'test_fail',
    'execute_ok', 'execute_fail', 'revoke'
  ));

ALTER TABLE connector_events ALTER COLUMN connection_id DROP NOT NULL;

ALTER TABLE connector_events DROP CONSTRAINT IF EXISTS connector_events_connection_id_oauth_start;
ALTER TABLE connector_events
  ADD CONSTRAINT connector_events_connection_id_oauth_start
  CHECK (connection_id IS NOT NULL OR event_type = 'oauth_start');

CREATE INDEX IF NOT EXISTS idx_connector_events_created_desc ON connector_events(created_at DESC);
