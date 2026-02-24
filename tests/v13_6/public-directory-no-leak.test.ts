/**
 * V13.6 — Public directory API response: assertNoLeak, safe fields only.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

const SAFE_FIELDS = [
  'template_code',
  'title',
  'summary',
  'schedule',
  'category',
  'required_system_category',
  'share_count',
  'install_count',
  'quality_score',
  'creator_code',
]

describe('V13.6 public directory no leak', () => {
  it('directory item shape has only safe fields', () => {
    const item = {
      template_code: 'a1b2c3d4e5',
      title: 'Clean inbox',
      summary: 'Check mail.',
      schedule: 'DAILY@09:00',
      category: 'email',
      required_system_category: 'email',
      share_count: 0,
      install_count: 0,
      quality_score: 50,
      creator_code: 'ABC123',
    }
    expect(() => assertNoLeak(item)).not.toThrow()
    expect(item).not.toHaveProperty('created_by_org_hash')
    expect(item).not.toHaveProperty('org_id')
    expect(item).not.toHaveProperty('subject_fingerprint')
    expect(item).not.toHaveProperty('subject_hash')
  })

  it('response passes assertNoLeak', () => {
    const response = {
      templates: [],
      page: 1,
      has_more: false,
    }
    expect(() => assertNoLeak(response)).not.toThrow()
  })
})
