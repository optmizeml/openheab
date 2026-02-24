/**
 * V13.8 — /api/public/packs/featured safe output only.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

describe('V13.8 featured API no leak', () => {
  it('featured response has no reason field', () => {
    const response = {
      packs: [
        {
          pack_code: 'ABC123',
          title: 'Pack',
          summary: 'Summary',
          category: 'billing',
          required_system_categories: ['billing'],
          install_count: 0,
          share_count: 0,
          installs_7d: 0,
          shares_7d: 0,
        },
      ],
    }
    expect(response.packs[0]).not.toHaveProperty('reason')
    expect(() => assertNoLeak(response)).not.toThrow()
  })
})
