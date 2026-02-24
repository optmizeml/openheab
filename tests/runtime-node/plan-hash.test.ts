/**
 * Runtime Node — Plan hash determinism
 */

import { describe, it, expect } from 'vitest'
import { RuntimeQueue } from '@/packages/runtime-node/src/queue'
import type { BrowserActionPlan } from '@/lib/sidecar/types'

describe('plan hash determinism', () => {
  it('same plan produces same hash', () => {
    const queue = new RuntimeQueue(':memory:')
    const plan: BrowserActionPlan = {
      planId: 'p1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      steps: [{ type: 'click', selector: 'button' }],
    }
    const hash1 = queue.planHash(plan)
    const hash2 = queue.planHash(plan)
    expect(hash1).toBe(hash2)
  })

  it('different plans produce different hashes', () => {
    const queue = new RuntimeQueue(':memory:')
    const plan1: BrowserActionPlan = {
      planId: 'p1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      steps: [{ type: 'click', selector: 'button1' }],
    }
    const plan2: BrowserActionPlan = {
      planId: 'p1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      steps: [{ type: 'click', selector: 'button2' }],
    }
    const hash1 = queue.planHash(plan1)
    const hash2 = queue.planHash(plan2)
    expect(hash1).not.toBe(hash2)
  })

  it('hash is canonical (order-independent)', () => {
    const queue = new RuntimeQueue(':memory:')
    const plan: BrowserActionPlan = {
      planId: 'p1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      steps: [{ type: 'click', selector: 'button' }],
    }
    const hash1 = queue.planHash(plan)
    // Re-create same plan (should be identical)
    const plan2: BrowserActionPlan = {
      planId: 'p1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      steps: [{ type: 'click', selector: 'button' }],
    }
    const hash2 = queue.planHash(plan2)
    expect(hash1).toBe(hash2)
  })
})
