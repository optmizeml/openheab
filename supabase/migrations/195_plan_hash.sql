-- Add plan_hash column to execution_runs for reproducibility

ALTER TABLE execution_runs
ADD COLUMN IF NOT EXISTS plan_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_execution_runs_plan_hash
ON execution_runs(plan_hash) WHERE plan_hash IS NOT NULL;

COMMENT ON COLUMN execution_runs.plan_hash IS 'Deterministic hash of plan inputs (subject, scopes, guardian mode) for reproducibility';
