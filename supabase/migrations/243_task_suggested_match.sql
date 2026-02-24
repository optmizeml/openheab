-- ExecutionOS v2.7 — Task suggested_match. Deterministic hash match (same org, last 30d). No raw text.

ALTER TABLE task_requests
  ADD COLUMN IF NOT EXISTS suggested_match BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN task_requests.suggested_match IS 'v2.7: true when input matches a previous task (hash) in same org within 30d. UI shows "Similar to previous process."';
