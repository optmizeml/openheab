/**
 * Tests for budget exceeded scenarios
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'
import { checkBudgetExceeded } from '@/lib/execution/budgets'

describe('Budget Exceeded', () => {
  const supabase = createServiceClient()
  const testOrgId = '00000000-0000-0000-0000-000000000001'

  beforeEach(async () => {
    // Clean up test data
    await supabase
      .from('connector_execution_queue')
      .delete()
      .eq('organization_id', testOrgId)
  })

  it('checks actions_per_hour budget', async () => {
    // Create budget
    await supabase.from('org_execution_budgets').upsert({
      organization_id: testOrgId,
      max_actions_per_hour: 10,
      max_actions_per_day: 100,
      max_failures_per_hour: 50,
      max_sidecar_runs_per_hour: 20,
      max_runtime_runs_per_hour: 10,
    })

    // Create 11 actions (exceeds limit)
    for (let i = 0; i < 11; i++) {
      await supabase.from('connector_execution_queue').insert({
        connection_id: 'test-conn',
        organization_id: testOrgId,
        action_key: 'comment',
        idempotency_key: 'test-' + i,
        payload_json: {},
        status: 'queued',
        created_at: new Date().toISOString(),
      })
    }

    const check = await checkBudgetExceeded(supabase, testOrgId, 'actions_per_hour')
    expect(check.exceeded).toBe(true)
    expect(check.current).toBeGreaterThanOrEqual(10)
    expect(check.limit).toBe(10)
  })

  it('returns not exceeded when under limit', async () => {
    await supabase.from('org_execution_budgets').upsert({
      organization_id: testOrgId,
      max_actions_per_hour: 100,
    })

    const check = await checkBudgetExceeded(supabase, testOrgId, 'actions_per_hour')
    expect(check.exceeded).toBe(false)
  })
})
