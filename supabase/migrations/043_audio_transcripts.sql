-- Audio Transcripts Tables
-- PHASE 16: Multimodal Pipeline (Audio)

-- Audio Transcripts
CREATE TABLE IF NOT EXISTS audio_transcripts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  audio_url TEXT NOT NULL,
  audio_hash TEXT NOT NULL,
  transcript TEXT NOT NULL,
  diarization JSONB,
  summary TEXT,
  action_items JSONB,
  duration NUMERIC(10, 2), -- seconds
  language TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audio Action Items
CREATE TABLE IF NOT EXISTS audio_action_items (
  id TEXT PRIMARY KEY,
  transcript_id TEXT NOT NULL REFERENCES audio_transcripts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  speaker TEXT,
  timestamp NUMERIC(10, 2), -- seconds
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
  assigned_to TEXT,
  due_date DATE,
  extracted_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_audio_transcripts_user_id ON audio_transcripts(user_id);
CREATE INDEX IF NOT EXISTS idx_audio_transcripts_created_at ON audio_transcripts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audio_transcripts_audio_hash ON audio_transcripts(audio_hash);
CREATE INDEX IF NOT EXISTS idx_audio_action_items_transcript_id ON audio_action_items(transcript_id);
CREATE INDEX IF NOT EXISTS idx_audio_action_items_user_id ON audio_action_items(user_id);
CREATE INDEX IF NOT EXISTS idx_audio_action_items_priority ON audio_action_items(priority);

-- RLS Policies
ALTER TABLE audio_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE audio_action_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own transcripts"
  ON audio_transcripts FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own transcripts"
  ON audio_transcripts FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own transcripts"
  ON audio_transcripts FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own action items"
  ON audio_action_items FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own action items"
  ON audio_action_items FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Storage bucket for audio uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('audio-uploads', 'audio-uploads', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Users can upload audio files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'audio-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can view their own audio files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'audio-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

COMMENT ON TABLE audio_transcripts IS 'Stores audio transcripts with diarization, summary, and action items';
COMMENT ON TABLE audio_action_items IS 'Extracted action items from audio transcripts';
