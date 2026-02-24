-- ICIN — Public Intent v2 (Non-PII). Extend public_intents for canonical intent hashes.

-- Add columns (nullable for existing rows)
ALTER TABLE public_intents
  ADD COLUMN IF NOT EXISTS subject_hash TEXT,
  ADD COLUMN IF NOT EXISTS canonical_intent_hash TEXT,
  ADD COLUMN IF NOT EXISTS intent_type TEXT,
  ADD COLUMN IF NOT EXISTS action_key TEXT,
  ADD COLUMN IF NOT EXISTS desired_state_hash TEXT,
  ADD COLUMN IF NOT EXISTS plane_hint TEXT,
  ADD COLUMN IF NOT EXISTS ttl_seconds INT NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS org_id_hash TEXT,
  ADD COLUMN IF NOT EXISTS confidence REAL NOT NULL DEFAULT 0.5,
  ADD COLUMN IF NOT EXISTS coordination_level_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS mode_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS refusal_code TEXT;

-- Constraint: intent_type allowlist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_intent_type_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_intent_type_allowlist
      CHECK (intent_type IS NULL OR intent_type IN (
        'update_state', 'repair_drift', 'publish_proof', 'close_ticket',
        'comment', 'note', 'message', 'attach_reference'
      ));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_plane_hint_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_plane_hint_allowlist
      CHECK (plane_hint IS NULL OR plane_hint IN ('connectors', 'sidecar', 'runtime_node'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_coordination_snapshot_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_coordination_snapshot_allowlist
      CHECK (coordination_level_snapshot IS NULL OR coordination_level_snapshot IN ('isolated', 'observed', 'aligned', 'synchronized'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_mode_snapshot_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_mode_snapshot_allowlist
      CHECK (mode_snapshot IS NULL OR mode_snapshot IN ('observe', 'assist', 'rely', 'delegate'));
  END IF;
END $$;

-- Unique on canonical_intent_hash for new rows (nullable so existing rows valid)
CREATE UNIQUE INDEX IF NOT EXISTS idx_public_intents_canonical_intent_hash
  ON public_intents(canonical_intent_hash) WHERE canonical_intent_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_public_intents_v2_subject_expires
  ON public_intents(subject_hash, expires_at DESC) WHERE subject_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_public_intents_v2_subject_created
  ON public_intents(subject_hash, created_at DESC) WHERE subject_hash IS NOT NULL;

COMMENT ON COLUMN public_intents.subject_hash IS 'ICIN: sha256(subject_type|subject_fingerprint). No PII.';
COMMENT ON COLUMN public_intents.canonical_intent_hash IS 'ICIN: sha256(subjectHash|intentType|actionKey|desiredStateHash|windowStartMinute).';
COMMENT ON COLUMN public_intents.org_id_hash IS 'ICIN: sha256(org_id). Never store actual org IDs.';
