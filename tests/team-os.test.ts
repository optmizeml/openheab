/**
 * Team OS Tests
 * 
 * Tests for PHASE 11 — TEAM OS (ENTERPRISE MOAT)
 * 
 * Tests for:
 * - Team management
 * - Shared responsibilities
 * - Approval chains
 * - Org memory
 * - Audit logs
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getOrCreateTeam,
  addTeamMember,
  createSharedResponsibility,
  createApprovalChain,
  requestApproval,
  processApproval,
  storeOrgMemory,
  retrieveOrgMemory,
  logAudit,
  exportAuditLogs,
  isApprovalRequired,
} from '@/lib/executeos/team-os'
// Mock Supabase - create mock inside factory to avoid hoisting issues
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  const mockSupabase: any = {
    from: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    update: vi.fn(() => queryChain),
    delete: vi.fn(() => queryChain),
    eq: vi.fn(() => queryChain),
    neq: vi.fn(() => queryChain),
    gt: vi.fn(() => queryChain),
    gte: vi.fn(() => queryChain),
    lt: vi.fn(() => queryChain),
    lte: vi.fn(() => queryChain),
    like: vi.fn(() => queryChain),
    ilike: vi.fn(() => queryChain),
    is: vi.fn(() => queryChain),
    in: vi.fn(() => queryChain),
    contains: vi.fn(() => queryChain),
    or: vi.fn(() => queryChain),
    and: vi.fn(() => queryChain),
    order: vi.fn(() => queryChain),
    limit: vi.fn(() => queryChain),
    range: vi.fn(() => queryChain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
  }
  
  return {
    createClient: vi.fn(async () => mockSupabase),
  }
})

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any

describe('Team OS', () => {
  const testOrgId = 'test-org-123'
  const testTeamId = 'test-team-123'
  const testUserId = 'test-user-123'

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
  })

  describe('Team Management', () => {
    it('should create team', async () => {
      queryChain.single.mockResolvedValueOnce({ data: null, error: null })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const team = await getOrCreateTeam(testOrgId, 'Test Team')

      expect(team.id).toBeDefined()
      expect(team.name).toBe('Test Team')
      expect(team.organizationId).toBe(testOrgId)
    })

    it('should get existing team', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testTeamId,
          name: 'Test Team',
          organization_id: testOrgId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        error: null,
      })

      const team = await getOrCreateTeam(testOrgId, 'Test Team')

      expect(team.id).toBe(testTeamId)
      expect(team.name).toBe('Test Team')
    })

    it('should add team member', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const member = await addTeamMember(testTeamId, testUserId, 'admin', ['execute', 'approve'])

      expect(member.id).toBeDefined()
      expect(member.teamId).toBe(testTeamId)
      expect(member.userId).toBe(testUserId)
      expect(member.role).toBe('admin')
      expect(member.permissions).toEqual(['execute', 'approve'])
    })
  })

  describe('Shared Responsibilities', () => {
    it('should create shared responsibility', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const responsibility = await createSharedResponsibility(
        testTeamId,
        testUserId,
        'Review Q4 Report',
        'Review and approve Q4 financial report',
        'high',
        new Date().toISOString()
      )

      expect(responsibility.id).toBeDefined()
      expect(responsibility.title).toBe('Review Q4 Report')
      expect(responsibility.status).toBe('pending')
      expect(responsibility.priority).toBe('high')
    })
  })

  describe('Approval Chains', () => {
    it('should create approval chain', async () => {
      const steps = [
        { order: 0, approverRole: 'admin', required: true },
        { order: 1, approverRole: 'owner', required: true },
      ]

      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const chain = await createApprovalChain(testTeamId, 'High Risk Approval', steps)

      expect(chain.id).toBeDefined()
      expect(chain.name).toBe('High Risk Approval')
      expect(chain.steps.length).toBe(2)
      expect(chain.enabled).toBe(true)
    })

    it('should request approval', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'chain-123',
          steps: JSON.stringify([
            { order: 0, approverRole: 'admin', required: true },
          ]),
        },
        error: null,
      })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const request = await requestApproval('chain-123', 'run-456', testUserId)

      expect(request.id).toBeDefined()
      expect(request.status).toBe('pending')
      expect(request.currentStep).toBe(0)
      expect(request.steps.length).toBe(1)
    })

    it('should process approval', async () => {
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'request-123',
          approval_chain_id: 'chain-123',
          run_id: 'run-456',
          requested_by: testUserId,
          current_step: 0,
          status: 'pending',
          steps: JSON.stringify([
            { stepOrder: 0, status: 'pending' },
          ]),
          created_at: new Date().toISOString(),
        },
        error: null,
      })
      mockSupabase.update.mockResolvedValueOnce({ data: [], error: null })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const updated = await processApproval('request-123', 'approver-123', true, 'Looks good')

      expect(updated.status).toBe('approved')
      expect(updated.steps[0].status).toBe('approved')
      expect(updated.steps[0].approvedBy).toBe('approver-123')
    })
  })

  describe('Org Memory', () => {
    it('should store org memory', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const memory = await storeOrgMemory(
        testOrgId,
        'sop',
        'Customer Onboarding SOP',
        'Step 1: Verify email...',
        testUserId,
        ['onboarding', 'customer']
      )

      expect(memory.id).toBeDefined()
      expect(memory.type).toBe('sop')
      expect(memory.title).toBe('Customer Onboarding SOP')
      expect(memory.tags).toEqual(['onboarding', 'customer'])
    })

    it('should retrieve org memory', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            id: 'memory-123',
            organization_id: testOrgId,
            type: 'sop',
            title: 'Customer Onboarding SOP',
            content: 'Step 1: Verify email...',
            tags: ['onboarding'],
            created_by: testUserId,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            usage_count: 0,
          },
        ],
        error: null,
      }).then(resolve))
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const memories = await retrieveOrgMemory(testOrgId, 'onboarding', 'sop')

      expect(memories.length).toBeGreaterThan(0)
      expect(memories[0].title).toContain('Onboarding')
    })
  })

  describe('Audit Logs', () => {
    it('should log audit event', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const audit = await logAudit({
        organizationId: testOrgId,
        userId: testUserId,
        action: 'team_member_added',
        resourceType: 'team_member',
        resourceId: 'member-123',
        details: { teamId: testTeamId, role: 'admin' },
      })

      expect(audit.id).toBeDefined()
      expect(audit.action).toBe('team_member_added')
      expect(audit.timestamp).toBeDefined()
    })

    it('should export audit logs', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            id: 'audit-123',
            organization_id: testOrgId,
            team_id: testTeamId,
            user_id: testUserId,
            action: 'team_member_added',
            resource_type: 'team_member',
            resource_id: 'member-123',
            details: JSON.stringify({ teamId: testTeamId }),
            timestamp: new Date().toISOString(),
          },
        ],
        error: null,
      }).then(resolve))

      const logs = await exportAuditLogs(testOrgId)

      expect(logs.length).toBeGreaterThan(0)
      expect(logs[0].action).toBe('team_member_added')
    })
  })

  describe('Approval Requirements', () => {
    it('should require approval for high risk actions', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          {
            id: 'chain-123',
            team_id: testTeamId,
            name: 'High Risk Approval',
            steps: JSON.stringify([]),
            enabled: true,
          },
        ],
        error: null,
      }).then(resolve))

      const result = await isApprovalRequired(testTeamId, 'send_email', 'high')

      expect(result.required).toBe(true)
      expect(result.approvalChainId).toBe('chain-123')
    })

    it('should not require approval for low risk actions', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [],
        error: null,
      }).then(resolve))

      const result = await isApprovalRequired(testTeamId, 'send_email', 'low')

      expect(result.required).toBe(false)
    })
  })
})
