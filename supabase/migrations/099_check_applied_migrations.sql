-- Production env verification: report whether required migrations are applied.
-- Called by scripts/verify-prod-env via lib/supabase/check-migrations-applied.ts

CREATE OR REPLACE FUNCTION public.check_applied_migrations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  execution_runs_ok boolean;
  user_prefs_ok boolean;
  lease_func_ok boolean;
BEGIN
  -- 092: execution_runs has status column (paused/queued added in 092)
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'execution_runs' AND column_name = 'status'
  ) INTO execution_runs_ok;

  -- 098: user_preferences has unique on user_id
  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'user_preferences'
      AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
  ) INTO user_prefs_ok;

  -- 096: try_acquire_run_leader_lease exists
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'try_acquire_run_leader_lease'
  ) INTO lease_func_ok;

  RETURN jsonb_build_object(
    'execution_runs_has_status', execution_runs_ok,
    'user_preferences_unique_user_id', user_prefs_ok,
    'try_acquire_run_leader_lease_exists', lease_func_ok
  );
END;
$$;

COMMENT ON FUNCTION public.check_applied_migrations IS 'Used by verify-prod-env to confirm required migrations are applied (092, 096, 098).';
