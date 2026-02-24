-- ExecutionOS v3 — Intent Registry. Persistent intents. No PII. subject_hash deterministic.

CREATE TABLE IF NOT EXISTS intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  intent_type TEXT NOT NULL
    CHECK (intent_type IN ('maintain', 'complete', 'monitor', 'guard', 'optimize')),
  desired_state_json JSONB NOT NULL DEFAULT '{}',
  allowed_planes TEXT[] NOT NULL DEFAULT '{}',
  risk_threshold NUMERIC(5,4) NOT NULL DEFAULT 0.5 CHECK (risk_threshold >= 0 AND risk_threshold <= 1),
  approval_mode TEXT NOT NULL DEFAULT 'auto'
    CHECK (approval_mode IN ('auto', 'confirm_once', 'always_confirm')),
  escalation_mode TEXT NOT NULL DEFAULT 'notify'
    CHECK (escalation_mode IN ('none', 'notify', 'block')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intents_org_subject ON intents(organization_id, subject_hash);
CREATE INDEX IF NOT EXISTS idx_intents_active ON intents(active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_intents_org_active ON intents(organization_id, active) WHERE active = true;

COMMENT ON TABLE intents IS 'v3: Persistent intent registry. Feeds MDCE and operator loop. No PII.';
COMMENT ON COLUMN intents.subject_hash IS 'Deterministic: sha256(subject_type|subject_fingerprint).';
COMMENT ON COLUMN intents.desired_state_json IS 'Deterministic target state for evaluation.';

ALTER TABLE intents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_intents" ON intents FOR ALL TO service_role USING (true) WITH CHECK (true);
