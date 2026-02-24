-- ExecutionOS v3.1 — Authority Layer. authority_granted gates autonomous operation.

ALTER TABLE intents
  ADD COLUMN IF NOT EXISTS authority_granted BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_intents_authority_active
  ON intents(organization_id, authority_granted, active)
  WHERE authority_granted = true AND active = true;

COMMENT ON COLUMN intents.authority_granted IS 'v3.1: true when user granted operator authority for this intent.';
