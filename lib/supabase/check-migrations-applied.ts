/**
 * Verify that required migrations are applied in the connected Supabase project.
 * Uses service role; call from scripts/verify-prod-env (Node).
 * Requires migration 099 (creates check_applied_migrations) and 110 (extends for launch).
 */

export interface MigrationCheckReport {
  ok: boolean
  error?: string
  execution_runs_has_status?: boolean
  user_preferences_unique_user_id?: boolean
  try_acquire_run_leader_lease_exists?: boolean
  run_waits_exists?: boolean
  public_artifacts_exists?: boolean
  rate_limits_exists?: boolean
  delegation_status_machine_exists?: boolean
  operational_profiles_exists?: boolean
}

const LAUNCH_FLAGS = [
  'execution_runs_has_status',
  'user_preferences_unique_user_id',
  'try_acquire_run_leader_lease_exists',
  'run_waits_exists',
  'public_artifacts_exists',
  'rate_limits_exists',
  'delegation_status_machine_exists',
  'operational_profiles_exists',
] as const

/**
 * Run DB checks for applied migrations. Requires SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL.
 * Fails if the check function does not exist (migration 099 not applied) or any required object is missing.
 */
export async function checkMigrationsApplied(): Promise<MigrationCheckReport> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    return { ok: false, error: 'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY' }
  }

  try {
    const { createClient } = await import('@supabase/supabase-js')
    const supabase = createClient(url, serviceKey)

    const { data, error } = await supabase.rpc('check_applied_migrations')

    if (error) {
      return { ok: false, error: `check_applied_migrations failed: ${error.message}. Apply migration 099 first.` }
    }

    const report = data as Record<string, boolean> | null
    if (!report || typeof report !== 'object') {
      return { ok: false, error: 'check_applied_migrations returned no data' }
    }

    const out: MigrationCheckReport = { ok: true }
    const missing: string[] = []

    for (const flag of LAUNCH_FLAGS) {
      const val = report[flag] === true
      ;(out as unknown as Record<string, boolean>)[flag] = val
      if (!val) missing.push(flag)
    }

    if (missing.length > 0) {
      out.ok = false
      out.error = `Missing migrations: ${missing.join(', ')}. Run: supabase db push or psql $DATABASE_URL -f supabase/migrations/XXX.sql`
    }

    return out
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'Failed to check migrations' }
  }
}
