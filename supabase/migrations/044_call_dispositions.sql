-- Call Dispositions Table
-- PHASE 1A: Manual call outcome capture

CREATE TABLE IF NOT EXISTS call_dispositions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_log_id UUID NOT NULL REFERENCES call_logs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Disposition details
  disposition TEXT NOT NULL CHECK (disposition IN (
    'answered', 'voicemail', 'busy', 'no-answer', 'failed', 'canceled',
    'interested', 'not-interested', 'callback-requested', 'wrong-number', 'do-not-call'
  )),
  notes TEXT,
  
  -- Capture method
  captured_by TEXT NOT NULL DEFAULT 'user' CHECK (captured_by IN ('user', 'system', 'ai')),
  captured_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Follow-up
  follow_up_required BOOLEAN DEFAULT FALSE,
  follow_up_date TIMESTAMPTZ,
  follow_up_notes TEXT,
  
  -- Metadata
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_dispositions_call_log_id ON call_dispositions(call_log_id);
CREATE INDEX IF NOT EXISTS idx_call_dispositions_user_id ON call_dispositions(user_id);
CREATE INDEX IF NOT EXISTS idx_call_dispositions_disposition ON call_dispositions(disposition);
CREATE INDEX IF NOT EXISTS idx_call_dispositions_captured_at ON call_dispositions(captured_at DESC);

-- RLS Policies
ALTER TABLE call_dispositions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own call dispositions"
  ON call_dispositions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own call dispositions"
  ON call_dispositions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own call dispositions"
  ON call_dispositions FOR UPDATE
  USING (auth.uid() = user_id);

COMMENT ON TABLE call_dispositions IS 'Call outcome dispositions captured manually or automatically';
