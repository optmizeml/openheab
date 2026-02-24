/**
 * Runtime Node — Queue idempotency
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { RuntimeQueue } from '@/packages/runtime-node/src/queue'
import type { BrowserActionPlan } from '@/lib/sidecar/types'

describe('queue idempotency', () => {
  let queue: RuntimeQueue

  beforeEach(() => {
    queue = new RuntimeQueue(':memory:')
  })

  it('same plan enqueued twice produces one item', () => {
    const plan: BrowserActionPlan = {
      planId: 'p1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      steps: [{ type: 'click', selector: 'button' }],
    }

    const item1 = queue.enqueue({
      orgId: 'org-1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      plan,
    })

    const item2 = queue.enqueue({
      orgId: 'org-1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      plan,
    })

    expect(item1?.id).toBe(item2?.id)
  })

  it('different orgs can have same plan', () => {
    const plan: BrowserActionPlan = {
      planId: 'p1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      steps: [{ type: 'click', selector: 'button' }],
    }

    const item1 = queue.enqueue({
      orgId: 'org-1',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      plan,
    })

    const item2 = queue.enqueue({
      orgId: 'org-2',
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      plan,
    })

    expect(item1?.id).not.toBe(item2?.id)
  })
})
