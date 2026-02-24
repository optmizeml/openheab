-- Query optimization indexes (performance hardening)

-- execution_feed_events: org_id + status + created_at (common query pattern)
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_org_status_created
ON execution_feed_events(organization_id, status, created_at DESC);

-- execution_runs: org_id + created_at (recent runs)
CREATE INDEX IF NOT EXISTS idx_execution_runs_org_created
ON execution_runs(organization_id, created_at DESC);

-- operational_intents: org_id + status + expires_at (pending intents)
CREATE INDEX IF NOT EXISTS idx_operational_intents_org_status_expires
ON operational_intents(organization_id, status, expires_at DESC NULLS LAST);

-- connector_execution_queue: org_id + status + created_at (pending queue)
CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_org_status_created
ON connector_execution_queue(organization_id, status, created_at DESC);

-- execution_feed_events: execution_event_id lookup (for reference endpoint)
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_execution_event_id
ON execution_feed_events(execution_event_id) WHERE execution_event_id IS NOT NULL;

COMMENT ON INDEX idx_execution_feed_events_org_status_created IS 'Optimizes org feed queries by status and recency';
COMMENT ON INDEX idx_execution_runs_org_created IS 'Optimizes recent runs queries per org';
COMMENT ON INDEX idx_operational_intents_org_status_expires IS 'Optimizes pending intent queries with expiration';
