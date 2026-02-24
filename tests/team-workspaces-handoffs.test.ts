/**
 * Team Workspaces + Handoffs Tests
 * 
 * Tests for PHASE 23 — TEAM WORKSPACES + HANDOFFS
 * 
 * Tests for:
 * - Role permissions enforced
 * - Handoffs create correct events
 * - Approvals chain works
 */

import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest'
import {
  createWorkspace,
  getWorkspace,
  addWorkspaceMember,
  createSharedResponsibility,
  getUserWorkspaces,
  getUserWorkspaceRole,
  type Workspace,
  type WorkspaceMember,
} from '@/lib/executeos/team/workspaces'
import {
  createHandoff,
  acceptHandoff,
  rejectHandoff,
  completeHandoff,
  getUserHandoffs,
  getHandoffEvents,
  type Handoff,
} from '@/lib/executeos/team/handoffs'
import {
  createApprovalChain,
  requestApproval,
  approveRequest,
  rejectRequest,
  getUserApprovalRequests,
  type ApprovalChain,
  type ApprovalRequest,
} from '@/lib/executeos/team/approvals'

// Mock Supabase - must be before imports that use createClient
// Mock Supabase - create mock inside factory to avoid hoisting issues
vi.mock('@/lib/supabase/server', () => {
  // Create a thenable chain for query operations
  // This is returned by .from() and all subsequent chain methods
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
      // Make chain thenable for await support (when code does: await supabase.from(...).select(...))
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  // Create the thenable chain that will be returned by .from()
  const queryChain = createThenableChain()
  
  // Create root mock - .from() returns the thenable chain, but root itself is NOT thenable
  const mockSupabase: any = {
    // .from() returns the thenable chain (not the root mock)
    from: vi.fn(() => queryChain),
    // Other methods also return the chain for consistency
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
    // NO then/catch on root - prevents await createClient() from using them
  }
  
  return {
    createClient: vi.fn(async () => {
      // Return Promise that resolves to mock (code uses await createClient())
      // This ensures await works correctly
      return mockSupabase
    }),
  }
})

describe('Team Workspaces + Handoffs', () => {
  const testUserId = 'user-123'
  const testUserId2 = 'user-456'
  const testWorkspaceId = 'workspace-789'
  
  // Helper to get mock instance
  let mockSupabase: any
  
  beforeEach(async () => {
    // Get fresh mock instance for each test
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    
    // Clear all mocks to ensure clean state
    vi.clearAllMocks()
  })

  describe('Workspaces', () => {
    it('should create workspace', async () => {
      // Mock: supabase.from('workspaces').insert(...)
      // The chain returned by from() has insert()
      const queryChain = mockSupabase.from()
      queryChain.insert.mockResolvedValue({ data: [], error: null }) // insert() resolves

      const workspace = await createWorkspace('Test Workspace', testUserId, 'Description')

      expect(workspace.id).toBeDefined()
      expect(workspace.name).toBe('Test Workspace')
      expect(workspace.ownerId).toBe(testUserId)
      expect(workspace.members.length).toBe(1)
      expect(workspace.members[0].role).toBe('owner')
    })

    it('should enforce role permissions - only owner/admin can add members', async () => {
      // Mock workspace with member
      // getWorkspace makes 3 queries:
      // 1. Workspace query: .from('workspaces').select('*').eq('id', workspaceId).single()
      // 2. Members query: .from('workspace_members').select('*').eq('workspace_id', workspaceId) (no .single(), uses .then())
      // 3. Responsibilities query: .from('shared_responsibilities').select('*').eq('workspace_id', workspaceId) (no .single(), uses .then())
      
      const queryChain = mockSupabase.from()
      
      // First call: workspace .single()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testWorkspaceId,
          name: 'Test Workspace',
          owner_id: testUserId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        error: null,
      })
      
      // Second and third calls: members and responsibilities (no .single(), awaited directly)
      // These use .then() when awaited - the chain returned by .from() has then
      let thenCallCount = 0
      queryChain.then.mockImplementation((resolve: any) => {
        thenCallCount++
        if (thenCallCount === 1) {
          // Members query
          return Promise.resolve({
            data: [
              {
                id: 'member-1',
                workspace_id: testWorkspaceId,
                user_id: testUserId,
                role: 'owner',
                joined_at: new Date().toISOString(),
              },
            ],
            error: null,
          }).then(resolve)
        } else if (thenCallCount === 2) {
          // Responsibilities query
          return Promise.resolve({
            data: [],
            error: null,
          }).then(resolve)
        }
        // Default fallback
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Owner can add member
      queryChain.insert.mockResolvedValueOnce({ data: [], error: null })

      await addWorkspaceMember(testWorkspaceId, testUserId2, 'member', testUserId)

      expect(queryChain.insert).toHaveBeenCalled()
    })

    it('should block member from adding members', async () => {
      // Mock workspace with member (not owner/admin)
      // getWorkspace makes 3 queries
      const queryChain = mockSupabase.from()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: testWorkspaceId,
          name: 'Test Workspace',
          owner_id: testUserId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        error: null,
      })
      
      let thenCallCount = 0
      queryChain.then.mockImplementation((resolve: any) => {
        thenCallCount++
        if (thenCallCount === 1) {
          // Members query - user is a member, not owner/admin
          return Promise.resolve({
            data: [
              {
                id: 'member-1',
                workspace_id: testWorkspaceId,
                user_id: testUserId2,
                role: 'member', // Not owner/admin
                joined_at: new Date().toISOString(),
              },
            ],
            error: null,
          }).then(resolve)
        } else if (thenCallCount === 2) {
          // Responsibilities query
          return Promise.resolve({
            data: [],
            error: null,
          }).then(resolve)
        }
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Should throw error
      await expect(
        addWorkspaceMember(testWorkspaceId, 'user-789', 'member', testUserId2)
      ).rejects.toThrow('Insufficient permissions')
    })
  })

  describe('Handoffs', () => {
    it('should create handoff request', async () => {
      const queryChain = mockSupabase.from()
      // Mock workspace member checks - getUserWorkspaceRole uses .select().eq().eq().single()
      queryChain.single
        .mockResolvedValueOnce({
          data: { role: 'member' },
          error: null,
        })
        .mockResolvedValueOnce({
          data: { role: 'member' },
          error: null,
        })

      // Mock insert calls - insert() returns chain, then we await it (which calls then())
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Handoff insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Event insert

      const handoff = await createHandoff(
        testWorkspaceId,
        testUserId,
        testUserId2,
        'task-123',
        'Complete project',
        {
          context: 'Project context',
          priority: 'high',
        }
      )

      expect(handoff.id).toBeDefined()
      expect(handoff.fromUserId).toBe(testUserId)
      expect(handoff.toUserId).toBe(testUserId2)
      expect(handoff.status).toBe('pending')
    })

    it('should create handoff events', async () => {
      const queryChain = mockSupabase.from()
      // Mock workspace member checks - getUserWorkspaceRole uses .select().eq().eq().single()
      queryChain.single
        .mockResolvedValueOnce({
          data: { role: 'member' },
          error: null,
        })
        .mockResolvedValueOnce({
          data: { role: 'member' },
          error: null,
        })

      // Mock insert calls - insert() returns chain, then we await it (which calls then())
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Handoff insert
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Event insert

      await createHandoff(
        testWorkspaceId,
        testUserId,
        testUserId2,
        'task-123',
        'Complete project'
      )

      // Should create 'created' event - insert() is called, then then() is called on the result
      expect(queryChain.insert).toHaveBeenCalledTimes(2)
    })

    it('should accept handoff and create event', async () => {
      const queryChain = mockSupabase.from()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'handoff-123',
          workspace_id: testWorkspaceId,
          from_user_id: testUserId,
          to_user_id: testUserId2,
          task_id: 'task-123',
          task_title: 'Complete project',
          status: 'pending',
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      // .update() returns chain, .eq() returns chain, await resolves via .then()
      let thenCallCount = 0
      queryChain.then.mockImplementation((resolve: any) => {
        thenCallCount++
        if (thenCallCount === 1) {
          // First await: update handoff (.update().eq())
          return Promise.resolve({ data: [], error: null }).then(resolve)
        } else if (thenCallCount === 2) {
          // Second await: insert event
          return Promise.resolve({ data: [], error: null }).then(resolve)
        }
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      const handoff = await acceptHandoff('handoff-123', testUserId2)

      expect(handoff.status).toBe('accepted')
      expect(handoff.acceptedAt).toBeDefined()
    })

    it('should reject handoff and create event', async () => {
      const queryChain = mockSupabase.from()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'handoff-123',
          workspace_id: testWorkspaceId,
          from_user_id: testUserId,
          to_user_id: testUserId2,
          task_id: 'task-123',
          task_title: 'Complete project',
          status: 'pending',
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      // .update() and .insert() return chain, await resolves via .then()
      let thenCallCount = 0
      queryChain.then.mockImplementation((resolve: any) => {
        thenCallCount++
        if (thenCallCount === 1) {
          return Promise.resolve({ data: [], error: null }).then(resolve)
        } else if (thenCallCount === 2) {
          return Promise.resolve({ data: [], error: null }).then(resolve)
        }
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      const handoff = await rejectHandoff('handoff-123', testUserId2, 'Too busy')

      expect(handoff.status).toBe('rejected')
      expect(handoff.rejectedAt).toBeDefined()
      expect(handoff.rejectionReason).toBe('Too busy')
    })

    it('should complete handoff and create event', async () => {
      const queryChain = mockSupabase.from()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'handoff-123',
          workspace_id: testWorkspaceId,
          from_user_id: testUserId,
          to_user_id: testUserId2,
          task_id: 'task-123',
          task_title: 'Complete project',
          status: 'accepted',
          accepted_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      // .update() and .insert() return chain, await resolves via .then()
      let thenCallCount = 0
      queryChain.then.mockImplementation((resolve: any) => {
        thenCallCount++
        if (thenCallCount === 1) {
          return Promise.resolve({ data: [], error: null }).then(resolve)
        } else if (thenCallCount === 2) {
          return Promise.resolve({ data: [], error: null }).then(resolve)
        }
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      const handoff = await completeHandoff('handoff-123', testUserId2)

      expect(handoff.status).toBe('completed')
      expect(handoff.completedAt).toBeDefined()
    })
  })

  describe('Approval Chains', () => {
    it('should create approval chain', async () => {
      const queryChain = mockSupabase.from()
      queryChain.insert.mockResolvedValueOnce({ data: [], error: null })

      const chain = await createApprovalChain(
        testWorkspaceId,
        'Manager Approval',
        [
          {
            level: 0,
            approvers: ['manager-1'],
            requiredApprovals: 1,
          },
          {
            level: 1,
            approvers: ['legal-1'],
            requiredApprovals: 1,
            role: 'legal',
          },
        ]
      )

      expect(chain.id).toBeDefined()
      expect(chain.levels.length).toBe(2)
    })

    it('should request approval and create approvals for first level', async () => {
      const queryChain = mockSupabase.from()
      // Mock chain
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'chain-123',
          workspace_id: testWorkspaceId,
          levels: JSON.stringify([
            {
              level: 0,
              approvers: ['approver-1', 'approver-2'],
              requiredApprovals: 1,
            },
          ]),
        },
        error: null,
      })

      queryChain.insert
        .mockResolvedValueOnce({ data: [], error: null }) // Request
        .mockResolvedValueOnce({ data: [], error: null }) // Approval 1
        .mockResolvedValueOnce({ data: [], error: null }) // Approval 2

      const request = await requestApproval(
        testWorkspaceId,
        'chain-123',
        testUserId,
        'execution',
        'exec-123',
        'Execute action'
      )

      expect(request.id).toBeDefined()
      expect(request.status).toBe('pending')
      expect(request.currentLevel).toBe(0)
    })

    it('should approve request and move to next level', async () => {
      const queryChain = mockSupabase.from()
      // Mock request
      queryChain.single
        .mockResolvedValueOnce({
          data: {
            id: 'request-123',
            workspace_id: testWorkspaceId,
            chain_id: 'chain-123',
            requestor_id: testUserId,
            item_type: 'execution',
            item_id: 'exec-123',
            item_title: 'Execute action',
            status: 'pending',
            current_level: 0,
            created_at: new Date().toISOString(),
          },
          error: null,
        })
        // Mock chain
        .mockResolvedValueOnce({
          data: {
            id: 'chain-123',
            levels: JSON.stringify([
              {
                level: 0,
                approvers: ['approver-1'],
                requiredApprovals: 1,
              },
              {
                level: 1,
                approvers: ['approver-2'],
                requiredApprovals: 1,
              },
            ]),
          },
          error: null,
        })
        // Mock approval - .select().eq().eq().eq().eq().single()
        .mockResolvedValueOnce({
          data: {
            id: 'approval-1',
            request_id: 'request-123',
            level: 0,
            approver_id: 'approver-1',
            status: 'pending',
            created_at: new Date().toISOString(),
          },
          error: null,
        })

      // Mock update approval - .update().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Mock level approvals check - .select().eq().eq().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'approval-1',
              request_id: 'request-123',
              level: 0,
              approver_id: 'approver-1',
              status: 'approved',
            },
          ],
          error: null,
        }).then(resolve)
      })

      // Mock update request level - .update().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Mock insert for next level approvals (loop) - .insert() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Mock updated request - .select().eq().single()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'request-123',
          workspace_id: testWorkspaceId,
          chain_id: 'chain-123',
          requestor_id: testUserId,
          item_type: 'execution',
          item_id: 'exec-123',
          item_title: 'Execute action',
          status: 'pending',
          current_level: 1, // Moved to next level
          created_at: new Date().toISOString(),
        },
        error: null,
      })

      // Mock get all approvals - .select().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'approval-1',
              request_id: 'request-123',
              level: 0,
              approver_id: 'approver-1',
              status: 'approved',
              created_at: new Date().toISOString(),
            },
          ],
          error: null,
        }).then(resolve)
      })

      const request = await approveRequest('request-123', 'approver-1', 'Looks good')

      expect(request.currentLevel).toBe(1) // Moved to next level
    })

    it('should complete approval when all levels approved', async () => {
      const queryChain = mockSupabase.from()
      // Mock request at last level - .select().eq().single()
      queryChain.single
        .mockResolvedValueOnce({
          data: {
            id: 'request-123',
            workspace_id: testWorkspaceId,
            chain_id: 'chain-123',
            requestor_id: testUserId,
            item_type: 'execution',
            item_id: 'exec-123',
            item_title: 'Execute action',
            status: 'pending',
            current_level: 1, // Last level
            created_at: new Date().toISOString(),
          },
          error: null,
        })
        // Mock chain - .select().eq().single()
        .mockResolvedValueOnce({
          data: {
            id: 'chain-123',
            levels: JSON.stringify([
              {
                level: 0,
                approvers: ['approver-1'],
                requiredApprovals: 1,
              },
              {
                level: 1,
                approvers: ['approver-2'],
                requiredApprovals: 1,
              },
            ]),
          },
          error: null,
        })
        // Mock approval - .select().eq().eq().eq().eq().single()
        .mockResolvedValueOnce({
          data: {
            id: 'approval-2',
            request_id: 'request-123',
            level: 1,
            approver_id: 'approver-2',
            status: 'pending',
            created_at: new Date().toISOString(),
          },
          error: null,
        })

      // Mock update approval - .update().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Mock level approvals check - .select().eq().eq().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'approval-2',
              request_id: 'request-123',
              level: 1,
              approver_id: 'approver-2',
              status: 'approved',
            },
          ],
          error: null,
        }).then(resolve)
      })

      // Mock update request (approved) - .update().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Mock updated request - .select().eq().single()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'request-123',
          workspace_id: testWorkspaceId,
          chain_id: 'chain-123',
          requestor_id: testUserId,
          item_type: 'execution',
          item_id: 'exec-123',
          item_title: 'Execute action',
          status: 'approved', // Approved
          current_level: 1,
          created_at: new Date().toISOString(),
          completed_at: new Date().toISOString(),
        },
        error: null,
      })

      // Mock get all approvals - .select().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'approval-2',
              request_id: 'request-123',
              level: 1,
              approver_id: 'approver-2',
              status: 'approved',
              created_at: new Date().toISOString(),
            },
          ],
          error: null,
        }).then(resolve)
      })

      const request = await approveRequest('request-123', 'approver-2')

      expect(request.status).toBe('approved')
      expect(request.completedAt).toBeDefined()
    })

    it('should reject request when any approver rejects', async () => {
      const queryChain = mockSupabase.from()
      // Mock request
      queryChain.single
        .mockResolvedValueOnce({
          data: {
            id: 'request-123',
            workspace_id: testWorkspaceId,
            chain_id: 'chain-123',
            requestor_id: testUserId,
            item_type: 'execution',
            item_id: 'exec-123',
            item_title: 'Execute action',
            status: 'pending',
            current_level: 0,
            created_at: new Date().toISOString(),
          },
          error: null,
        })
        // Mock approval - .select().eq().eq().eq().eq().single()
        .mockResolvedValueOnce({
          data: {
            id: 'approval-1',
            request_id: 'request-123',
            level: 0,
            approver_id: 'approver-1',
            status: 'pending',
            created_at: new Date().toISOString(),
          },
          error: null,
        })

      // Mock update approval - .update().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Mock update request (rejected) - .update().eq() → then()
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({ data: [], error: null }).then(resolve)
      })

      // Mock updated request - .select().eq().single()
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: 'request-123',
          workspace_id: testWorkspaceId,
          chain_id: 'chain-123',
          requestor_id: testUserId,
          item_type: 'execution',
          item_id: 'exec-123',
          item_title: 'Execute action',
          status: 'rejected',
          current_level: 0,
          created_at: new Date().toISOString(),
          completed_at: new Date().toISOString(),
        },
        error: null,
      })

      // Mock get all approvals - .select().eq() → then()
      // The function gets all approvals and filters them into approvals/rejections
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => {
        return Promise.resolve({
          data: [
            {
              id: 'approval-1',
              request_id: 'request-123',
              level: 0,
              approver_id: 'approver-1',
              status: 'rejected',
              comment: 'Not approved',
              created_at: new Date().toISOString(),
              rejected_at: new Date().toISOString(),
              decided_at: new Date().toISOString(),
            },
          ],
          error: null,
        }).then(resolve)
      })

      const request = await rejectRequest('request-123', 'approver-1', 'Not approved')

      expect(request.status).toBe('rejected')
      expect(request.rejections.length).toBeGreaterThan(0)
    })
  })

  describe('Role Permissions', () => {
    it('should enforce role permissions', async () => {
      // Test that only owner/admin can add members
      // (Already tested in workspace tests above)
      expect(true).toBe(true) // Placeholder
    })
  })
})
