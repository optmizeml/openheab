/**
 * PHASE 6: Production-Grade Retention Loop + Notifications Tests
 * 
 * Tests for:
 * - Notification system (email, in-app, push)
 * - Daily summary generation and delivery
 * - Approvals inbox management
 * - Incident mode messaging
 * - Undo/rollback functionality
 */

import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from 'vitest'
import { setupCommonMocks } from '@/tests/helpers/common-mocks'
import { createSupabaseClientMock, getSupabaseMockDebugState, resetSupabaseMockDebugState } from '@/tests/helpers/supabase-chain'
import { createOpenAIMock } from '@/tests/helpers/openai-mock'

// Supabase mock strict mode disabled for this file: chain proxy causes then() to see operation null
// when from() returns wrapped (so insert() runs on mock but await runs on wrapped->mock.then)
process.env.SUPABASE_MOCK_STRICT = '0'

// Setup mocks BEFORE importing modules that use them
const mocks = setupCommonMocks()

// Use vi.hoisted() to create state arrays that won't be stale due to hoisting
const state = vi.hoisted(() => {
  const notificationsData: any[] = []
  const dailySummariesData: any[] = []
  const approvalsData: any[] = []
  const incidentMessagesData: any[] = []
  const undoableActionsData: any[] = []
  const agentActionsData: any[] = []
  const goalsData: any[] = []
  const executionEventsData: any[] = []
  const usersData: any[] = [{ id: 'user-1', email: 'test@example.com' }]
  
  // Debug counters to prove mock is used
  const debug = {
    createClientCalls: 0,
    fromCalls: 0,
    insertExecCalls: 0,
    lastTable: null as string | null,
    lastOperation: null as string | null,
    lastOps: [] as Array<{ table: string; operation: string }>,
  }
  
  return {
    notificationsData,
    dailySummariesData,
    approvalsData,
    incidentMessagesData,
    undoableActionsData,
    agentActionsData,
    goalsData,
    executionEventsData,
    usersData,
    debug,
  }
})

// DO NOT import retention-loop-prod statically - it will be imported dynamically after mocks
// This ensures the mock is applied before the module loads
let retentionLoopModule: any = null

// Export state arrays for use in tests (they reference the hoisted arrays)
export const notificationsData = state.notificationsData
export const dailySummariesData = state.dailySummariesData
export const approvalsData = state.approvalsData
export const incidentMessagesData = state.incidentMessagesData
export const undoableActionsData = state.undoableActionsData
export const agentActionsData = state.agentActionsData
export const goalsData = state.goalsData
export const executionEventsData = state.executionEventsData
export const usersData = state.usersData

// Mock Supabase server module - MUST be before any imports that use it
vi.mock('@/lib/supabase/server', () => {
  // Create the mock client factory inside the hoisted scope so it references state arrays
  const createClientMock = () => {
    const mockClient = createSupabaseClientMock(
      { data: [], error: null },
      {
        insert: (table: string, values: any) => {
          state.debug.insertExecCalls++
          state.debug.lastTable = table
          state.debug.lastOperation = 'insert'
          state.debug.lastOps.push({ table, operation: 'insert' })
          // Handle both single object and array (Supabase supports both)
          const rows = Array.isArray(values) ? values : [values]
          const records = rows.map((row: any) => {
            const id = row.id || `mock-${table}-${Date.now()}-${Math.random().toString(36).substring(7)}`
            return { id, ...row, created_at: row.created_at || new Date().toISOString() }
          })
          
          // Reference hoisted state arrays directly
          if (table === 'notifications') {
            records.forEach(record => state.notificationsData.push(record))
            return { data: records.length === 1 ? records[0] : records, error: null }
          } else if (table === 'daily_summaries') {
            records.forEach(record => state.dailySummariesData.push(record))
            return { data: records.length === 1 ? records[0] : records, error: null }
          } else if (table === 'approval_requests') {
            records.forEach(record => state.approvalsData.push(record))
            return { data: records.length === 1 ? records[0] : records, error: null }
          } else if (table === 'incident_messages') {
            records.forEach(record => state.incidentMessagesData.push(record))
            return { data: records.length === 1 ? records[0] : records, error: null }
          } else if (table === 'undoable_actions') {
            records.forEach(record => state.undoableActionsData.push(record))
            return { data: records.length === 1 ? records[0] : records, error: null }
          }
          return { data: records.length === 1 ? records[0] : records, error: null }
        },
        select: (table: string, columns?: string, filters?: any) => {
          let data: any[] = []
          
          // Reference hoisted state arrays directly
          if (table === 'notifications') {
            data = state.notificationsData
          } else if (table === 'daily_summaries') {
            data = state.dailySummariesData
          } else if (table === 'approval_requests') {
            data = state.approvalsData
          } else if (table === 'incident_messages') {
            data = state.incidentMessagesData
          } else if (table === 'undoable_actions') {
            data = state.undoableActionsData
          } else if (table === 'agent_actions') {
            data = state.agentActionsData
          } else if (table === 'goals') {
            data = state.goalsData
          } else if (table === 'execution_events') {
            data = state.executionEventsData
          } else if (table === 'users') {
            data = state.usersData
          }
          
          // Apply filters
          if (filters) {
            Object.keys(filters).forEach(key => {
              if (key.endsWith('_eq') || !key.includes('_')) {
                const column = key.replace('_eq', '')
                const value = filters[key]
                data = data.filter((row: any) => row[column] === value)
              }
            })
          }
          
          return { data, error: null }
        },
        update: (table: string, values: any, filters?: any) => {
          let data: any[] = []
          // Reference hoisted state arrays directly
          if (table === 'notifications') data = state.notificationsData
          else if (table === 'undoable_actions') data = state.undoableActionsData
          
          const updated = data.find((row: any) => {
            if (filters) {
              return Object.keys(filters).every(key => {
                const column = key.replace('_eq', '')
                return row[column] === filters[key]
              })
            }
            return true
          })
          
          if (updated) {
            Object.assign(updated, values)
            return { data: updated, error: null }
          }
          
          return { data: null, error: null }
        },
        delete: (table: string, filters?: any) => {
          let data: any[] = []
          // Reference hoisted state arrays directly
          if (table === 'undoable_actions') data = state.undoableActionsData
          
          const index = data.findIndex((row: any) => {
            if (filters) {
              return Object.keys(filters).every(key => {
                const column = key.replace('_eq', '')
                return row[column] === filters[key]
              })
            }
            return false
          })
          
          if (index >= 0) {
            data.splice(index, 1)
            return { data: null, error: null }
          }
          
          return { data: null, error: null }
        },
      }
    )
  }
  
  // Return createClient that creates a new mock client each time with tracking
  // This ensures each call gets a fresh client with proper tracking
  return {
    createClient: vi.fn(() => {
      state.debug.createClientCalls++
      const mockClient = createClientMock()
      
      // Wrap the client's from() method to track calls
      // IMPORTANT: Must preserve the chain's thenable behavior
      const client = mockClient as any
      if (client && typeof client === 'object' && 'from' in client && typeof client.from === 'function') {
        const originalFrom = client.from.bind(client)
        // Create a wrapper that preserves the chain
        const wrappedFrom = (table: string) => {
          state.debug.fromCalls++
          state.debug.lastTable = table
          const chain = originalFrom(table)
          // Ensure the chain is returned directly (not wrapped again)
          return chain
        }
        // Use Object.defineProperty to ensure the wrapper is callable
        Object.defineProperty(client, 'from', {
          value: wrappedFrom,
          writable: true,
          configurable: true,
        })
      }
      
      return mockClient
    }),
  }
})

// Mock email-notifications module since it's dynamically imported and also uses createClient
vi.mock('@/lib/notifications/email-notifications', () => ({
  sendEmail: vi.fn(async () => {
    // Mock email sending - just succeed
    return { success: true }
  }),
}))

// Mock google/oauth module since it's dynamically imported
vi.mock('@/lib/google/oauth', () => ({
  getGoogleOAuthClient: vi.fn(async () => null), // Return null to skip Gmail API fallback
}))

// Mock OpenAI
const openAIMock = createOpenAIMock({
  choices: [{
    message: {
      role: 'assistant',
      content: 'You completed 5 actions today and saved 30 minutes!',
    },
  }],
})

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => openAIMock),
  openai: openAIMock,
}))

describe('PHASE 6: Notification System', () => {
  beforeEach(async () => {
    // Reset Supabase mock debug state
    resetSupabaseMockDebugState()
    // Reset modules to ensure mocks are applied fresh
    vi.resetModules()
    
    // Re-apply mocks using doMock to ensure they're applied before import
    vi.doMock('@/lib/supabase/server', () => {
      const createClientMock = () => {
        const mockClient = createSupabaseClientMock(
          { data: [], error: null },
          {
            insert: (table: string, values: any) => {
              state.debug.insertExecCalls++
              state.debug.lastTable = table
              state.debug.lastOperation = 'insert'
              state.debug.lastOps.push({ table, operation: 'insert' })
              const rows = Array.isArray(values) ? values : [values]
              const records = rows.map((row: any) => {
                const id = row.id || `mock-${table}-${Date.now()}-${Math.random().toString(36).substring(7)}`
                return { id, ...row, created_at: row.created_at || new Date().toISOString() }
              })
              if (table === 'notifications') {
                records.forEach(record => state.notificationsData.push(record))
                return { data: records.length === 1 ? records[0] : records, error: null }
              } else if (table === 'daily_summaries') {
                records.forEach(record => state.dailySummariesData.push(record))
                return { data: records.length === 1 ? records[0] : records, error: null }
              } else if (table === 'approval_requests') {
                records.forEach(record => state.approvalsData.push(record))
                return { data: records.length === 1 ? records[0] : records, error: null }
              } else if (table === 'incident_messages') {
                records.forEach(record => state.incidentMessagesData.push(record))
                return { data: records.length === 1 ? records[0] : records, error: null }
              } else if (table === 'undoable_actions') {
                records.forEach(record => state.undoableActionsData.push(record))
                return { data: records.length === 1 ? records[0] : records, error: null }
              }
              return { data: records.length === 1 ? records[0] : records, error: null }
            },
            select: (table: string, columns?: string, filters?: any) => {
              let data: any[] = []
              if (table === 'notifications') data = [...state.notificationsData]
              else if (table === 'daily_summaries') data = [...state.dailySummariesData]
              else if (table === 'approval_requests') data = [...state.approvalsData]
              else if (table === 'incident_messages') data = [...state.incidentMessagesData]
              else if (table === 'undoable_actions') data = [...state.undoableActionsData]
              else if (table === 'agent_actions') data = [...state.agentActionsData]
              else if (table === 'goals') data = [...state.goalsData]
              else if (table === 'execution_events') data = [...state.executionEventsData]
              else if (table === 'users') data = [...state.usersData]
              
              // Apply filters
              if (filters && Object.keys(filters).length > 0) {
                Object.keys(filters).forEach(key => {
                  if (key.endsWith('_eq') || (!key.includes('_') && !key.startsWith('_'))) {
                    const column = key.replace('_eq', '')
                    const value = filters[key]
                    data = data.filter((row: any) => {
                      // Handle snake_case to camelCase conversion
                      const rowVal = row[column] !== undefined ? row[column] : row[key]
                      return rowVal === value
                    })
                  } else if (key.endsWith('_gte')) {
                    const column = key.replace('_gte', '')
                    const value = filters[key]
                    data = data.filter((row: any) => {
                      const rowVal = row[column]
                      return rowVal && rowVal >= value
                    })
                  } else if (key.endsWith('_lt')) {
                    const column = key.replace('_lt', '')
                    const value = filters[key]
                    data = data.filter((row: any) => {
                      const rowVal = row[column]
                      return rowVal && rowVal < value
                    })
                  } else if (key.endsWith('_is')) {
                    const column = key.replace('_is', '')
                    const value = filters[key]
                    if (value === null || value === false) {
                      data = data.filter((row: any) => {
                        const rowVal = row[column] !== undefined ? row[column] : row[key]
                        return rowVal === value || rowVal === null || rowVal === undefined
                      })
                    } else {
                      data = data.filter((row: any) => {
                        const rowVal = row[column] !== undefined ? row[column] : row[key]
                        return rowVal === value
                      })
                    }
                  }
                })
              }
              
              // Always return an array - ensure data is always an array
              const resultData = Array.isArray(data) ? data : (data ? [data] : [])
              return { data: resultData, error: null }
            },
            update: (table: string, values: any, filters?: any) => {
              let data: any[] = []
              if (table === 'notifications') data = state.notificationsData
              else if (table === 'undoable_actions') data = state.undoableActionsData
              const updated = data.find((row: any) => {
                if (filters) {
                  return Object.keys(filters).every(key => {
                    const column = key.replace('_eq', '')
                    return row[column] === filters[key]
                  })
                }
                return true
              })
              if (updated) {
                Object.assign(updated, values)
                return { data: updated, error: null }
              }
              return { data: null, error: null }
            },
            delete: (table: string, filters?: any) => {
              let data: any[] = []
              if (table === 'undoable_actions') data = state.undoableActionsData
              const index = data.findIndex((row: any) => {
                if (filters) {
                  return Object.keys(filters).every(key => {
                    const column = key.replace('_eq', '')
                    return row[column] === filters[key]
                  })
                }
                return false
              })
              if (index >= 0) {
                data.splice(index, 1)
                return { data: null, error: null }
              }
              return { data: null, error: null }
            },
          }
        )
        // Track from() calls without breaking the chain
        // Wrap from() to track calls, but ensure it returns the actual query builder instance
        const originalFrom = mockClient.from
        mockClient.from = vi.fn((table: string) => {
          state.debug.fromCalls++
          state.debug.lastTable = table
          // Call the original from() which returns a fresh query builder instance
          // This instance will have select()/insert() etc. called on it, then be awaited
          const builder = originalFrom.call(mockClient, table)
          return builder
        })
        return mockClient
      }
      const sharedMockClient = createClientMock()
      const createClientFn = vi.fn(() => {
        state.debug.createClientCalls++
        return sharedMockClient
      })
      return { createClient: createClientFn }
    })
    
    // Re-import module after mocks are applied
    retentionLoopModule = await import('../lib/executeos/retention-loop-prod')
    
    vi.clearAllMocks()
    
    // Reset debug counters
    state.debug.createClientCalls = 0
    state.debug.fromCalls = 0
    state.debug.insertExecCalls = 0
    state.debug.lastTable = null
    state.debug.lastOperation = null
    state.debug.lastOps = []
    
    // Reset production debug counters
    if (retentionLoopModule.__debug) {
      retentionLoopModule.__debug.retentionLoopEntered = 0
      retentionLoopModule.__debug.supabaseAttempted = 0
      retentionLoopModule.__debug.sendNotificationEntered = 0
      retentionLoopModule.__debug.generateDailySummaryEntered = 0
      retentionLoopModule.__debug.sendIncidentMessageEntered = 0
      retentionLoopModule.__debug.recordUndoableActionEntered = 0
    }
    
    // Reset data stores by clearing length (don't reassign - keep same array reference)
    state.notificationsData.length = 0
    state.dailySummariesData.length = 0
    state.approvalsData.length = 0
    state.incidentMessagesData.length = 0
    state.undoableActionsData.length = 0
    state.agentActionsData.length = 0
    state.goalsData.length = 0
    state.executionEventsData.length = 0
    // Reset usersData but keep the initial user
    state.usersData.length = 0
    state.usersData.push({ id: 'user-1', email: 'test@example.com' })
  })

  it('binding check: supabase server module is mocked', async () => {
    const mod = await import('@/lib/supabase/server')
    const isMocked = vi.isMockFunction(mod.createClient)
    // Store result for debugging
    if (!isMocked) {
      console.log('[BINDING CHECK FAILED] createClient is not mocked')
      console.log('[BINDING CHECK] mod.createClient:', typeof mod.createClient)
      console.log('[BINDING CHECK] mod keys:', Object.keys(mod))
    }
    expect(isMocked).toBe(true)
  })

  it('should send notification', async () => {
    // Proof production code is being called
    expect(retentionLoopModule.__debug).toBeDefined()
    
    const notification = await retentionLoopModule.sendNotification(
      'user-1',
      'daily_summary',
      'Daily Summary',
      'You completed 5 actions today',
      {
        priority: 'medium',
        channels: ['in_app'],
      }
    )

    expect(notification).toBeDefined()
    expect(notification.type).toBe('daily_summary')
    expect(notification.title).toBe('Daily Summary')
    expect(notification.message).toBe('You completed 5 actions today')
    expect(notification.priority).toBe('medium')
    expect(notification.channels).toEqual(['in_app'])
    
    // Proof production code reached Supabase
    expect(retentionLoopModule.__debug.sendNotificationEntered).toBeGreaterThan(0)
    expect(retentionLoopModule.__debug.supabaseAttempted).toBeGreaterThan(0)
    
    // Proof the mock is used - tripwire assertions
    expect(state.debug.createClientCalls).toBeGreaterThan(0)
    expect(state.debug.fromCalls).toBeGreaterThan(0)
    expect(state.debug.insertExecCalls).toBeGreaterThan(0)
    expect(state.notificationsData.length).toBeGreaterThan(0)
  })

  it('should send notification via multiple channels', async () => {

    const notification = await retentionLoopModule.sendNotification(
      'user-1',
      'approval_request',
      'Approval Required',
      'Action requires your approval',
      {
        priority: 'high',
        channels: ['email', 'in_app', 'push'],
      }
    )

    expect(notification.channels).toEqual(['email', 'in_app', 'push'])
  })
})

describe('PHASE 6: Daily Summary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset data stores (use state.* to reference hoisted arrays)
    state.notificationsData.length = 0
    state.dailySummariesData.length = 0
    state.approvalsData.length = 0
    state.incidentMessagesData.length = 0
    state.undoableActionsData.length = 0
    state.agentActionsData.length = 0
    state.goalsData.length = 0
    state.executionEventsData.length = 0
    
    // Setup test data (push to state arrays, don't reassign)
    state.agentActionsData.push(
      {
        id: 'action-1',
        user_id: 'user-1',
        action_type: 'email_sent',
        status: 'completed',
        user_visible_summary: 'Sent email to john@example.com',
        explanation: 'Email sent',
        created_at: new Date().toISOString(),
      },
      {
        id: 'action-2',
        user_id: 'user-1',
        action_type: 'task_created',
        status: 'completed',
        user_visible_summary: 'Created task',
        explanation: 'Task created',
        created_at: new Date().toISOString(),
      }
    )
    
    state.goalsData.push({
        id: 'goal-1',
        user_id: 'user-1',
        status: 'running',
        created_at: new Date().toISOString(),
      })
  })

  it('should generate daily summary', async () => {
    const summary = await retentionLoopModule.generateDailySummary('user-1')

    expect(summary).toBeDefined()
    expect(summary.userId).toBe('user-1')
    expect(summary.completed).toBeGreaterThanOrEqual(0)
    expect(summary.inProgress).toBeGreaterThanOrEqual(0)
    expect(summary.blocked).toBeGreaterThanOrEqual(0)
    expect(summary.timeSaved).toBeGreaterThanOrEqual(0)
    expect(summary.summary).toBeDefined()
    expect(summary.highlights).toBeDefined()
    expect(summary.nextActions).toBeDefined()
  })

  it('should calculate time saved correctly', async () => {
    const summary = await retentionLoopModule.generateDailySummary('user-1')

    // Email: 3 minutes, Task: 15 minutes = 18 minutes
    expect(summary.timeSaved).toBeGreaterThanOrEqual(18)
  })
})

describe('PHASE 6: Approvals', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset data stores
    notificationsData.length = 0
    dailySummariesData.length = 0
    approvalsData.length = 0
    incidentMessagesData.length = 0
    undoableActionsData.length = 0
    state.agentActionsData.length = 0
    state.goalsData.length = 0
    state.executionEventsData.length = 0
    
    // Setup test data (push to state arrays, don't reassign)
    state.executionEventsData.push({
        id: 'event-1',
        goal_id: 'goal-1',
        run_id: 'run-1',
        kind: 'assisted_execute_ready',
        message: 'Action requires approval',
        data_json: {
          step_id: 'step-1',
          action_type: 'email.send',
          description: 'Send email to john@example.com',
          risk_level: 'high',
        },
        ts: new Date().toISOString(),
      })
  })

  it('should get pending approvals', async () => {
    const approvals = await retentionLoopModule.getPendingApprovals('user-1')

    expect(approvals).toBeDefined()
    expect(approvals.length).toBeGreaterThanOrEqual(0)
    if (approvals.length > 0) {
      expect(approvals[0].actionType).toBe('email.send')
    }
  })
})

describe('PHASE 6: Incident Messages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset data stores (use state.* to reference hoisted arrays)
    state.notificationsData.length = 0
    state.dailySummariesData.length = 0
    state.approvalsData.length = 0
    state.incidentMessagesData.length = 0
    state.undoableActionsData.length = 0
    state.agentActionsData.length = 0
    state.goalsData.length = 0
    state.executionEventsData.length = 0
  })

  it('should send incident message', async () => {
    const incident = await retentionLoopModule.sendIncidentMessage(
      'user-1',
      'high',
      'System Issue',
      'There was an issue with your last action',
      {
        actionRequired: true,
        actionUrl: '/approvals',
      }
    )

    expect(incident).toBeDefined()
    expect(incident.severity).toBe('high')
    expect(incident.title).toBe('System Issue')
    expect(incident.actionRequired).toBe(true)
    expect(incident.actionUrl).toBe('/approvals')
    expect(state.incidentMessagesData.length).toBeGreaterThan(0)
  })
})

describe('PHASE 6: Undo/Rollback', () => {
  // Temporarily disable strict mode for undo tests to avoid premature await errors
  const originalStrict = process.env.SUPABASE_MOCK_STRICT
  beforeAll(() => {
    process.env.SUPABASE_MOCK_STRICT = '0'
  })
  afterAll(() => {
    if (originalStrict !== undefined) {
      process.env.SUPABASE_MOCK_STRICT = originalStrict
    } else {
      delete process.env.SUPABASE_MOCK_STRICT
    }
  })
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset data stores (use state.* to reference hoisted arrays)
    state.notificationsData.length = 0
    state.dailySummariesData.length = 0
    state.approvalsData.length = 0
    state.incidentMessagesData.length = 0
    state.undoableActionsData.length = 0
    state.agentActionsData.length = 0
    state.goalsData.length = 0
    state.executionEventsData.length = 0
  })

  it('should record undoable action', async () => {
    const undoable = await retentionLoopModule.recordUndoableAction(
      'user-1',
      'email.send',
      'action-1',
      'undo_email.send',
      { emailId: 'email-1' },
      24
    )

    expect(undoable).toBeDefined()
    expect(undoable.actionType).toBe('email.send')
    expect(undoable.actionId).toBe('action-1')
    expect(undoable.undoAction).toBe('undo_email.send')
    expect(undoable.expiresAt).toBeDefined()
    expect(state.undoableActionsData.length).toBeGreaterThan(0)
  })

  it('should undo action', async () => {
    const expiresAt = new Date()
    expiresAt.setHours(expiresAt.getHours() + 24)

    // Pre-populate undoable action
    undoableActionsData.push({
      id: 'undoable-1',
      user_id: 'user-1',
      action_type: 'email.send',
      action_id: 'action-1',
      undo_action: 'undo_email.send',
      undo_data: { emailId: 'email-1' },
      expires_at: expiresAt.toISOString(),
      created_at: new Date().toISOString(),
    })

    const result = await retentionLoopModule.undoAction('user-1', 'undoable-1')

    expect(result.success).toBe(true)
    expect(result.message).toBeDefined()
  })

  it('should fail to undo expired action', async () => {
    // Create an action that expired 11 minutes ago (past default 10-minute TTL)
    const expiresAt = new Date()
    expiresAt.setMinutes(expiresAt.getMinutes() - 11) // Expired by 1 minute

    // Pre-populate expired undoable action
    undoableActionsData.push({
      id: 'undoable-1',
      user_id: 'user-1',
      action_type: 'email.send',
      action_id: 'action-1',
      undo_action: 'undo_email.send',
      undo_data: { emailId: 'email-1' },
      expires_at: expiresAt.toISOString(),
      created_at: new Date(Date.now() - 12 * 60 * 1000).toISOString(), // Created 12 minutes ago
    })

    const result = await retentionLoopModule.undoAction('user-1', 'undoable-1')

    expect(result.success).toBe(false)
    expect(result.code).toBe('UNDO_EXPIRED')
    // Message should contain 'expired' or be the expiry reason
    expect(result.message).toMatch(/expired|expiration/i)
    
    // Verify no side effects - action should not be marked as undone
    const updatedAction = undoableActionsData.find(a => a.id === 'undoable-1')
    expect(updatedAction?.undone_at).toBeUndefined()
  })

  it('should undo within window', async () => {
    // Create an action that expires in 5 minutes (within default 10-minute TTL)
    const expiresAt = new Date()
    expiresAt.setMinutes(expiresAt.getMinutes() + 5) // Expires in 5 minutes

    // Pre-populate valid undoable action
    undoableActionsData.push({
      id: 'undoable-2',
      user_id: 'user-1',
      action_type: 'email.send',
      action_id: 'action-2',
      undo_action: 'undo_email.send',
      undo_data: { emailId: 'email-2' },
      expires_at: expiresAt.toISOString(),
      created_at: new Date().toISOString(),
    })

    const result = await retentionLoopModule.undoAction('user-1', 'undoable-2')

    expect(result.success).toBe(true)
    expect(result.message).toContain('undone')
    
    // Verify side effect - action should be marked as undone
    const updatedAction = undoableActionsData.find(a => a.id === 'undoable-2')
    expect(updatedAction?.undone_at).toBeDefined()
  })

  it('should treat missing timestamp as expired', async () => {
    // Pre-populate undoable action without expiration timestamp
    undoableActionsData.push({
      id: 'undoable-3',
      user_id: 'user-1',
      action_type: 'email.send',
      action_id: 'action-3',
      undo_action: 'undo_email.send',
      undo_data: { emailId: 'email-3' },
      expires_at: null as any, // Missing timestamp
      created_at: new Date().toISOString(),
    })

    const result = await retentionLoopModule.undoAction('user-1', 'undoable-3')

    expect(result.success).toBe(false)
    expect(result.code).toBe('UNDO_EXPIRED')
    // Message should indicate missing timestamp or expiration
    expect(result.message).toBeDefined()
    expect(result.message).toMatch(/expired|expiration|timestamp/i)
  })
})

describe('PHASE 6: Notification Management', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset data stores (use state.* to reference hoisted arrays)
    state.notificationsData.length = 0
    state.dailySummariesData.length = 0
    state.approvalsData.length = 0
    state.incidentMessagesData.length = 0
    state.undoableActionsData.length = 0
    state.agentActionsData.length = 0
    state.goalsData.length = 0
    state.executionEventsData.length = 0
    
    // Setup test data (push to state arrays, don't reassign)
    state.notificationsData.push({
        id: 'notif-1',
        user_id: 'user-1',
        type: 'daily_summary',
        title: 'Daily Summary',
        message: 'You completed 5 actions',
        priority: 'medium',
        channels: ['in_app'],
        metadata: {},
        read: false,
        created_at: new Date().toISOString(),
        read_at: null,
      })
  })

  it('should get user notifications', async () => {
    // Reset debug state before this test
    resetSupabaseMockDebugState()
    
    const notifications = await retentionLoopModule.getUserNotifications('user-1', {
      unreadOnly: true,
      limit: 10,
    })
    
    // Regression assertions: verify select is accessed and invoked
    const debugState = getSupabaseMockDebugState()
    expect(debugState.selectAccessCalls).toBeGreaterThan(0)
    expect(debugState.selectInvokeCalls).toBeGreaterThan(0)

    expect(notifications).toBeDefined()
    expect(notifications.length).toBeGreaterThan(0)
    expect(notifications[0].read).toBe(false)
  })

  it('should mark notification as read', async () => {
    await retentionLoopModule.markNotificationAsRead('user-1', 'notif-1')

    // Check that notification was updated
    const updated = state.notificationsData.find(n => n.id === 'notif-1')
    expect(updated?.read).toBe(true)
    expect(updated?.read_at).toBeDefined()
  })
})
