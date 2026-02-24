/**
 * V7 — Authority Magic Banner Test
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'

describe('V7 Authority Magic Banner', () => {
  const service = createServiceClient()
  const testOrgId = 'test-org-id'
  const testActionFamily = 'test-action-family'

  beforeEach(async () => {
    // Cleanup test data
    await service
      .from('authority_magic_shown')
      .delete()
      .eq('organization_id', testOrgId)
      .catch(() => {})
  })

  it('should track authority magic shown per action_family', async () => {
    // First time: should insert
    const { error: error1 } = await service
      .from('authority_magic_shown')
      .insert({
        organization_id: testOrgId,
        action_family: testActionFamily,
      })
    
    expect(error1).toBeNull()

    // Second time: should fail (unique constraint)
    const { error: error2 } = await service
      .from('authority_magic_shown')
      .insert({
        organization_id: testOrgId,
        action_family: testActionFamily,
      })
    
    // Should have unique constraint violation
    expect(error2).toBeTruthy()
  })

  it('should allow different action_families for same org', async () => {
    const { error: error1 } = await service
      .from('authority_magic_shown')
      .insert({
        organization_id: testOrgId,
        action_family: 'action-family-1',
      })
    
    expect(error1).toBeNull()

    const { error: error2 } = await service
      .from('authority_magic_shown')
      .insert({
        organization_id: testOrgId,
        action_family: 'action-family-2',
      })
    
    expect(error2).toBeNull()
  })
})
