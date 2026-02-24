-- ExecutionOS V4 — Link goals to responsibility contracts (derived goals).

ALTER TABLE operator_goals ADD COLUMN IF NOT EXISTS responsibility_contract_id UUID NULL REFERENCES responsibility_contracts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_operator_goals_contract ON operator_goals(responsibility_contract_id) WHERE responsibility_contract_id IS NOT NULL;
COMMENT ON COLUMN operator_goals.responsibility_contract_id IS 'V4: When set, goal was derived from this responsibility contract.';
