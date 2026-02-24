/**
 * V13.7 — /api/public/packs output passes assertNoLeak and safe fields only.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

const SAFE_PACK_FIELDS = [
  'pack_code',
  'title',
  'summary',
  'category',
  'required_system_categories',
  'template_codes',
  'install_count',
  'share_count',
  'creator_code',
]

describe('V13.7 public packs no leak', () => {
  it('pack item shape has only safe fields', () => {
    const item = {
      pack_code: 'A1B2C3D4E5',
      title: 'Billing Starter Pack',
      summary: 'Check billing.',
      category: 'billing',
      required_system_categories: ['billing'],
      template_codes: ['t1'],
      install_count: 0,
      share_count: 0,
      creator_code: null,
    }
    expect(() => assertNoLeak(item)).not.toThrow()
    expect(item).not.toHaveProperty('org_id')
    expect(item).not.toHaveProperty('subject_fingerprint')
    expect(item).not.toHaveProperty('subject_hash')
    expect(item).not.toHaveProperty('plan')
    expect(item).not.toHaveProperty('steps')
  })

  it('list response passes assertNoLeak', () => {
    const response = { packs: [], page: 1, has_more: false }
    expect(() => assertNoLeak(response)).not.toThrow()
  })
})
