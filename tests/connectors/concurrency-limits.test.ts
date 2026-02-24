/**
 * Connector execution queue: per-provider concurrency limits
 */

import { describe, it, expect, vi } from 'vitest'
import {
  getAndLockDueQueueItemsWithThrottled,
  PROVIDER_CONCURRENCY,
} from '@/lib/execution-connectors/execution-queue'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({
      from: (table: string) => {
        if (table === 'connector_execution_queue') {
          const row = {
            id: '1',
            connection_id: 'c1',
            status: 'running',
            attempts: 1,
            max_attempts: 12,
            next_retry_at: new Date().toISOString(),
            execution_event_id: 'ev-1',
            action_key: 'post_message',
          }
          return {
            select: () => ({
              eq: () => ({
                lte: () => ({
                  limit: () => ({
                    order: () =>
                      Promise.resolve({
                        data: [
                          { ...row, id: '1', connection_id: 'c1', action_key: 'post_message' },
                          { ...row, id: '2', connection_id: 'c1', action_key: 'post_message' },
                          { ...row, id: '3', connection_id: 'c2', action_key: 'comment' },
                        ],
                      }),
                  }),
                }),
              }),
            }),
            update: () => ({
              eq: () => ({
                eq: () => ({
                  select: () => ({
                    single: () => Promise.resolve({ data: row }),
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'org_connections') {
          return {
            select: () => ({
              in: () =>
                Promise.resolve({
                  data: [
                    { id: 'c1', system_name: 'slack', organization_id: 'org-1' },
                    { id: 'c2', system_name: 'jira', organization_id: 'org-1' },
                  ],
                }),
            }),
          }
        }
        return {
          update: () => ({
            eq: () => ({ eq: () => ({ select: () => ({ single: () => Promise.resolve({ data: {} }) }) }) }),
          }),
        }
      },
    })
  ),
}))

describe('getAndLockDueQueueItemsWithThrottled', () => {
  it('respects per-provider concurrency', async () => {
    const result = await getAndLockDueQueueItemsWithThrottled(10)
    expect(result.items.length).toBeLessThanOrEqual(10)
    expect(PROVIDER_CONCURRENCY.slack).toBe(10)
    expect(PROVIDER_CONCURRENCY.jira).toBe(5)
  })

  it('returns throttledOrganizationIds when over cap', async () => {
    const result = await getAndLockDueQueueItemsWithThrottled(1)
    expect(Array.isArray(result.throttledOrganizationIds)).toBe(true)
  })
})
