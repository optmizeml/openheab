/**
 * verify-prod-env launch migrations: fails when any required DB flag is false.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    rpc: vi.fn(),
  })),
}))

describe('verify-prod-env launch migrations', () => {
  beforeEach(() => {
    vi.resetModules()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'
  })

  it('checkMigrationsApplied returns ok false when public_artifacts_exists is false', async () => {
    const { createClient } = await import('@supabase/supabase-js')
    vi.mocked(createClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: {
          execution_runs_has_status: true,
          user_preferences_unique_user_id: true,
          try_acquire_run_leader_lease_exists: true,
          run_waits_exists: true,
          public_artifacts_exists: false,
          rate_limits_exists: true,
          delegation_status_machine_exists: true,
          operational_profiles_exists: true,
        },
        error: null,
      }),
    } as any)

    const { checkMigrationsApplied } = await import('@/lib/supabase/check-migrations-applied')
    const report = await checkMigrationsApplied()

    expect(report.ok).toBe(false)
    expect(report.public_artifacts_exists).toBe(false)
    expect(report.error).toContain('Missing')
  })

  it('checkMigrationsApplied returns ok false when delegation_status_machine_exists is false', async () => {
    const { createClient } = await import('@supabase/supabase-js')
    vi.mocked(createClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: {
          execution_runs_has_status: true,
          user_preferences_unique_user_id: true,
          try_acquire_run_leader_lease_exists: true,
          run_waits_exists: true,
          public_artifacts_exists: true,
          rate_limits_exists: true,
          delegation_status_machine_exists: false,
          operational_profiles_exists: true,
        },
        error: null,
      }),
    } as any)

    const { checkMigrationsApplied } = await import('@/lib/supabase/check-migrations-applied')
    const report = await checkMigrationsApplied()

    expect(report.ok).toBe(false)
    expect(report.delegation_status_machine_exists).toBe(false)
  })

  it('checkMigrationsApplied returns ok true when all launch flags are true', async () => {
    const { createClient } = await import('@supabase/supabase-js')
    vi.mocked(createClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: {
          execution_runs_has_status: true,
          user_preferences_unique_user_id: true,
          try_acquire_run_leader_lease_exists: true,
          run_waits_exists: true,
          public_artifacts_exists: true,
          rate_limits_exists: true,
          delegation_status_machine_exists: true,
          operational_profiles_exists: true,
        },
        error: null,
      }),
    } as any)

    const { checkMigrationsApplied } = await import('@/lib/supabase/check-migrations-applied')
    const report = await checkMigrationsApplied()

    expect(report.ok).toBe(true)
    expect(report.public_artifacts_exists).toBe(true)
    expect(report.rate_limits_exists).toBe(true)
    expect(report.delegation_status_machine_exists).toBe(true)
  })
})
