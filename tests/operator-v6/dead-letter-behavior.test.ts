/**
 * V6 — Dead Letter Behavior Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { markJobFailed } from '@/lib/execution/v6-job-queue'
import { createServiceClient } from '@/lib/supabase/service'

describe('V6 Dead Letter Behavior', () => {
  const service = createServiceClient()
  const testOrgId = 'test-org-id'
  const testUserId = 'test-user-id'
  const testSubjectHash = 'test-subject-hash'

  beforeEach(async () => {
    await service
      .from('execution_jobs_v6')
      .delete()
      .eq('organization_id', testOrgId)
      .catch(() => {})
    await service
      .from('execution_dead_letters')
      .delete()
      .eq('organization_id', testOrgId)
      .catch(() => {})
  })

  it('should move job to dead_letter after 3 failed attempts', async () => {
    // Create job
    const { data: job } = await service
      .from('execution_jobs_v6')
      .insert({
        organization_id: testOrgId,
        subject_hash: testSubjectHash,
        status: 'queued',
        attempt_count: 0,
      })
      .select('id')
      .single()

    const jobId = (job as { id: string }).id

    // Fail 3 times
    await markJobFailed(jobId, 'TEST_ERROR', 'Test error message')
    await markJobFailed(jobId, 'TEST_ERROR', 'Test error message')
    await markJobFailed(jobId, 'TEST_ERROR', 'Test error message')

    // Check job is in dead_letter status
    const { data: updatedJob } = await service
      .from('execution_jobs_v6')
      .select('status, attempt_count')
      .eq('id', jobId)
      .single()

    expect((updatedJob as { status: string; attempt_count: number }).status).toBe('dead_letter')
    expect((updatedJob as { status: string; attempt_count: number }).attempt_count).toBeGreaterThan(3)

    // Check dead_letter table has entry
    const { data: deadLetter } = await service
      .from('execution_dead_letters')
      .select('*')
      .eq('execution_job_id', jobId)
      .single()

    expect(deadLetter).toBeTruthy()
    expect((deadLetter as { attempt_count: number }).attempt_count).toBeGreaterThan(3)
  })
})
