-- ICIN — Intent Reservations v2. Advisory only; no blocking.

ALTER TABLE intent_reservations
  ADD COLUMN IF NOT EXISTS subject_hash TEXT,
  ADD COLUMN IF NOT EXISTS canonical_intent_hash TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS org_id_hash TEXT;

-- Backfill expires_at from valid_until for existing rows
UPDATE intent_reservations SET expires_at = valid_until WHERE expires_at IS NULL AND valid_until IS NOT NULL;

-- Unique per subject per org (soft window)
CREATE UNIQUE INDEX IF NOT EXISTS idx_intent_reservations_subject_org
  ON intent_reservations(subject_hash, org_id_hash) WHERE subject_hash IS NOT NULL AND org_id_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_intent_reservations_v2_subject_expires
  ON intent_reservations(subject_hash, expires_at DESC) WHERE subject_hash IS NOT NULL;

COMMENT ON COLUMN intent_reservations.org_id_hash IS 'ICIN: sha256(organization_id). Never store actual org IDs.';

-- ICIN negotiation outcomes (for conflict probability tuning)
CREATE TABLE IF NOT EXISTS icin_negotiation_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_hash TEXT NOT NULL,
  canonical_intent_hash TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('proceeded', 'delayed', 'conflict_detected', 'confirmed')),
  observed_conflict BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_icin_negotiation_outcomes_subject ON icin_negotiation_outcomes(subject_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_icin_negotiation_outcomes_intent ON icin_negotiation_outcomes(canonical_intent_hash);

ALTER TABLE icin_negotiation_outcomes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_icin_negotiation_outcomes" ON icin_negotiation_outcomes FOR ALL TO service_role USING (true) WITH CHECK (true);
COMMENT ON TABLE icin_negotiation_outcomes IS 'ICIN: negotiation outcomes for conflict threshold learning. No PII.';
