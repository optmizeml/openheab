-- Proof Enforcement Tables

-- Verification Requests
CREATE TABLE IF NOT EXISTS verification_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed')),
  verified_at TIMESTAMPTZ,
  user_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add incomplete status to execution_steps
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS incomplete BOOLEAN DEFAULT false;
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS verification_required BOOLEAN DEFAULT false;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_verification_requests_user ON verification_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_action ON verification_requests(action_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests(status);

-- RLS Policies
ALTER TABLE verification_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own verification requests"
  ON verification_requests FOR ALL
  USING (auth.uid()::text = user_id);
