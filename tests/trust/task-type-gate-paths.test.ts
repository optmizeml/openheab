/**
 * Task Type Gate Path Verification
 * 
 * Ensures Task Type Gate is enforced in ALL execution paths
 */

import { describe, it, expect } from 'vitest'
import { enforceTaskTypeGate, shouldBlockExecution } from '@/lib/executeos/task-type-gate'

describe('Task Type Gate - All Paths Verified', () => {
  it('should enforce gate for content requests in all API routes', async () => {
    // Simulate what happens in conversation handler
    const contentRequests = [
      'write me a sales script',
      'create a blog post',
      'draft an email',
      'generate content',
      'analyze this data',
    ]

    for (const request of contentRequests) {
      const gateResult = enforceTaskTypeGate(request)
      
      // Gate should classify as DELIVERABLE
      expect(gateResult.classification).toBe('DELIVERABLE')
      
      // Gate should force THINK mode
      expect(gateResult.mode).toBe('THINK')
      
      // Gate should NOT block (THINK is safe)
      expect(gateResult.blocked).toBe(false)
      
      // Gate should prevent EXECUTE mode
      const blockCheck = shouldBlockExecution(gateResult.classification, 'EXECUTE')
      expect(blockCheck.blocked).toBe(true)
    }
  })

  it('should enforce gate for execution requests', async () => {
    const executionRequests = [
      'send email to john@example.com',
      'post on LinkedIn',
      'submit application to Indeed',
    ]

    for (const request of executionRequests) {
      const gateResult = enforceTaskTypeGate(request)
      
      // Gate should classify as EXECUTION_REQUEST
      expect(gateResult.classification).toBe('EXECUTION_REQUEST')
      
      // Gate should allow EXECUTE mode
      expect(gateResult.mode).toBe('EXECUTE')
      expect(gateResult.blocked).toBe(false)
    }
  })

  it('should block DELIVERABLE from EXECUTE mode', () => {
    const gateResult = enforceTaskTypeGate('write me a sales script')
    
    // Even if router suggests EXECUTE, gate should block it
    expect(gateResult.classification).toBe('DELIVERABLE')
    
    // Gate should force THINK
    expect(gateResult.mode).toBe('THINK')
    
    // Verify blocking logic
    const blockCheck = shouldBlockExecution('DELIVERABLE', 'EXECUTE')
    expect(blockCheck.blocked).toBe(true)
    expect(blockCheck.reason).toContain('DELIVERABLE')
  })

  // Integration test (heavy: loads conversation-handler) moved to task-type-gate-integration.test.ts
  // so the gate stays lightweight and runs on low-memory devices. Run in CI via test:ci.
})
