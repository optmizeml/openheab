-- PROOF PUBLICATIONS STATUS MACHINE — Hardening for mass launch (re-runnable)

-- Add status machine columns to proof_publications
ALTER TABLE proof_publications
  ADD COLUMN IF NOT EXISTS delivery_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ NULL;

-- Update status enum to include: planned, queued, sent, failed, skipped
-- Note: Existing status values may be 'queued' or 'sent', so we preserve those
-- Migration handles both old and new status values gracefully

-- Add index for status machine queries (planned/queued/failed with next_retry_at)
CREATE INDEX IF NOT EXISTS idx_proof_publications_status_retry
  ON proof_publications(status, next_retry_at)
  WHERE status IN ('planned', 'queued', 'failed') AND next_retry_at IS NOT NULL;

-- Add index for delivery_id lookups
CREATE INDEX IF NOT EXISTS idx_proof_publications_delivery_id
  ON proof_publications(delivery_id)
  WHERE delivery_id IS NOT NULL;

-- Add index for skipped publications (for observability)
CREATE INDEX IF NOT EXISTS idx_proof_publications_skipped
  ON proof_publications(status, created_at DESC)
  WHERE status = 'skipped';

-- Ensure detail_json can store skip_reason and other metadata
-- (detail_json already exists as JSONB, no change needed)

-- Note: Status transitions:
-- planned -> queued (when delivery enqueued)
-- queued -> sent (on adapter success)
-- queued -> failed (on permanent failure, with backoff)
-- planned -> skipped (when destination resolution fails)
