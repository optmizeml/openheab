-- Personal OS Tables
-- PHASE 5: Personal OS (Daily Reliance)

-- Personal Commitments
CREATE TABLE IF NOT EXISTS personal_commitments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  due_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'overdue', 'cancelled')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  category TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Personal Routines
CREATE TABLE IF NOT EXISTS personal_routines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  steps TEXT[] DEFAULT '{}',
  enabled BOOLEAN DEFAULT true,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_personal_commitments_user_id ON personal_commitments(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_commitments_status ON personal_commitments(status);
CREATE INDEX IF NOT EXISTS idx_personal_commitments_due_date ON personal_commitments(due_date);
CREATE INDEX IF NOT EXISTS idx_personal_routines_user_id ON personal_routines(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_routines_next_run_at ON personal_routines(next_run_at);

-- RLS Policies
ALTER TABLE personal_commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE personal_routines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own commitments"
  ON personal_commitments FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own commitments"
  ON personal_commitments FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own routines"
  ON personal_routines FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own routines"
  ON personal_routines FOR ALL
  USING (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_personal_os_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_personal_commitments_updated_at ON personal_commitments;
CREATE TRIGGER update_personal_commitments_updated_at
  BEFORE UPDATE ON personal_commitments
  FOR EACH ROW
  EXECUTE FUNCTION update_personal_os_updated_at();

DROP TRIGGER IF EXISTS update_personal_routines_updated_at ON personal_routines;
CREATE TRIGGER update_personal_routines_updated_at
  BEFORE UPDATE ON personal_routines
  FOR EACH ROW
  EXECUTE FUNCTION update_personal_os_updated_at();

COMMENT ON TABLE personal_commitments IS 'Stores user commitments ("I''ll do X by Friday") for daily plate and check-ins';
COMMENT ON TABLE personal_routines IS 'Stores user routines (daily/weekly/monthly) for autopilot execution';
