-- Mirror worker distributed locks (cluster safety)

CREATE TABLE IF NOT EXISTS mirror_worker_locks (
  lock_id TEXT PRIMARY KEY,
  ref_hash TEXT NOT NULL,
  worker_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mirror_worker_locks_ref_hash
ON mirror_worker_locks(ref_hash, expires_at);

CREATE INDEX IF NOT EXISTS idx_mirror_worker_locks_expires
ON mirror_worker_locks(expires_at);

COMMENT ON TABLE mirror_worker_locks IS 'Distributed locks for mirror-worker cluster idempotency';
COMMENT ON COLUMN mirror_worker_locks.lock_id IS 'Unique lock identifier (hash of ref_hash + worker_id)';
COMMENT ON COLUMN mirror_worker_locks.ref_hash IS 'Reference hash being locked';
COMMENT ON COLUMN mirror_worker_locks.worker_id IS 'Worker instance identifier';

ALTER TABLE mirror_worker_locks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role mirror_worker_locks" ON mirror_worker_locks;
CREATE POLICY "Service role mirror_worker_locks" ON mirror_worker_locks
  FOR ALL TO service_role USING (true) WITH CHECK (true);
