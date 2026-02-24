-- V5.1 — Store public execution_event_id (TEXT) for share loop. Was UUID.
ALTER TABLE command_requests
  ALTER COLUMN execution_event_id TYPE TEXT USING (execution_event_id::TEXT);
