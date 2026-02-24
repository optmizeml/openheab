-- Video Processings Tables
-- PHASE 17: Multimodal Pipeline (Video)

-- Video Processings
CREATE TABLE IF NOT EXISTS video_processings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  video_url TEXT NOT NULL,
  video_hash TEXT NOT NULL,
  duration NUMERIC(10, 2), -- seconds
  resolution JSONB, -- {width, height}
  format TEXT,
  keyframes JSONB,
  scenes JSONB,
  timeline JSONB,
  sop JSONB,
  risks JSONB,
  summary TEXT,
  keyframes_extracted_at TIMESTAMPTZ,
  sop_extracted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Video Keyframes
CREATE TABLE IF NOT EXISTS video_keyframes (
  id TEXT PRIMARY KEY,
  processing_id TEXT NOT NULL REFERENCES video_processings(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  timestamp NUMERIC(10, 2) NOT NULL, -- seconds
  frame_url TEXT NOT NULL,
  description TEXT,
  thumbnail TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_video_processings_user_id ON video_processings(user_id);
CREATE INDEX IF NOT EXISTS idx_video_processings_created_at ON video_processings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_processings_video_hash ON video_processings(video_hash);
CREATE INDEX IF NOT EXISTS idx_video_keyframes_processing_id ON video_keyframes(processing_id);
CREATE INDEX IF NOT EXISTS idx_video_keyframes_user_id ON video_keyframes(user_id);
CREATE INDEX IF NOT EXISTS idx_video_keyframes_timestamp ON video_keyframes(timestamp);

-- RLS Policies
ALTER TABLE video_processings ENABLE ROW LEVEL SECURITY;
ALTER TABLE video_keyframes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own video processings"
  ON video_processings FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own video processings"
  ON video_processings FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own video processings"
  ON video_processings FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own keyframes"
  ON video_keyframes FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own keyframes"
  ON video_keyframes FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Storage bucket for video uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('video-uploads', 'video-uploads', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Users can upload video files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'video-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can view their own video files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'video-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

COMMENT ON TABLE video_processings IS 'Stores video processing results including keyframes, scenes, timeline, SOP, and risks';
COMMENT ON TABLE video_keyframes IS 'Individual keyframes extracted from videos';
