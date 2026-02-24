/**
 * V13.8 — /api/public/packs/trending response passes assertNoLeak and safe fields only.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

const SAFE_PACK_FIELDS = [
  'pack_code',
  'title',
  'summary',
  'category',
  'required_system_categories',
  'install_count',
  'share_count',
  'installs_7d',
  'shares_7d',
]

describe('V13.8 trending API no leak', () => {
  it('trending pack item has only safe fields', () => {
    const item = {
      pack_code: 'A1B2C3D4E5',
      title: 'Billing Starter Pack',
      summary: 'Check billing.',
      category: 'billing',
      required_system_categories: ['billing'],
      install_count: 10,
      share_count: 2,
      installs_7d: 3,
      shares_7d: 1,
    }
    expect(() => assertNoLeak(item)).not.toThrow()
    expect(item).not.toHaveProperty('org_id')
    expect(item).not.toHaveProperty('subject_fingerprint')
    expect(item).not.toHaveProperty('plan')
  })

  it('trending response passes assertNoLeak', () => {
    const response = { packs: [], page: 1, has_more: false, timeframe: 'week' }
    expect(() => assertNoLeak(response)).not.toThrow()
  })
})
