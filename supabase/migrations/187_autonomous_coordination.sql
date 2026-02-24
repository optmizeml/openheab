-- Autonomous Coordination Layer — Pre-execution intent broadcast and coordination

-- Public intent broadcast (no PII, hash-only)
CREATE TABLE IF NOT EXISTS public_intents (
  intent_hash TEXT PRIMARY KEY,
  organization_fingerprint TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  desired_state TEXT NOT NULL,
  initiating_behavior_mode TEXT NOT NULL CHECK (initiating_behavior_mode IN ('verify', 'assisted', 'passive', 'delegated')),
  expires_at TIMESTAMPTZ NOT NULL,
  confidence_level NUMERIC(5,4) NOT NULL CHECK (confidence_level >= 0 AND confidence_level <= 1),
  coordination_preference TEXT NOT NULL CHECK (coordination_preference IN ('observe', 'align', 'reserve')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  superseded_by TEXT NULL REFERENCES public_intents(intent_hash)
);

CREATE INDEX IF NOT EXISTS idx_public_intents_subject
  ON public_intents(subject_type, subject_fingerprint, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_intents_expires
  ON public_intents(expires_at) WHERE expires_at > NOW();

CREATE INDEX IF NOT EXISTS idx_public_intents_org
  ON public_intents(organization_fingerprint, created_at DESC);

ALTER TABLE public_intents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read public_intents" ON public_intents;
CREATE POLICY "Public read public_intents" ON public_intents
  FOR SELECT TO anon, authenticated
  USING (expires_at > NOW());
DROP POLICY IF EXISTS "Service role public_intents" ON public_intents;
CREATE POLICY "Service role public_intents" ON public_intents
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE public_intents IS 'Public pre-execution intent broadcast. No PII, hash-only. Expires automatically.';

-- Reservation windows (soft lock without locking)
CREATE TABLE IF NOT EXISTS intent_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intent_hash TEXT NOT NULL REFERENCES public_intents(intent_hash) ON DELETE CASCADE,
  organization_fingerprint TEXT NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  confidence NUMERIC(5,4) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  superseded_by TEXT NULL REFERENCES public_intents(intent_hash),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intent_reservations_subject
  ON intent_reservations(intent_hash, valid_until DESC);

CREATE INDEX IF NOT EXISTS idx_intent_reservations_expires
  ON intent_reservations(valid_until) WHERE valid_until > NOW();

ALTER TABLE intent_reservations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read intent_reservations" ON intent_reservations;
CREATE POLICY "Public read intent_reservations" ON intent_reservations
  FOR SELECT TO anon, authenticated
  USING (valid_until > NOW());
DROP POLICY IF EXISTS "Service role intent_reservations" ON intent_reservations;
CREATE POLICY "Service role intent_reservations" ON intent_reservations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE intent_reservations IS 'Reservation windows for coordination. No blocking, advisory only.';

-- Coordination outcomes (network learning)
CREATE TABLE IF NOT EXISTS coordination_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intent_hash_a TEXT NOT NULL,
  intent_hash_b TEXT NOT NULL,
  organization_fingerprint_a TEXT NOT NULL,
  organization_fingerprint_b TEXT NOT NULL,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('both_proceeded', 'one_waited', 'conflict_occurred', 'synchronized')),
  conflict_detected BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coordination_outcomes_intents
  ON coordination_outcomes(intent_hash_a, intent_hash_b);

CREATE INDEX IF NOT EXISTS idx_coordination_outcomes_orgs
  ON coordination_outcomes(organization_fingerprint_a, organization_fingerprint_b, created_at DESC);

ALTER TABLE coordination_outcomes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role coordination_outcomes" ON coordination_outcomes;
CREATE POLICY "Service role coordination_outcomes" ON coordination_outcomes
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE coordination_outcomes IS 'Network learning: coordination outcomes for conflict prediction improvement.';
