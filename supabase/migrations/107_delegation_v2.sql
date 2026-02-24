-- Delegation Link v2
-- Extend delegation_intakes with requester fields. Add enabled to delegation_links.
-- delegated_requests flow: submit -> pending -> owner approves -> run executes.

ALTER TABLE public.delegation_links
  ADD COLUMN IF NOT EXISTS enabled BOOLEAN DEFAULT true;

ALTER TABLE public.delegation_intakes
  ADD COLUMN IF NOT EXISTS requester_name TEXT,
  ADD COLUMN IF NOT EXISTS requester_email TEXT,
  ADD COLUMN IF NOT EXISTS context TEXT;
