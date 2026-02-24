/**
 * PHASE 7: Production-Grade Enterprise / Teams Moat Tests
 * 
 * Tests for:
 * - Workspaces with RBAC (roles, permissions)
 * - Approval chains for enterprise workflows
 * - Shared responsibilities across team members
 * - Tamper-evident audit export
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  checkWorkspacePermission,
  addWorkspaceMember,
  updateWorkspaceMember,
  logAuditEvent,
  exportAuditLogs,
  verifyAuditExport,
  getSharedResponsibilities,
  createSharedResponsibility,
  type WorkspaceRole,
  type Permission,
} from '../lib/executeos/enterprise-teams-prod'

// Mock Supabase
const mockSupabase: any = {
  from: vi.fn(() => mockSupabase),
  select: vi.fn(() => mockSupabase),
  insert: vi.fn(() => mockSupabase),
  update: vi.fn(() => mockSupabase),
  upsert: vi.fn(() => mockSupabase),
  eq: vi.fn(() => mockSupabase),
  single: vi.fn(() => ({ data: null, error: null })),
  order: vi.fn(() => mockSupabase),
  gte: vi.fn(() => mockSupabase),
  lte: vi.fn(() => mockSupabase),
  contains: vi.fn(() => mockSupabase),
  limit: vi.fn(() => mockSupabase),
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => mockSupabase),
}))

vi.mock('crypto', () => ({
  createHash: vi.fn(() => ({
    update: vi.fn(() => ({
      digest: vi.fn(() => 'mock_hash_value'),
    })),
  })),
  createHmac: vi.fn(() => ({
    update: vi.fn(() => ({
      digest: vi.fn(() => 'mock_hmac_value'),
    })),
  })),
}))

describe('PHASE 7: Workspace RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should check workspace permission for owner', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        role: 'owner',
        permissions: [],
      },
      error: null,
    })

    const result = await checkWorkspacePermission(
      'user-1',
      'workspace-1',
      'workspace.delete'
    )

    expect(result.allowed).toBe(true)
  })

  it('should check workspace permission for member', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        role: 'member',
        permissions: [],
      },
      error: null,
    })

    const result = await checkWorkspacePermission(
      'user-1',
      'workspace-1',
      'workspace.delete'
    )

    expect(result.allowed).toBe(false)
    expect(result.reason).toBe('Permission denied')
  })

  it('should check custom permissions', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        role: 'member',
        permissions: ['audit.export'],
      },
      error: null,
    })

    const result = await checkWorkspacePermission(
      'user-1',
      'workspace-1',
      'audit.export'
    )

    expect(result.allowed).toBe(true)
  })
})

describe('PHASE 7: Audit Logging', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should log audit event with chain hash', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        chain_hash: 'previous_chain_hash',
      },
      error: null,
    })

    mockSupabase.insert.mockResolvedValueOnce({ data: null, error: null })

    const auditLog = await logAuditEvent(
      'workspace-1',
      'user-1',
      'member.added',
      { targetUserId: 'user-2' }
    )

    expect(auditLog).toBeDefined()
    expect(auditLog.hash).toBeDefined()
    expect(auditLog.chainHash).toBeDefined()
    expect(auditLog.previousHash).toBeDefined()
  })
})

describe('PHASE 7: Audit Export', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should export audit logs with tamper-evident hash', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        role: 'admin',
        permissions: [],
      },
      error: null,
    })

    mockSupabase.order.mockResolvedValueOnce({
      data: [
        {
          id: 'log-1',
          workspace_id: 'workspace-1',
          user_id: 'user-1',
          action: 'member.added',
          resource_type: 'workspace',
          resource_id: '',
          metadata: {},
          hash: 'hash1',
          previous_hash: '',
          chain_hash: 'chain_hash1',
          created_at: new Date().toISOString(),
        },
      ],
      error: null,
    })

    mockSupabase.insert.mockResolvedValueOnce({ data: null, error: null })

    const exportData = await exportAuditLogs(
      'workspace-1',
      'user-1',
      '2024-01-01',
      '2024-01-31'
    )

    expect(exportData).toBeDefined()
    expect(exportData.exportHash).toBeDefined()
    expect(exportData.logs.length).toBeGreaterThan(0)
  })

  it('should verify audit export integrity', async () => {
    const exportData = {
      workspaceId: 'workspace-1',
      startDate: '2024-01-01',
      endDate: '2024-01-31',
      logs: [
        {
          id: 'log-1',
          workspaceId: 'workspace-1',
          userId: 'user-1',
          action: 'member.added',
          resourceType: 'workspace',
          resourceId: '',
          metadata: {},
          hash: 'hash1',
          previousHash: '',
          chainHash: 'chain_hash1',
          timestamp: new Date().toISOString(),
        },
      ],
      exportHash: 'export_hash',
      exportedAt: new Date().toISOString(),
      exportedBy: 'user-1',
    }

    const verification = await verifyAuditExport(exportData)

    expect(verification).toBeDefined()
    expect(verification.valid).toBeDefined()
  })
})

describe('PHASE 7: Shared Responsibilities', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should create shared responsibility', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        role: 'member',
        permissions: [],
      },
      error: null,
    })

    mockSupabase.insert.mockResolvedValueOnce({ data: null, error: null })
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        chain_hash: '',
      },
      error: null,
    })
    mockSupabase.insert.mockResolvedValueOnce({ data: null, error: null })

    const responsibility = await createSharedResponsibility(
      'workspace-1',
      'user-1',
      'Review Q4 Report',
      'Review and approve Q4 financial report',
      ['user-2', 'user-3'],
      {
        priority: 'high',
      }
    )

    expect(responsibility).toBeDefined()
    expect(responsibility.title).toBe('Review Q4 Report')
    expect(responsibility.priority).toBe('high')
  })

  it('should get shared responsibilities', async () => {
    mockSupabase.single.mockResolvedValueOnce({
      data: {
        role: 'member',
        permissions: [],
      },
      error: null,
    })

    mockSupabase.order.mockResolvedValueOnce({
      data: [
        {
          id: 'resp-1',
          workspace_id: 'workspace-1',
          title: 'Review Q4 Report',
          description: 'Review and approve',
          assigned_to: ['user-2'],
          status: 'pending',
          priority: 'high',
          created_at: new Date().toISOString(),
        },
      ],
      error: null,
    })

    const responsibilities = await getSharedResponsibilities(
      'workspace-1',
      'user-1',
      { status: 'pending' }
    )

    expect(responsibilities).toBeDefined()
    expect(responsibilities.length).toBeGreaterThan(0)
  })
})
