-- COUNTERPARTY ENROLLMENT TRIGGER LAYER
-- Automatically prepares enrollment packages when external companies repeatedly encounter ExecutionOS proofs.

-- ========== SECTION 1: COUNTERPARTY ENCOUNTERS ==========
CREATE TABLE IF NOT EXISTS counterparty_encounters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_fingerprint TEXT NOT NULL, -- Domain-level fingerprint (no PII)
  execution_event_id TEXT NOT NULL REFERENCES execution_events(execution_event_id) ON DELETE CASCADE,
  encounter_type TEXT NOT NULL CHECK (encounter_type IN ('verification_page', 'receipt_verified', 'proof_propagated')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  encounter_count INTEGER NOT NULL DEFAULT 1,
  irreversible_count INTEGER NOT NULL DEFAULT 0,
  conflict_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, counterparty_fingerprint, execution_event_id, encounter_type)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_org ON counterparty_encounters(organization_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_fingerprint ON counterparty_encounters(counterparty_fingerprint);
CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_event ON counterparty_encounters(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_last_seen ON counterparty_encounters(last_seen_at DESC);

-- ========== SECTION 2: COUNTERPARTY READINESS ==========
CREATE TABLE IF NOT EXISTS counterparty_readiness (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_fingerprint TEXT NOT NULL,
  readiness_score INTEGER NOT NULL DEFAULT 0,
  readiness_threshold INTEGER NOT NULL DEFAULT 25,
  is_ready BOOLEAN NOT NULL DEFAULT false,
  last_computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_readiness_org ON counterparty_readiness(organization_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_readiness_ready ON counterparty_readiness(is_ready) WHERE is_ready = true;
CREATE INDEX IF NOT EXISTS idx_counterparty_readiness_fingerprint ON counterparty_readiness(counterparty_fingerprint);

-- ========== SECTION 3: ENROLLMENT PACKS ==========
CREATE TABLE IF NOT EXISTS enrollment_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_fingerprint TEXT NOT NULL,
  pack_content JSONB NOT NULL, -- Structured enrollment document
  pack_hash TEXT NOT NULL, -- SHA256 hash for idempotency
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  delivery_channel TEXT CHECK (delivery_channel IN ('adapter', 'verification_banner', 'compact_footer')),
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'delivered', 'failed')),
  last_delivery_attempt_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, counterparty_fingerprint, pack_hash)
);

CREATE INDEX IF NOT EXISTS idx_enrollment_packs_org ON enrollment_packs(organization_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_fingerprint ON enrollment_packs(counterparty_fingerprint);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_status ON enrollment_packs(delivery_status) WHERE delivery_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_delivered ON enrollment_packs(delivered_at) WHERE delivered_at IS NOT NULL;

-- RLS
ALTER TABLE counterparty_encounters ENABLE ROW LEVEL SECURITY;
ALTER TABLE counterparty_readiness ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollment_packs ENABLE ROW LEVEL SECURITY;

-- RLS Policies (organization-scoped)
CREATE POLICY counterparty_encounters_org ON counterparty_encounters
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY counterparty_readiness_org ON counterparty_readiness
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY enrollment_packs_org ON enrollment_packs
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));
