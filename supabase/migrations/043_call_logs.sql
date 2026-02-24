-- Call Logs Table
-- PHASE 1A: Phone calling with Twilio Voice API

CREATE TABLE IF NOT EXISTS call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  run_id UUID REFERENCES execution_runs(id) ON DELETE SET NULL,
  step_id TEXT,
  
  -- Call details
  phone_number TEXT NOT NULL, -- E.164 format
  call_sid TEXT NOT NULL UNIQUE, -- Twilio Call SID
  status TEXT NOT NULL DEFAULT 'initiated', -- initiated, ringing, in-progress, completed, failed, busy, no-answer, canceled
  direction TEXT NOT NULL DEFAULT 'outbound', -- outbound, inbound
  
  -- Timing
  started_at TIMESTAMPTZ,
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration INTEGER, -- seconds
  
  -- Twilio data
  from_number TEXT, -- Twilio phone number used
  recording_url TEXT,
  recording_sid TEXT,
  twiml_url TEXT,
  
  -- Call content
  tts_script TEXT, -- Text-to-speech script used
  dtmf_input TEXT, -- DTMF digits collected
  voicemail_detected BOOLEAN DEFAULT FALSE,
  
  -- Outcome
  disposition TEXT, -- answered, voicemail, busy, no-answer, failed, canceled
  summary TEXT, -- AI-generated call summary
  notes TEXT, -- Manual notes
  
  -- Proof
  proof_bundle JSONB, -- { callSid, recordingUrl, timestamps, screenshots }
  
  -- Metadata
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_logs_user_id ON call_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_goal_id ON call_logs(goal_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_run_id ON call_logs(run_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_call_sid ON call_logs(call_sid);
CREATE INDEX IF NOT EXISTS idx_call_logs_status ON call_logs(status);
CREATE INDEX IF NOT EXISTS idx_call_logs_created_at ON call_logs(created_at DESC);

-- RLS Policies
ALTER TABLE call_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own call logs"
  ON call_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own call logs"
  ON call_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own call logs"
  ON call_logs FOR UPDATE
  USING (auth.uid() = user_id);

COMMENT ON TABLE call_logs IS 'Call logs for Twilio Voice API calls with proof bundles';
