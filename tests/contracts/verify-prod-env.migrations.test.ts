/**
 * verify-prod-env migrations check: contract for checkMigrationsApplied.
 * Mock DB responses.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(),
}))

describe('verify-prod-env migrations check', () => {
  beforeEach(async () => {
    vi.resetModules()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'
  })

  it('checkMigrationsApplied returns ok when all launch flags true', async () => {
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
    expect(report.execution_runs_has_status).toBe(true)
    expect(report.run_waits_exists).toBe(true)
    expect(report.public_artifacts_exists).toBe(true)
    expect(report.delegation_status_machine_exists).toBe(true)
  })

  it('MigrationCheckReport includes run_waits_exists and ok requires all launch flags', async () => {
    const fs = await import('fs')
    const path = await import('path')
    const src = fs.readFileSync(path.join(process.cwd(), 'lib/supabase/check-migrations-applied.ts'), 'utf-8')
    expect(src).toContain('run_waits_exists')
    expect(src).toContain('LAUNCH_FLAGS')
    expect(src).toContain('report[flag] === true')
  })

  it('checkMigrationsApplied returns ok false when DB returns missing object', async () => {
    const { createClient } = await import('@supabase/supabase-js')
    vi.mocked(createClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: {
          execution_runs_has_status: true,
          user_preferences_unique_user_id: false,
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

    const mod = await import('@/lib/supabase/check-migrations-applied')
    const report = await mod.checkMigrationsApplied()
    expect(report.ok).toBe(false)
    expect(report.user_preferences_unique_user_id).toBe(false)
  })

  it('checkMigrationsApplied returns ok false when env missing', async () => {
    const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const origKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    const { checkMigrationsApplied } = await import('@/lib/supabase/check-migrations-applied')
    const report = await checkMigrationsApplied()
    expect(report.ok).toBe(false)
    expect(report.error).toContain('Missing')
    if (origUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl
    if (origKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = origKey
  })
})
