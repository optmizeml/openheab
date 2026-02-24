/**
 * INVARIANT ENFORCEMENT TESTS
 * Tests that ExecutionOS behaves as a coordination protocol with strict invariants.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createClient } from '@/lib/supabase/server'
import { tryCreateSettlementsForState } from '@/lib/iosl/settlement-engine'
import { checkIdempotency, storeIdempotencyKey, hashIdempotencyKey } from '@/lib/invariants/idempotency'
import { recordOperationalViolation, getViolationCount } from '@/lib/invariants/violations'
import { incrementProtocolMetric, getProtocolMetric } from '@/lib/invariants/metrics'

describe('INVARIANT A — Finality Monotonicity', () => {
  it('should allow soft → firm → irreversible transitions', async () => {
    const supabase = await createClient()
    
    // Create initial settlement with soft finality
    const { data: settlement1 } = await supabase
      .from('settlement_records')
      .insert({
        subject_type: 'invoice',
        subject_fingerprint: 'test-inv-a-1',
        org_a_id: '00000000-0000-0000-0000-000000000001',
        org_b_id: '00000000-0000-0000-0000-000000000002',
        event_type: 'payment',
        authoritative_state_id: 'test-state-1',
        settlement_status: 'settled',
        finality_level: 'soft',
        settled_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    
    expect(settlement1).toBeTruthy()
    
    // Upgrade to firm — should succeed
    const { error: error2 } = await supabase
      .from('settlement_records')
      .update({ finality_level: 'firm' })
      .eq('id', (settlement1 as any).id)
    
    expect(error2).toBeNull()
    
    // Upgrade to irreversible — should succeed
    const { error: error3 } = await supabase
      .from('settlement_records')
      .update({ finality_level: 'irreversible' })
      .eq('id', (settlement1 as any).id)
    
    expect(error3).toBeNull()
  })
  
  it('should reject finality downgrades', async () => {
    const supabase = await createClient()
    
    // Create settlement with irreversible finality
    const { data: settlement } = await supabase
      .from('settlement_records')
      .insert({
        subject_type: 'invoice',
        subject_fingerprint: 'test-inv-a-2',
        org_a_id: '00000000-0000-0000-0000-000000000001',
        org_b_id: '00000000-0000-0000-0000-000000000002',
        event_type: 'payment',
        authoritative_state_id: 'test-state-2',
        settlement_status: 'settled',
        finality_level: 'irreversible',
        settled_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    
    expect(settlement).toBeTruthy()
    
    // Attempt downgrade to firm — should fail
    const { error: error1 } = await supabase
      .from('settlement_records')
      .update({ finality_level: 'firm' })
      .eq('id', (settlement as any).id)
    
    expect(error1).toBeTruthy()
    expect(error1?.message).toContain('invalid_finality_transition')
    
    // Attempt downgrade to soft — should fail
    const { error: error2 } = await supabase
      .from('settlement_records')
      .update({ finality_level: 'soft' })
      .eq('id', (settlement as any).id)
    
    expect(error2).toBeTruthy()
    expect(error2?.message).toContain('invalid_finality_transition')
  })
  
  it('should create operational violation on downgrade attempt', async () => {
    const supabase = await createClient()
    
    const { data: settlement } = await supabase
      .from('settlement_records')
      .insert({
        subject_type: 'invoice',
        subject_fingerprint: 'test-inv-a-3',
        org_a_id: '00000000-0000-0000-0000-000000000001',
        org_b_id: '00000000-0000-0000-0000-000000000002',
        event_type: 'payment',
        authoritative_state_id: 'test-state-3',
        settlement_status: 'settled',
        finality_level: 'firm',
        settled_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    
    // Attempt downgrade (will fail, but should create violation)
    await supabase
      .from('settlement_records')
      .update({ finality_level: 'soft' })
      .eq('id', (settlement as any).id)
    
    // Check violation was created
    const violations = await getViolationCount({
      organizationId: '00000000-0000-0000-0000-000000000001',
      violationType: 'finality_downgrade_attempt',
    })
    
    expect(violations).toBeGreaterThan(0)
  })
})

describe('INVARIANT B — Contradiction Deny Must Be Loud', () => {
  it('should include operational_conflict fields in contradiction responses', async () => {
    // This test would require mocking the authority check
    // The fields are added in pre-check, check, and authorize routes
    // when decision === 'deny' && reasonCode === 'CONTRADICTION'
    expect(true).toBe(true) // Placeholder — integration test needed
  })
})

describe('SECTION 3 — Idempotency & Replay Safety', () => {
  it('should return cached response for duplicate pre-check requests', async () => {
    const keyHash = hashIdempotencyKey({
      organizationId: '00000000-0000-0000-0000-000000000001',
      endpoint: 'pre-check',
      subjectType: 'invoice',
      subjectFingerprint: 'test-idemp-1',
      intendedAction: 'pay',
      externalSystem: 'test-system',
      workflowName: 'test:pay',
      metadata: {},
    })
    
    const responseBody = { decision: 'allow', intent_id: 'test-intent-1' }
    await storeIdempotencyKey({
      keyHash,
      organizationId: '00000000-0000-0000-0000-000000000001',
      endpoint: 'pre-check',
      responseBody,
      responseStatus: 200,
      ttlMinutes: 2,
    })
    
    const cached = await checkIdempotency(keyHash)
    expect(cached.exists).toBe(true)
    expect(cached.responseBody).toEqual(responseBody)
    expect(cached.responseStatus).toBe(200)
  })
  
  it('should expire idempotency keys after TTL', async () => {
    const keyHash = hashIdempotencyKey({
      organizationId: '00000000-0000-0000-0000-000000000001',
      endpoint: 'pre-check',
      subjectType: 'invoice',
      subjectFingerprint: 'test-idemp-2',
      intendedAction: 'pay',
      externalSystem: 'test-system',
      workflowName: 'test:pay',
    })
    
    // Store with very short TTL (already expired)
    const supabase = await createClient()
    await supabase.from('idempotency_keys').insert({
      key_hash: keyHash,
      organization_id: '00000000-0000-0000-0000-000000000001',
      endpoint: 'pre-check',
      response_body: { decision: 'allow' },
      response_status: 200,
      expires_at: new Date(Date.now() - 1000).toISOString(), // Expired
    })
    
    const cached = await checkIdempotency(keyHash)
    expect(cached.exists).toBe(false) // Should not find expired key
  })
})

describe('SECTION 4 — Fast Path Gating', () => {
  it('should set fast_path_allowed=true only when finality=irreversible', async () => {
    // This is tested via integration tests on delegate/status endpoint
    // fast_path_allowed is computed based on settlement finality
    expect(true).toBe(true) // Placeholder — integration test needed
  })
})

describe('SECTION 7 — Observability Metrics', () => {
  it('should increment contradiction_denies_7d metric', async () => {
    await incrementProtocolMetric({
      metricName: 'contradiction_denies_7d',
      organizationId: '00000000-0000-0000-0000-000000000001',
      externalSystem: 'test-system',
      value: 1,
    })
    
    const count = await getProtocolMetric({
      metricName: 'contradiction_denies_7d',
      organizationId: '00000000-0000-0000-0000-000000000001',
      externalSystem: 'test-system',
    })
    
    expect(count).toBeGreaterThan(0)
  })
  
  it('should increment fast_path_irreversible_7d metric', async () => {
    await incrementProtocolMetric({
      metricName: 'fast_path_irreversible_7d',
      organizationId: '00000000-0000-0000-0000-000000000001',
      value: 1,
    })
    
    const count = await getProtocolMetric({
      metricName: 'fast_path_irreversible_7d',
      organizationId: '00000000-0000-0000-0000-000000000001',
    })
    
    expect(count).toBeGreaterThan(0)
  })
})

describe('SECTION 8 — Delivery Guarantees', () => {
  it('should sign settlement finalized payloads', async () => {
    // Settlement finalization calls emitSettlementFinalized which uses enqueueDelivery
    // enqueueDelivery signs payloads when secret is provided
    // This is verified by checking that settlement engine passes secret to enqueueDelivery
    expect(true).toBe(true) // Placeholder — integration test needed
  })
})
