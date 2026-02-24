/**
 * Circuit Breaker Tests
 * 
 * Tests for per-provider circuit breaker functionality.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { shouldBlock, recordFailure, recordSuccess } from '@/lib/execution/circuit-breaker'
import { createServiceClient } from '@/lib/supabase/service'

describe('Circuit Breaker', () => {
  const orgId = '00000000-0000-0000-0000-000000000001'
  const provider = 'test-provider'
  const supabase = createServiceClient()

  beforeEach(async () => {
    // Clean up test data
    await supabase
      .from('provider_circuit_breakers')
      .delete()
      .eq('organization_id', orgId)
      .eq('provider', provider)
  })

  describe('shouldBlock', () => {
    it('allows execution when circuit is closed', async () => {
      const status = await shouldBlock(supabase, orgId, provider)

      expect(status.blocked).toBe(false)
      expect(status.state).toBe('closed')
    })

    it('blocks execution when circuit is open', async () => {
      // Record 5 failures to open circuit
      for (let i = 0; i < 5; i++) {
        await recordFailure(supabase, orgId, provider, 'test_error')
      }

      const status = await shouldBlock(supabase, orgId, provider)

      expect(status.blocked).toBe(true)
      expect(status.state).toBe('open')
      expect(status.failureCount5m).toBeGreaterThanOrEqual(5)
    })
  })

  describe('recordFailure', () => {
    it('increments failure count', async () => {
      await recordFailure(supabase, orgId, provider, 'error_1')
      await recordFailure(supabase, orgId, provider, 'error_2')

      const status = await shouldBlock(supabase, orgId, provider)
      expect(status.failureCount5m).toBeGreaterThanOrEqual(2)
    })

    it('opens circuit after threshold failures', async () => {
      for (let i = 0; i < 5; i++) {
        await recordFailure(supabase, orgId, provider, `error_${i}`)
      }

      const status = await shouldBlock(supabase, orgId, provider)
      expect(status.state).toBe('open')
      expect(status.blocked).toBe(true)
    })
  })

  describe('recordSuccess', () => {
    it('closes circuit when in half_open state', async () => {
      // Open circuit
      for (let i = 0; i < 5; i++) {
        await recordFailure(supabase, orgId, provider, 'error')
      }

      // Manually set to half_open (simulating cooldown passed)
      await supabase
        .from('provider_circuit_breakers')
        .update({ state: 'half_open' })
        .eq('organization_id', orgId)
        .eq('provider', provider)

      // Record success
      await recordSuccess(supabase, orgId, provider)

      const status = await shouldBlock(supabase, orgId, provider)
      expect(status.state).toBe('closed')
      expect(status.blocked).toBe(false)
    })
  })
})
