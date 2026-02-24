/**
 * V12.5 — Authority compound tests
 * Badge copy, authority_magic_shown metric, no plan leakage.
 */

import { describe, it, expect } from 'vitest'
import {
  getAuthorityCompoundStats,
  shouldShowAuthorityBadge,
  AUTHORITY_BADGE_COPY,
} from '@/lib/v12_5/authority-compound'

describe('V12.5 authority compound', () => {
  it('AUTHORITY_BADGE_COPY is the required message', () => {
    expect(AUTHORITY_BADGE_COPY).toBe('Handled automatically from now on.')
  })

  it('getAuthorityCompoundStats returns action_family_frequency, authority_upgrades_count, automation_count_per_family', async () => {
    const orgId = '00000000-0000-0000-0000-000000000001'
    const stats = await getAuthorityCompoundStats(orgId)
    expect(stats).toHaveProperty('action_family_frequency')
    expect(stats).toHaveProperty('authority_upgrades_count')
    expect(stats).toHaveProperty('automation_count_per_family')
    expect(typeof stats.action_family_frequency).toBe('object')
    expect(typeof stats.authority_upgrades_count).toBe('number')
    expect(typeof stats.automation_count_per_family).toBe('object')
  })

  it('shouldShowAuthorityBadge returns show and copy', async () => {
    const orgId = '00000000-0000-0000-0000-000000000001'
    const result = await shouldShowAuthorityBadge(orgId, 'browser')
    expect(result).toHaveProperty('show')
    expect(result).toHaveProperty('copy')
    expect(result.copy).toBe(AUTHORITY_BADGE_COPY)
  })

  it('authority compound module does not import routeExecutionPlan', async () => {
    const mod = await import('@/lib/v12_5/authority-compound')
    expect((mod as Record<string, unknown>).routeExecutionPlan).toBeUndefined()
  })
})
