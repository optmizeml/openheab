/**
 * Tests for execution kill switches
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'
import { checkExecutionStatus, isExecutionDisabledGlobally } from '@/lib/execution/kill-switch'

describe('Execution Kill Switches', () => {
  const supabase = createServiceClient()
  const testOrgId = '00000000-0000-0000-0000-000000000001'

  beforeEach(async () => {
    // Clean up test overrides
    await supabase
      .from('org_execution_overrides')
      .delete()
      .eq('organization_id', testOrgId)
  })

  afterEach(() => {
    // Reset global env
    delete process.env.EXECUTION_DISABLE_ALL
  })

  it('allows execution when no kill switches active', async () => {
    const result = await checkExecutionStatus(supabase, testOrgId)
    expect(result.allowed).toBe(true)
  })

  it('blocks execution when global kill switch active', async () => {
    process.env.EXECUTION_DISABLE_ALL = '1'
    const result = await checkExecutionStatus(supabase, testOrgId)
    expect(result.allowed).toBe(false)
    expect(result.reasonCode).toBe('GLOBAL_DISABLED')
  })

  it('blocks execution when org kill switch active', async () => {
    await supabase.from('org_execution_overrides').upsert({
      organization_id: testOrgId,
      execution_disabled: true,
      reason_code: 'INCIDENT',
      updated_at: new Date().toISOString(),
    })

    const result = await checkExecutionStatus(supabase, testOrgId)
    expect(result.allowed).toBe(false)
    expect(result.reasonCode).toBe('INCIDENT')
  })

  it('prioritizes global kill switch over org switch', async () => {
    process.env.EXECUTION_DISABLE_ALL = '1'
    await supabase.from('org_execution_overrides').upsert({
      organization_id: testOrgId,
      execution_disabled: true,
      reason_code: 'INCIDENT',
      updated_at: new Date().toISOString(),
    })

    const result = await checkExecutionStatus(supabase, testOrgId)
    expect(result.allowed).toBe(false)
    expect(result.reasonCode).toBe('GLOBAL_DISABLED') // Global takes precedence
  })
})
