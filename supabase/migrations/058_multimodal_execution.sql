-- PHASE 3: Multimodal Execution Support
-- Tables for storing multimodal processing results and meeting packs

-- Meeting packs table
CREATE TABLE IF NOT EXISTS meeting_packs (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transcription TEXT NOT NULL,
  summary TEXT,
  tasks JSONB NOT NULL DEFAULT '[]',
  follow_ups JSONB NOT NULL DEFAULT '[]',
  calendar_events JSONB NOT NULL DEFAULT '[]',
  meeting_notes TEXT,
  notes_format TEXT DEFAULT 'markdown',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meeting_packs_user ON meeting_packs(user_id);
CREATE INDEX IF NOT EXISTS idx_meeting_packs_created ON meeting_packs(created_at);

-- Multimodal processing results
CREATE TABLE IF NOT EXISTS multimodal_processing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  processing_type TEXT NOT NULL, -- 'screenshot', 'pdf', 'doc', 'video', 'audio'
  source_url TEXT,
  source_hash TEXT, -- Hash of source content for deduplication
  analysis_result JSONB NOT NULL,
  extracted_tasks JSONB NOT NULL DEFAULT '[]',
  outcome_contract JSONB,
  execution_plan JSONB,
  proof_bundle JSONB,
  status TEXT NOT NULL DEFAULT 'completed', -- 'processing', 'completed', 'failed'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_multimodal_user ON multimodal_processing(user_id);
CREATE INDEX IF NOT EXISTS idx_multimodal_type ON multimodal_processing(processing_type);
CREATE INDEX IF NOT EXISTS idx_multimodal_hash ON multimodal_processing(source_hash);

-- RLS policies
ALTER TABLE meeting_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE multimodal_processing ENABLE ROW LEVEL SECURITY;

-- Users can only see their own meeting packs
CREATE POLICY "Users can view their own meeting packs"
  ON meeting_packs
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can only see their own multimodal processing
CREATE POLICY "Users can view their own multimodal processing"
  ON multimodal_processing
  FOR SELECT
  USING (auth.uid() = user_id);

-- Service role can manage all records
CREATE POLICY "Service role can manage meeting packs"
  ON meeting_packs
  FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role can manage multimodal processing"
  ON multimodal_processing
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- Comments
COMMENT ON TABLE meeting_packs IS 'Meeting recording packs with tasks, follow-ups, calendar events, and notes';
COMMENT ON TABLE multimodal_processing IS 'Multimodal document processing results (screenshots, PDFs, videos, audio)';
COMMENT ON COLUMN meeting_packs.tasks IS 'Array of extracted action tasks';
COMMENT ON COLUMN meeting_packs.follow_ups IS 'Array of extracted follow-up tasks';
COMMENT ON COLUMN meeting_packs.calendar_events IS 'Array of extracted calendar events';
COMMENT ON COLUMN multimodal_processing.source_hash IS 'Hash of source content for deduplication';
