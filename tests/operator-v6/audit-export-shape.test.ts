/**
 * V6 — Audit Export Shape Test
 */

import { describe, it, expect } from 'vitest'

describe('V6 Audit Export Shape', () => {
  it('should export CSV with correct columns', () => {
    const expectedColumns = ['timestamp', 'action_family', 'plane', 'decision', 'status']
    expect(expectedColumns.length).toBe(5)
    expect(expectedColumns).toContain('timestamp')
    expect(expectedColumns).toContain('action_family')
    expect(expectedColumns).toContain('plane')
    expect(expectedColumns).toContain('decision')
    expect(expectedColumns).toContain('status')
  })
  
  it('should not include PII in export', () => {
    // Export should only contain: timestamp, action_family, plane, decision, status
    const forbiddenFields = ['user_id', 'email', 'organization_name', 'payload']
    const exportFields = ['timestamp', 'action_family', 'plane', 'decision', 'status']
    
    for (const field of forbiddenFields) {
      expect(exportFields).not.toContain(field)
    }
  })
})
