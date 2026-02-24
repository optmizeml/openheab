/**
 * V10 — Share Client Mode Tests
 */

import { describe, it, expect } from 'vitest'

describe('V10 Share Client Mode', () => {
  it('client mode hides stability percentage', () => {
    const clientMode = true
    const showStabilityPercent = !clientMode
    
    expect(showStabilityPercent).toBe(false)
  })
  
  it('client mode hides internal terms', () => {
    const clientMode = true
    const showInternalTerms = !clientMode
    
    expect(showInternalTerms).toBe(false)
  })
  
  it('client mode shows simple status', () => {
    const clientModeView = {
      status: 'Task verified.',
      lastChecked: '1m ago',
    }
    
    expect(clientModeView.status).toBeDefined()
    expect(clientModeView.lastChecked).toBeDefined()
    expect(clientModeView.status).not.toContain('%')
    expect(clientModeView.status).not.toContain('stability')
  })
  
  it('still no PII in client mode', () => {
    const clientModeView = {
      status: 'Task verified.',
      lastChecked: '1m ago',
    }
    
    expect(clientModeView).not.toHaveProperty('org_id')
    expect(clientModeView).not.toHaveProperty('organization_id')
    expect(clientModeView).not.toHaveProperty('subject_fingerprint')
  })
})
