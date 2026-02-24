/**
 * Resume Idempotency Test
 * 
 * PHASE 2: Ensure resume continues exactly from checkpoint
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  saveCheckpoint,
  getCheckpoint,
  resumeFromCheckpoint,
} from '../../lib/executeos/execution-checkpoint'

// Mock Supabase with full chain support
// Store runs in memory with their metadata
const mockRuns = new Map<string, { id: string; metadata: any }>()

vi.mock('@/lib/supabase/server', () => {
  let currentRunId: string | null = null
  
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => {
        // Return a chain that supports .eq() and resolves with update result
        const updateChain: any = {
          eq: vi.fn((column: string, value: string) => {
            if (column === 'id') {
              currentRunId = value
              const run = mockRuns.get(value) || { id: value, metadata: {} }
              // Update will be called with new metadata
              return {
                then: vi.fn((resolve: (value: any) => void) => {
                  // The update data will be passed to update(), but we need to track it
                  // For now, just resolve successfully
                  return Promise.resolve({ data: null, error: null }).then(resolve)
                }),
              }
            }
            return updateChain
          }),
        }
        return updateChain
      }),
      upsert: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn((column: string, value: string) => {
        if (column === 'id') {
          currentRunId = value
        }
        return chain
      }),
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
      single: vi.fn(() => {
        // Return the run with metadata if it exists
        const run = currentRunId ? mockRuns.get(currentRunId) : null
        return Promise.resolve({ 
          data: run || { id: currentRunId || '', metadata: {} }, 
          error: null 
        })
      }),
      maybeSingle: vi.fn(() => {
        const run = currentRunId ? mockRuns.get(currentRunId) : null
        return Promise.resolve({ 
          data: run || null, 
          error: null 
        })
      }),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  // Override update to actually store metadata
  const originalUpdate = queryChain.update
  queryChain.update = vi.fn((data: any) => {
    const updateChain: any = {
      eq: vi.fn((column: string, value: string) => {
        if (column === 'id' && data && data.metadata) {
          const run = mockRuns.get(value) || { id: value, metadata: {} }
          run.metadata = { ...run.metadata, ...data.metadata }
          mockRuns.set(value, run)
        }
        return {
          then: vi.fn((resolve: (value: any) => void) => {
            return Promise.resolve({ data: null, error: null }).then(resolve)
          }),
        }
      }),
    }
    return updateChain
  })
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

describe('Execution Checkpoint Resume', () => {
  beforeEach(() => {
    // Clear any test data
    mockRuns.clear()
  })

  describe('Checkpoint Save and Retrieve', () => {
    it('should save and retrieve checkpoint', async () => {
      const runId = 'test-run-123'
      const goalId = 'test-goal-123'
      const stepId = 'step-1'
      
      await saveCheckpoint(runId, goalId, stepId, 'completed', { result: 'success' }, [
        { type: 'id', value: 'msg_123', timestamp: new Date().toISOString(), description: 'Email sent' },
      ])
      
      const checkpoint = await getCheckpoint(runId, stepId)
      expect(checkpoint).toBeDefined()
      expect(checkpoint?.stepState).toBe('completed')
      expect(checkpoint?.stepResult).toEqual({ result: 'success' })
      expect(checkpoint?.proofAnchors?.length).toBe(1)
    })
  })

  describe('Resume from Checkpoint', () => {
    it('should resume completed step', async () => {
      const runId = 'test-run-456'
      const goalId = 'test-goal-456'
      const stepId = 'step-2'
      
      await saveCheckpoint(runId, goalId, stepId, 'completed', { result: 'done' })
      
      const resume = await resumeFromCheckpoint(runId, stepId)
      expect(resume.canResume).toBe(true)
      expect(resume.stepState).toBe('completed')
      expect(resume.stepResult).toEqual({ result: 'done' })
    })

    it('should resume failed step for retry', async () => {
      const runId = 'test-run-789'
      const goalId = 'test-goal-789'
      const stepId = 'step-3'
      
      await saveCheckpoint(runId, goalId, stepId, 'failed', undefined, undefined, 'Network error', 2)
      
      const resume = await resumeFromCheckpoint(runId, stepId)
      expect(resume.canResume).toBe(true)
      expect(resume.stepState).toBe('failed')
      expect(resume.error).toBe('Network error')
      expect(resume.retryCount).toBe(2)
    })

    it('should not resume if no checkpoint exists', async () => {
      const resume = await resumeFromCheckpoint('unknown-run', 'unknown-step')
      expect(resume.canResume).toBe(false)
    })
  })
})
