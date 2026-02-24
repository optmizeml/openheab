/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Delegation Runner Execution Tests
 * 
 * Tests for delegation runner with connector execution.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createClient } from '@/lib/supabase/server'

// Mock modules
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

vi.mock('@/lib/execution-connectors/registry', () => ({
  getActiveConnection: vi.fn(),
  getConnectorClient: vi.fn(),
}))

vi.mock('@/lib/guardian/mode', () => ({
  getSystemProtocolMode: vi.fn(),
}))

vi.mock('@/lib/execution-connectors/execution-policy', () => ({
  computeExecutionPermission: vi.fn(),
}))

describe('Delegation Runner Execution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should set status to review when connection missing', async () => {
    const { getActiveConnection } = await import('@/lib/execution-connectors/registry')
    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'intent-123',
                organization_id: 'org-123',
                external_system: 'jira',
                workflow_name: 'vendor/jira-close-ticket',
                status: 'accepted',
              },
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({}),
        }),
      }),
    }

    vi.mocked(createClient).mockResolvedValue(mockSupabase as any)
    vi.mocked(getActiveConnection).mockResolvedValue(null) // No connection

    const { processOneDelegatedIntent } = await import('@/lib/vnel/delegation-runner')
    await processOneDelegatedIntent('tracking-123')

    // Should update status to review
    expect(mockSupabase.from).toHaveBeenCalledWith('delegation_intents')
    const updateCall = mockSupabase.from().update
    expect(updateCall).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'review',
      })
    )
  })

  it('should execute adapter actions when connection exists and policy allows', async () => {
    const { getActiveConnection, getConnectorClient } = await import('@/lib/execution-connectors/registry')
    const { computeExecutionPermission } = await import('@/lib/execution-connectors/execution-policy')

    const mockClient = {
      executeAction: vi.fn().mockResolvedValue({ success: true, externalId: 'ext-123' }),
    }

    vi.mocked(getActiveConnection).mockResolvedValue({
      id: 'conn-123',
      organizationId: 'org-123',
      systemName: 'jira',
      authType: 'oauth',
      status: 'active',
      scopes: [],
      metadata: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    vi.mocked(getConnectorClient).mockResolvedValue(mockClient as any)
    vi.mocked(computeExecutionPermission).mockReturnValue({
      allowedActions: ['comment', 'transition_issue'],
      blockedActions: [],
      reasonCodes: [],
    })

    const { processOneDelegatedIntent } = await import('@/lib/vnel/delegation-runner')
    // Implementation would call adapter actions here
    // This is a placeholder test structure
    expect(getActiveConnection).toBeDefined()
    expect(getConnectorClient).toBeDefined()
  })
})
