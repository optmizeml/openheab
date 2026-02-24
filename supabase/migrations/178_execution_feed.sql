-- Execution Feed — human-readable activity stream + undo window

CREATE TABLE IF NOT EXISTS execution_feed_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  source_type TEXT NOT NULL CHECK (source_type IN (
    'connector', 'sidecar', 'runtime', 'intent', 'settlement', 'autopilot'
  )),
  execution_event_id TEXT NULL,
  run_id TEXT NULL,
  intent_id UUID NULL,

  subject_type TEXT NULL,
  subject_fingerprint TEXT NULL,
  human_summary TEXT NULL CHECK (human_summary IS NULL OR char_length(human_summary) <= 280),
  machine_state JSONB NULL,

  undo_until TIMESTAMPTZ NULL,
  undo_token_hash TEXT NULL,
  status TEXT NOT NULL DEFAULT 'info' CHECK (status IN (
    'info', 'pending', 'executed', 'skipped', 'blocked', 'failed'
  )),

  reference_type TEXT NULL CHECK (reference_type IN ('connector_queue', 'sidecar_plan') OR reference_type IS NULL),
  reference_id TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_execution_feed_events_org_created
  ON execution_feed_events(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_run_id
  ON execution_feed_events(run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_intent_id
  ON execution_feed_events(intent_id) WHERE intent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_undo
  ON execution_feed_events(organization_id, status, undo_until)
  WHERE status = 'pending' AND undo_until IS NOT NULL;

ALTER TABLE execution_feed_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_feed_events" ON execution_feed_events;
CREATE POLICY "Service role execution_feed_events" ON execution_feed_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Allow org members to read their org's feed (for UI)
DROP POLICY IF EXISTS "Org members read execution_feed_events" ON execution_feed_events;
CREATE POLICY "Org members read execution_feed_events" ON execution_feed_events
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_members
      WHERE user_id = auth.uid()
    )
  );
