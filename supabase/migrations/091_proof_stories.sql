-- PHASE 1: Proof Stories Table
-- Stores shareable proof artifacts from completed executions

CREATE TABLE IF NOT EXISTS proof_stories (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  task_id TEXT, -- Optional: links to task/goal if available
  run_id TEXT, -- Optional: links to execution run
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL, -- 'subscription_cancelled', 'email_sent', 'job_applied', etc.
  headline TEXT NOT NULL,
  summary TEXT NOT NULL,
  impact_value TEXT, -- Human-readable impact (e.g., "$144/year saved")
  visibility TEXT NOT NULL DEFAULT 'private', -- 'private' | 'link'
  proof_data JSONB, -- Redacted proof anchors and verification data
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- For monitor-triggered batching
  monitor_triggered BOOLEAN NOT NULL DEFAULT false,
  batch_date DATE -- For grouping daily monitor wins
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_proof_stories_user ON proof_stories(user_id);
CREATE INDEX IF NOT EXISTS idx_proof_stories_task ON proof_stories(task_id) WHERE task_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_proof_stories_run ON proof_stories(run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_proof_stories_created ON proof_stories(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proof_stories_visibility ON proof_stories(visibility);
CREATE INDEX IF NOT EXISTS idx_proof_stories_batch ON proof_stories(batch_date, monitor_triggered) WHERE monitor_triggered = true;

-- RLS policies
ALTER TABLE proof_stories ENABLE ROW LEVEL SECURITY;

-- Users can view their own proof stories
CREATE POLICY "Users can view their own proof stories"
  ON proof_stories FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own proof stories
CREATE POLICY "Users can insert their own proof stories"
  ON proof_stories FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own proof stories (for visibility changes)
CREATE POLICY "Users can update their own proof stories"
  ON proof_stories FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Public can view link-visible stories (no auth required)
CREATE POLICY "Public can view link-visible proof stories"
  ON proof_stories FOR SELECT
  USING (visibility = 'link');
