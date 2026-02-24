/**
 * COUNTERPARTY ADOPTION LAYER — Jira adapter tests
 * 6) Jira adapter executes once (idempotent) and records confirmation
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { id: 'existing', outcome: 'executed' },
        }),
        upsert: vi.fn().mockResolvedValue({ data: {} }),
      })),
    })
  ),
}))

vi.mock('@/lib/bilateral/action-adapters', () => ({
  recordAdapterAction: vi.fn().mockResolvedValue(undefined),
}))

describe('Jira adapter', () => {
  it('skips when record already exists (idempotent)', async () => {
    const { executeJiraCloseTicket } = await import('@/lib/bilateral/adapters/jira-adapter')
    const result = await executeJiraCloseTicket('adapter-1', 'state-1', 'state-1:close_ticket_confirmed', 'TICKET-1')
    expect(result).toBe('skipped_idempotent')
  })
})
