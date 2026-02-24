-- Ambient Attention Engine — weak signals stored for reasoning; no execution.

CREATE TABLE IF NOT EXISTS attention_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('connector', 'sidecar', 'runtime', 'temporal')),
  subject_type TEXT NULL,
  subject_fingerprint TEXT NULL,
  observation_type TEXT NOT NULL,
  observation_strength NUMERIC(5,4) NOT NULL CHECK (observation_strength >= 0 AND observation_strength <= 1),
  details JSONB NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_attention_observations_org_processed
  ON attention_observations(organization_id, processed_at NULLS FIRST, created_at DESC);

ALTER TABLE attention_observations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role attention_observations" ON attention_observations;
CREATE POLICY "Service role attention_observations" ON attention_observations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Allow operational_intents created by attention engine
ALTER TABLE operational_intents ADD COLUMN IF NOT EXISTS is_proactive BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN operational_intents.is_proactive IS 'Set when intent was created by Ambient Attention Engine; shown as proactive guarantee.';
