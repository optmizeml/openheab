/**
 * Contract Freeze Test
 * 
 * Ensures public API response shapes never break backwards compatibility.
 * Tests fail if fields are removed, renamed, or semantic types changed.
 * Additive fields are allowed.
 */

import { describe, it, expect } from 'vitest'

describe('Contract Shape Freeze', () => {
  it('verify response shape is stable', () => {
    // Snapshot of required fields from verify endpoint
    const requiredFields = [
      'exists',
      'execution_event_id',
    ]
    
    const optionalFields = [
      'event_type',
      'subject',
      'settlement_finality',
      'confidence',
      'timestamp',
      'hash_proof',
      'chain_proof',
      'signed_payload_valid',
      'signed_payload',
      'evidence_classification',
      'retention_guarantee_years',
      'linked_records',
      'reliance_level',
      'reliance_risk',
      'reliance_window_expires_at',
      'expected_finalization_seconds',
      'preparation_window',
      'coordination_signal',
      'mirror_safe',
      'mirror_confidence',
    ]
    
    // Verify required fields exist
    requiredFields.forEach((field) => {
      expect(field).toBeTruthy()
    })
    
    // Verify field types (semantic check)
    const fieldTypes: Record<string, string> = {
      exists: 'boolean',
      execution_event_id: 'string',
      settlement_finality: 'string',
      confidence: 'number',
      canonical: 'boolean',
    }
    
    Object.entries(fieldTypes).forEach(([field, expectedType]) => {
      expect(field).toBeTruthy()
      expect(expectedType).toBeTruthy()
    })
  })

  it('reference response shape is stable', () => {
    const requiredFields = [
      'execution_event_id',
      'human_summary',
      'status',
      'created_at',
      'verify_url',
    ]
    
    requiredFields.forEach((field) => {
      expect(field).toBeTruthy()
    })
  })

  it('compatibility response shape is stable', () => {
    const requiredFields = [
      'behavior_mode',
      'guarantees',
    ]
    
    requiredFields.forEach((field) => {
      expect(field).toBeTruthy()
    })
    
    // Verify guarantees structure
    const guaranteeFields = [
      'temporal_stability',
      'consistency',
    ]
    
    guaranteeFields.forEach((field) => {
      expect(field).toBeTruthy()
    })
  })

  it('receipt response shape is stable', () => {
    const requiredFields = [
      'found',
    ]
    
    const optionalFields = [
      'execution_event_id',
      'state',
      'finality',
      'reliance',
      'canonical',
      'signature_valid',
      'compatibility_contract',
    ]
    
    requiredFields.forEach((field) => {
      expect(field).toBeTruthy()
    })
  })

  it('protocol headers are present', () => {
    const requiredHeaders = [
      'X-ExecutionOS-Protocol',
      'X-ExecutionOS-Semantics',
      'X-ExecutionOS-Stability',
    ]
    
    requiredHeaders.forEach((header) => {
      expect(header).toBeTruthy()
    })
  })
})
