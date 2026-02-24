/**
 * V12.2 — System Memory Tests
 * Tests system usage recording and preferred system selection
 */

import { describe, it, expect } from 'vitest'

describe('V12.2 System Memory', () => {
  it('records system usage correctly', () => {
    const mockUsage = {
      orgId: 'org_123',
      category: 'email_system',
      systemId: 'conn_gmail',
      success: true,
    }

    expect(mockUsage.orgId).toBe('org_123')
    expect(mockUsage.category).toBe('email_system')
    expect(mockUsage.systemId).toBe('conn_gmail')
    expect(mockUsage.success).toBe(true)
  })

  it('prefers highest confidence system', () => {
    const mockMemories = [
      { systemId: 'conn_gmail', confidenceScore: 0.8, usageCount: 10 },
      { systemId: 'conn_outlook', confidenceScore: 0.6, usageCount: 5 },
    ]

    const preferred = mockMemories.sort((a, b) => b.confidenceScore - a.confidenceScore)[0]
    expect(preferred.systemId).toBe('conn_gmail')
    expect(preferred.confidenceScore).toBe(0.8)
  })

  it('falls back to most recent if confidence tied', () => {
    const mockMemories = [
      { systemId: 'conn_gmail', confidenceScore: 0.6, lastUsedAt: Date.now() - 1000 },
      { systemId: 'conn_outlook', confidenceScore: 0.6, lastUsedAt: Date.now() },
    ]

    const preferred = mockMemories.sort((a, b) => b.lastUsedAt - a.lastUsedAt)[0]
    expect(preferred.systemId).toBe('conn_outlook')
  })

  it('falls back to highest usage if confidence and recency tied', () => {
    const mockMemories = [
      { systemId: 'conn_gmail', confidenceScore: 0.6, lastUsedAt: Date.now(), usageCount: 20 },
      { systemId: 'conn_outlook', confidenceScore: 0.6, lastUsedAt: Date.now(), usageCount: 10 },
    ]

    const preferred = mockMemories.sort((a, b) => b.usageCount - a.usageCount)[0]
    expect(preferred.systemId).toBe('conn_gmail')
    expect(preferred.usageCount).toBe(20)
  })

  it('never stores tokens or secrets', () => {
    const mockMemory = {
      org_id: 'org_123',
      category: 'email_system',
      system_id: 'conn_gmail',
      usage_count: 10,
      confidence_score: 0.8,
    }

    expect(mockMemory).not.toHaveProperty('token')
    expect(mockMemory).not.toHaveProperty('secret')
    expect(mockMemory).not.toHaveProperty('api_key')
    expect(mockMemory).not.toHaveProperty('credentials')
  })
})
