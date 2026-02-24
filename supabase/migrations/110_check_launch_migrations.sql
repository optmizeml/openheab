-- Extend check_applied_migrations for launch blockers (106, 108, 109, 105).
-- verify-prod-env fails if any are missing.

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
  run_waits_ok boolean;
  public_artifacts_ok boolean;
  rate_limits_ok boolean;
  delegation_status_ok boolean;
  operational_profiles_ok boolean;
BEGIN
  -- 092
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'execution_runs' AND column_name = 'status'
  ) INTO execution_runs_ok;

  -- 098
  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'user_preferences'
      AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
  ) INTO user_prefs_ok;

  -- 096
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'try_acquire_run_leader_lease'
  ) INTO lease_func_ok;

  -- 101
  SELECT (
    SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'run_waits')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'run_waits' AND column_name = 'run_id')
    AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'run_waits')
  ) INTO run_waits_ok;

  -- 106: public_artifacts
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'public_artifacts'
  ) INTO public_artifacts_ok;

  -- 108: rate_limits
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rate_limits'
  ) INTO rate_limits_ok;

  -- 109: delegation_status_machine (approved_at, declined_at, goal_id, run_id, status constraint)
  SELECT (
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'approved_at')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'declined_at')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'goal_id')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'run_id')
    AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'delegation_intakes_status_check')
  ) INTO delegation_status_ok;

  -- 105: operational_profiles
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'operational_profiles'
  ) INTO operational_profiles_ok;

  RETURN jsonb_build_object(
    'execution_runs_has_status', execution_runs_ok,
    'user_preferences_unique_user_id', user_prefs_ok,
    'try_acquire_run_leader_lease_exists', lease_func_ok,
    'run_waits_exists', run_waits_ok,
    'public_artifacts_exists', public_artifacts_ok,
    'rate_limits_exists', rate_limits_ok,
    'delegation_status_machine_exists', delegation_status_ok,
    'operational_profiles_exists', operational_profiles_ok
  );
END;
$$;

COMMENT ON FUNCTION public.check_applied_migrations IS 'Used by verify-prod-env to confirm launch migrations (092, 096, 098, 101, 105, 106, 108, 109).';
