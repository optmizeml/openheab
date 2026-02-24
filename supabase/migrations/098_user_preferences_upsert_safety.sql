-- Ensure user_preferences can be safely upserted by user_id (unique constraint).
-- execution_runs.status already allows paused/queued (092).
-- If user_preferences has id as PK (052 path), ensure unique on user_id for upsert.

DO $$
BEGIN
  -- Ensure unique on user_id for user_preferences when table has id as PK
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_preferences' AND column_name = 'id') THEN
      -- Table has id column (052 alternative path); ensure unique on user_id for upsert
      IF NOT EXISTS (
        SELECT 1 FROM pg_indexes WHERE tablename = 'user_preferences' AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
      ) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS idx_user_preferences_user_id_unique ON public.user_preferences(user_id);
      END IF;
    END IF;
  END IF;
END $$;

-- Index ensures upsert by user_id in API (execution-mode, model preference)
