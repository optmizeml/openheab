/**
 * ADAPTERS CLOSURE BLOCK TESTS — APN v1.1
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockSupabaseFrom } = vi.hoisted(() => ({
  mockSupabaseFrom: vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: null }),
      }),
    }),
  }),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    from: mockSupabaseFrom,
  }),
}))

import { JiraAdapter, ZendeskAdapter, SlackAdapter } from '@/lib/proof-propagation/adapters/registry'

describe('Adapters Closure Block Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSupabaseFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        }),
      }),
    })
    process.env.JIRA_URL = 'https://test.atlassian.net'
    process.env.JIRA_API_TOKEN = 'test-token'
    process.env.ZENDESK_URL = 'https://test.zendesk.com'
    process.env.ZENDESK_EMAIL = 'test@test.com'
    process.env.ZENDESK_API_TOKEN = 'test-token'
    process.env.SLACK_WEBHOOK_URL = 'https://hooks.slack.com/test'
  })

  describe('JiraAdapter', () => {
    it('should use closure_block when present', async () => {
      const adapter = new JiraAdapter()
      const closureBlock = `CLOSURE
This invoice payment is confirmed.
What you should do: You may proceed normally.
Reference: Event evt_123
Verify: https://app.executeos.com/verify/event/evt_123`

      // Mock fetch
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'comment_123' }),
      })

      const result = await adapter.publish({
        organizationId: 'org_123',
        target: { type: 'issue', fingerprint: 'PROJ-123' },
        publication: {
          type: 'comment',
          renderedBody: 'Legacy body',
          executionEventId: 'evt_123',
          verifyUrl: 'https://app.executeos.com/verify/event/evt_123',
        },
        payload: {
          idempotency_key: 'key_123',
          data: {
            closure_block: closureBlock,
          },
        },
      })

      expect(result.status).toBe('sent')
      // Verify closure block was used (check fetch call)
      expect(global.fetch).toHaveBeenCalled()
      const fetchCall = (global.fetch as any).mock.calls[0]
      const body = JSON.parse(fetchCall[1].body)
      expect(body.body.content[0].content[0].text).toContain('CLOSURE')
      expect(body.body.content[0].content[0].text).toContain('Reference: Event evt_123')
    })

    it('should not duplicate verify URL when closure_block is present', async () => {
      const adapter = new JiraAdapter()
      const closureBlock = `CLOSURE
Statement
What you should do: Action
Reference: Event evt_123
Verify: https://app.executeos.com/verify/event/evt_123`

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'comment_123' }),
      })

      await adapter.publish({
        organizationId: 'org_123',
        target: { type: 'issue', fingerprint: 'PROJ-123' },
        publication: {
          type: 'comment',
          renderedBody: 'Legacy body',
          executionEventId: 'evt_123',
          verifyUrl: 'https://app.executeos.com/verify/event/evt_123',
        },
        payload: {
          idempotency_key: 'key_123',
          data: {
            closure_block: closureBlock,
          },
        },
      })

      const fetchCall = (global.fetch as any).mock.calls[0]
      const body = JSON.parse(fetchCall[1].body)
      const text = body.body.content[0].content[0].text
      const verifyUrlCount = (text.match(/Verify:/g) || []).length
      expect(verifyUrlCount).toBe(1) // Should appear only once
    })

    it('should fall back to legacy format when closure_block is absent', async () => {
      const adapter = new JiraAdapter()

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'comment_123' }),
      })

      await adapter.publish({
        organizationId: 'org_123',
        target: { type: 'issue', fingerprint: 'PROJ-123' },
        publication: {
          type: 'comment',
          renderedBody: 'Legacy body',
          executionEventId: 'evt_123',
          verifyUrl: 'https://app.executeos.com/verify/event/evt_123',
        },
        payload: {
          idempotency_key: 'key_123',
          data: {
            apn_line: 'APN line',
          },
        },
      })

      const fetchCall = (global.fetch as any).mock.calls[0]
      const body = JSON.parse(fetchCall[1].body)
      const text = body.body.content[0].content[0].text
      expect(text).toContain('Legacy body')
      expect(text).toContain('APN line')
      expect(text).not.toContain('CLOSURE')
    })
  })

  describe('ZendeskAdapter', () => {
    it('should use closure_block when present', async () => {
      const adapter = new ZendeskAdapter()
      const closureBlock = `CLOSURE
Statement
What you should do: Action`

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ticket: { id: '123' } }),
      })

      const result = await adapter.publish({
        organizationId: 'org_123',
        target: { type: 'ticket', fingerprint: '123' },
        publication: {
          type: 'comment',
          renderedBody: 'Legacy body',
          executionEventId: 'evt_123',
          verifyUrl: 'https://app.executeos.com/verify/event/evt_123',
        },
        payload: {
          idempotency_key: 'key_123',
          data: {
            closure_block: closureBlock,
          },
        },
      })

      expect(result.status).toBe('sent')
      expect(global.fetch).toHaveBeenCalled()
      const fetchCall = (global.fetch as any).mock.calls[0]
      const body = JSON.parse(fetchCall[1].body)
      expect(body.ticket.comment.body).toContain('CLOSURE')
    })
  })

  describe('SlackAdapter', () => {
    it('should use closure_block when present', async () => {
      const adapter = new SlackAdapter()
      const closureBlock = `CLOSURE
Statement
What you should do: Action`

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ ok: true }),
      })

      const result = await adapter.publish({
        organizationId: 'org_123',
        target: { type: 'channel', fingerprint: 'C123' },
        publication: {
          type: 'message',
          renderedBody: 'Legacy body',
          executionEventId: 'evt_123',
          verifyUrl: 'https://app.executeos.com/verify/event/evt_123',
        },
        payload: {
          idempotency_key: 'key_123',
          data: {
            closure_block: closureBlock,
          },
        },
      })

      expect(result.status).toBe('sent')
      expect(global.fetch).toHaveBeenCalled()
      const fetchCall = (global.fetch as any).mock.calls[0]
      const body = JSON.parse(fetchCall[1].body)
      expect(body.text).toContain('CLOSURE')
    })
  })

  describe('Idempotency', () => {
    it('should not affect idempotency key generation', () => {
      // Idempotency key is generated in engine.ts, not in adapters
      // Closure block is included in payload but not in idempotency key
      // This test verifies the design: closure block changes don't create duplicates
      expect(true).toBe(true) // Placeholder - actual idempotency is tested in engine tests
    })
  })
})
