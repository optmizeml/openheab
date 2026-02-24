/**
 * Finish guarantee: status mapping from queue and plan
 */

import { describe, it, expect, vi } from 'vitest'
import { computeFinishGuarantee } from '@/lib/execution/guarantee'

const mockSupabase = {
  from: (table: string) => ({
    select: (cols: string) => ({
      eq: (key: string, val: string) => ({
        in: () => ({ limit: () => ({ data: [] }) }),
        not: () => ({ is: () => ({ limit: () => ({ data: [] }) }) }),
        single: () => Promise.resolve({ data: null }),
        limit: (n: number) => Promise.resolve({ data: [] }),
      }),
      in: () => ({ eq: () => ({ gte: () => ({ not: () => ({ data: [] }) }) }) }),
      eq: (k: string, v: string) => ({
        eq: (k2: string, v2: string) => ({
          gte: () => ({ not: () => ({ data: [] }) }),
          limit: () => Promise.resolve({ data: [] }),
        }),
        gte: () => ({ not: () => ({ data: [] }) }),
        limit: () => Promise.resolve({ data: [] }),
      }),
    }),
  }),
}

describe('computeFinishGuarantee', () => {
  it('returns null for empty execution_event_id', async () => {
    const out = await computeFinishGuarantee(mockSupabase as any, 'org-1', '')
    expect(out).toBeNull()
  })

  it('returns null when no queue or plan row', async () => {
    const out = await computeFinishGuarantee(mockSupabase as any, 'org-1', '20240207-120000-ABCD')
    expect(out).toBeNull()
  })

  it('maps queue status queued to pending', async () => {
    const supabaseWithQueue = {
      from: (table: string) => {
        if (table === 'org_connections')
          return { select: () => ({ eq: () => ({ data: [{ id: 'c1', system_name: 'slack' }] }) }) }
        if (table === 'connector_execution_queue')
          return {
            select: () => ({
              eq: () => ({
                limit: () => ({
                  data: [
                    {
                      connection_id: 'c1',
                      status: 'queued',
                      last_error_code: null,
                      next_retry_at: null,
                      action_key: 'post_message',
                    },
                  ],
                }),
              }),
            }),
          }
        return { select: () => ({ eq: () => ({ eq: () => ({ gte: () => ({ not: () => ({ limit: () => ({ data: [] }) }) }) }) }) }) }
      },
    }
    const out = await computeFinishGuarantee(supabaseWithQueue as any, 'org-1', 'ev-1')
    expect(out).not.toBeNull()
    expect(out?.status).toBe('pending')
    expect(out?.plane).toBe('connectors')
  })

  it('maps queue status blocked_needs_reauth', async () => {
    const supabaseWithBlocked = {
      from: (table: string) => {
        if (table === 'org_connections')
          return { select: () => ({ eq: () => ({ data: [{ id: 'c1', system_name: 'jira' }] }) }) }
        if (table === 'connector_execution_queue')
          return {
            select: () => ({
              eq: () => ({
                limit: () => ({
                  data: [
                    {
                      connection_id: 'c1',
                      status: 'blocked_needs_reauth',
                      last_error_code: '401',
                      next_retry_at: null,
                      action_key: 'comment',
                    },
                  ],
                }),
              }),
            }),
          }
        return { select: () => ({ eq: () => ({ eq: () => ({ gte: () => ({ not: () => ({ limit: () => ({ data: [] }) }) }) }) }) }) }
      },
    }
    const out = await computeFinishGuarantee(supabaseWithBlocked as any, 'org-1', 'ev-2')
    expect(out?.status).toBe('blocked_needs_reauth')
    expect(out?.guidance).toContain('Reconnect')
  })
})
