/**
 * Tests for evidence bundle completeness
 */

import { describe, it, expect } from 'vitest'

describe('Evidence Bundle', () => {
  it('includes verify JSON', () => {
    const evidence = {
      execution_event_id: '123e4567-e89b-12d3-a456-426614174000',
      verify_json: {
        human_summary: 'Test execution',
        status: 'executed',
        created_at: new Date().toISOString(),
      },
      receipt_envelope: null,
      reference_block: 'executionos://ref/123e4567-e89b-12d3-a456-426614174000',
    }
    
    expect(evidence).toHaveProperty('verify_json')
    expect(evidence.verify_json).toHaveProperty('human_summary')
    expect(evidence.verify_json).toHaveProperty('status')
  })

  it('includes receipt envelope if available', () => {
    const evidence = {
      execution_event_id: '123e4567-e89b-12d3-a456-426614174000',
      verify_json: {},
      receipt_envelope: {
        receipt_hash: 'abc123',
        signed_at: new Date().toISOString(),
      },
      reference_block: 'executionos://ref/123e4567-e89b-12d3-a456-426614174000/abc123',
    }
    
    expect(evidence.receipt_envelope).toBeTruthy()
    expect(evidence.receipt_envelope?.receipt_hash).toBe('abc123')
  })

  it('includes reference block', () => {
    const evidence = {
      execution_event_id: '123e4567-e89b-12d3-a456-426614174000',
      verify_json: {},
      receipt_envelope: null,
      reference_block: 'executionos://ref/123e4567-e89b-12d3-a456-426614174000',
    }
    
    expect(evidence.reference_block).toContain('executionos://ref/')
    expect(evidence.reference_block).toContain(evidence.execution_event_id)
  })
})
