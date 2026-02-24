-- CPG — Causal Proof Graph. Append-only; deterministic cause inference from finalized state.

CREATE TABLE IF NOT EXISTS causal_events (
  execution_event_id TEXT PRIMARY KEY,
  subject_hash TEXT NOT NULL,
  org_id_hash TEXT NULL,
  event_type TEXT NOT NULL,
  finalized_at TIMESTAMPTZ NOT NULL,
  canonical BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE causal_events IS 'CPG: canonical finalized events; append-only.';
COMMENT ON COLUMN causal_events.org_id_hash IS 'Hashed org for same-org confidence; no org identity.';

CREATE INDEX IF NOT EXISTS idx_causal_events_subject_hash ON causal_events(subject_hash);
CREATE INDEX IF NOT EXISTS idx_causal_events_finalized_at ON causal_events(finalized_at DESC);

CREATE TABLE IF NOT EXISTS causal_links (
  id BIGSERIAL PRIMARY KEY,
  cause_event_id TEXT NOT NULL,
  effect_event_id TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  relation_type TEXT NOT NULL,
  confidence REAL NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_causal_links_cause_effect ON causal_links(cause_event_id, effect_event_id);
CREATE INDEX IF NOT EXISTS idx_causal_links_cause ON causal_links(cause_event_id);
CREATE INDEX IF NOT EXISTS idx_causal_links_effect ON causal_links(effect_event_id);
CREATE INDEX IF NOT EXISTS idx_causal_links_subject ON causal_links(subject_hash);

COMMENT ON TABLE causal_links IS 'CPG: causal links between events; append-only.';

-- When conflict detected we mark link as invalid (confidence treated as 0); never delete.
CREATE TABLE IF NOT EXISTS causal_link_invalidations (
  id BIGSERIAL PRIMARY KEY,
  link_id BIGINT NOT NULL REFERENCES causal_links(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_causal_link_invalidations_link ON causal_link_invalidations(link_id);

ALTER TABLE causal_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_causal_events" ON causal_events FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE causal_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_causal_links" ON causal_links FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE causal_link_invalidations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_causal_link_invalidations" ON causal_link_invalidations FOR ALL TO service_role USING (true) WITH CHECK (true);
