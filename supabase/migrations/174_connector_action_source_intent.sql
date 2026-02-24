-- Phase 38: Connector action source (user-triggered vs intent_resolution)

ALTER TABLE connector_action_records
  ADD COLUMN IF NOT EXISTS source TEXT NULL
  CHECK (source IS NULL OR source IN ('user_triggered', 'intent_resolution'));

CREATE INDEX IF NOT EXISTS idx_connector_action_records_source
  ON connector_action_records(source) WHERE source = 'intent_resolution';
