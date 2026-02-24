-- Delegation status machine: approved_at, declined_at, goal_id, run_id.
-- Status: pending | approved | declined (terminal).

ALTER TABLE public.delegation_intakes
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS declined_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS goal_id UUID,
  ADD COLUMN IF NOT EXISTS run_id UUID;

-- Rename 'accepted' -> 'approved' for clarity (if old data exists)
UPDATE public.delegation_intakes SET status = 'approved' WHERE status = 'accepted';

-- Enforce status check (pending | approved | declined)
ALTER TABLE public.delegation_intakes DROP CONSTRAINT IF EXISTS delegation_intakes_status_check;
ALTER TABLE public.delegation_intakes ADD CONSTRAINT delegation_intakes_status_check
  CHECK (status IN ('pending', 'approved', 'declined'));
