-- Execution mode preference: Assist me vs Execute for me (default). Persisted per user.
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'user_preferences' AND column_name = 'execution_mode'
    ) THEN
      ALTER TABLE public.user_preferences
      ADD COLUMN execution_mode TEXT DEFAULT 'execute' CHECK (execution_mode IN ('assist', 'execute'));
    END IF;
  END IF;
END $$;

COMMENT ON COLUMN public.user_preferences.execution_mode IS 'User preference: assist (plans + asks before actions) or execute (runs actions when allowed). Default: execute';
