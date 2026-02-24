# Migration Instructions - 024_closed_beta.sql

## Quick Copy-Paste for Supabase SQL Editor

Copy this entire SQL and paste into Supabase SQL Editor:

```sql
-- Closed Beta Mode
-- Phase 1: Beta infrastructure

-- Beta interactions log (privacy-safe, anonymized)
CREATE TABLE IF NOT EXISTS beta_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anonymized_user_id TEXT NOT NULL, -- First 8 + last 4 chars of user ID
  goal_id UUID REFERENCES goals(id) ON DELETE CASCADE,
  run_id UUID REFERENCES execution_runs(id) ON DELETE CASCADE,
  event_kind TEXT NOT NULL,
  message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_beta_interactions_user ON beta_interactions(anonymized_user_id);
CREATE INDEX IF NOT EXISTS idx_beta_interactions_goal ON beta_interactions(goal_id);
CREATE INDEX IF NOT EXISTS idx_beta_interactions_created ON beta_interactions(created_at);

-- Beta telemetry (Phase 2)
CREATE TABLE IF NOT EXISTS beta_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anonymized_user_id TEXT NOT NULL,
  goal_id UUID REFERENCES goals(id) ON DELETE CASCADE,
  run_id UUID REFERENCES execution_runs(id) ON DELETE CASCADE,
  
  -- Telemetry metrics
  time_to_first_hesitation_seconds INTEGER, -- Time until approval/STOP/idle
  time_between_user_messages_seconds INTEGER,
  stop_all_count INTEGER DEFAULT 0,
  resumed_runs_count INTEGER DEFAULT 0,
  repeated_instructions_count INTEGER DEFAULT 0,
  day_2_return BOOLEAN DEFAULT FALSE,
  responsibilities_delegated INTEGER DEFAULT 0,
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_beta_telemetry_user ON beta_telemetry(anonymized_user_id);
CREATE INDEX IF NOT EXISTS idx_beta_telemetry_goal ON beta_telemetry(goal_id);
CREATE INDEX IF NOT EXISTS idx_beta_telemetry_created ON beta_telemetry(created_at);

-- Outcome verification (Phase 3)
ALTER TABLE goals ADD COLUMN IF NOT EXISTS outcome_status TEXT CHECK (outcome_status IN ('success', 'partial', 'blocked', 'failed', 'pending'));
ALTER TABLE goals ADD COLUMN IF NOT EXISTS outcome_verified_at TIMESTAMPTZ;
ALTER TABLE goals ADD COLUMN IF NOT EXISTS outcome_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_goals_outcome_status ON goals(outcome_status);
```

## Steps

1. Go to Supabase Dashboard → Your Project
2. Click **SQL Editor** in left sidebar
3. Click **New Query**
4. Paste the SQL above
5. Click **Run** (or Cmd/Ctrl + Enter)
6. Wait for "Success" message

## Verify Migration

Run this query to verify:

   ```sql
-- Check tables
SELECT 'beta_interactions' as table_name, COUNT(*) as row_count FROM beta_interactions
UNION ALL
SELECT 'beta_telemetry', COUNT(*) FROM beta_telemetry;

-- Check columns
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'goals' 
  AND column_name IN ('outcome_status', 'outcome_verified_at', 'outcome_notes');
```

**Expected**: Should see both tables with 0 rows, and 3 columns added to goals.
