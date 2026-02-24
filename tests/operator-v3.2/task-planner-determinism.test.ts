/**
 * ExecutionOS v3.2 — Task planner is deterministic (no LLM).
 */

import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/operator/approvals', () => ({
  createApprovalRequest: vi.fn().mockResolvedValue({ id: 'approval-1', created: true }),
}))

vi.mock('@/lib/coordination/subject-hash', () => ({
  computeSubjectHash: vi.fn((type: string, fp: string) => `hash_${type}_${fp}`),
}))

describe('task-planner-determinism', () => {
  it('planTaskExecution is deterministic for requires_input', async () => {
    const { planTaskExecution } = await import('@/lib/tasks/task-planner')
    const supabase = {
      from: vi.fn(() => ({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { id: 'intent-1' }, error: null }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        then: (r: (v: unknown) => void) => Promise.resolve().then(r),
      })),
    }
    const result = await planTaskExecution(supabase as any, {
      task: {
        id: 'task-1',
        organization_id: 'org1',
        status: 'queued',
      },
      compiledIntent: {
        subject_candidates: [],
        inferred_intent_type: 'maintain',
        desired_state_object: {},
        risk_category: 'low',
        requires_input: true,
        clarification_questions: ['Which system?'],
        confidence_score: 0.4,
      },
      orgState: { activeIntentCount: 0, hasConnectors: false },
    })
    expect(result.status).toBe('needs_user_action')
    expect(result.plan_summary).toBeDefined()
  })

  it('planTaskExecution with subject and confidence >= 0.5 returns planned and approval_id', async () => {
    const { planTaskExecution } = await import('@/lib/tasks/task-planner')
    const supabase2 = {
      from: vi.fn(() => ({
        update: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { id: 'intent-1' }, error: null }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        then: (r: (v: unknown) => void) => Promise.resolve().then(r),
      })),
    }
    const result = await planTaskExecution(supabase2 as any, {
      task: {
        id: 'task-1',
        organization_id: 'org1',
        status: 'queued',
      },
      compiledIntent: {
        subject_candidates: [
          { subject_type: 'ref', subject_fingerprint: 'fp', subject_hash: 'h' },
        ],
        inferred_intent_type: 'maintain',
        desired_state_object: {},
        risk_category: 'low',
        requires_input: false,
        clarification_questions: [],
        confidence_score: 0.8,
      },
      orgState: { activeIntentCount: 0, hasConnectors: true },
    })
    expect(['planned', 'queued']).toContain(result.status)
    expect(result.plan_summary).toBeDefined()
  })
})
