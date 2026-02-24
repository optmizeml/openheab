/**
 * V6 — Concurrency Limit Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createExecutionJobV6, markJobRunning, markJobCompleted } from '@/lib/execution/v6-job-queue'
import { createServiceClient } from '@/lib/supabase/service'

describe('V6 Concurrency Limits', () => {
  const service = createServiceClient()
  const testOrgId = 'test-org-id'
  const testUserId = 'test-user-id'
  const testSubjectHash = 'test-subject-hash'

  beforeEach(async () => {
    // Cleanup test jobs
    await service
      .from('execution_jobs_v6')
      .delete()
      .eq('organization_id', testOrgId)
      .catch(() => {})
  })

  it('should enforce concurrency limit per tier', async () => {
    // Free tier: 1 concurrent job
    const result1 = await createExecutionJobV6(testOrgId, testUserId, `${testSubjectHash}-1`)
    expect(result1.queued).toBe(true)

    // Second job should be blocked (free tier limit = 1)
    const result2 = await createExecutionJobV6(testOrgId, testUserId, `${testSubjectHash}-2`)
    expect(result2.queued).toBe(false)
    expect(result2.reason).toContain('Concurrency limit')

    // Complete first job
    await markJobCompleted(result1.job_id)

    // Now second job should be allowed
    const result3 = await createExecutionJobV6(testOrgId, testUserId, `${testSubjectHash}-2`)
    expect(result3.queued).toBe(true)
  })

  it('should enforce only 1 running job per subject_hash', async () => {
    const subjectHash = 'unique-subject-hash'
    
    const result1 = await createExecutionJobV6(testOrgId, testUserId, subjectHash)
    expect(result1.queued).toBe(true)
    
    await markJobRunning(result1.job_id)

    // Second job with same subject_hash should be blocked
    const result2 = await createExecutionJobV6(testOrgId, testUserId, subjectHash)
    expect(result2.queued).toBe(false)
    expect(result2.reason).toContain('already has running job')
  })
})
