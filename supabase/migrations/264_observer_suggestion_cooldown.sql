-- ExecutionOS V4 — One suggestion per surface per 24h.

ALTER TABLE operator_surface_observers ADD COLUMN IF NOT EXISTS last_suggestion_created_at TIMESTAMPTZ NULL;
COMMENT ON COLUMN operator_surface_observers.last_suggestion_created_at IS 'V4: When last suggest_goal approval was created for this observer. Cooldown 24h.';
