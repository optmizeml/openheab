/**
 * COUNTERPARTY ADOPTION LAYER — Middleware tests
 * 3) Middleware blocks/permits correctly based on authority decision
 */

import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { requireExecutionOSVerification } from '@/lib/middleware/requireExecutionOSVerification'

describe('requireExecutionOSVerification', () => {
  it('returns allowed when decision is allow', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          decision: 'allow',
          risk_level: 'low',
          confidence: 0.9,
          reason_code: 'HIGH_CONFIDENCE',
        }),
      }))

    const req = new NextRequest('http://localhost', { method: 'POST' })
    const result = await requireExecutionOSVerification(req, {
      workflow: 'vendor/invoice-approval',
      subjectType: 'invoice',
      subjectFingerprintFromReq: () => 'fp-123',
      intendedAction: 'pay',
      externalSystem: 'xero',
      behaviorWithoutVerification: 'manual_review',
      apiKey: 'key',
      baseUrl: 'http://localhost',
    })

    expect(result.allowed).toBe(true)
    if (result.allowed) {
      expect(result.result.decision).toBe('allow')
    }
    vi.unstubAllGlobals()
  })

  it('returns 403 when decision is deny', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          decision: 'deny',
          risk_level: 'high',
          confidence: 0.5,
          reason_code: 'CONTRADICTION',
        }),
      }))

    const req = new NextRequest('http://localhost', { method: 'POST' })
    const result = await requireExecutionOSVerification(req, {
      workflow: 'vendor/invoice-approval',
      subjectType: 'invoice',
      subjectFingerprintFromReq: () => 'fp-123',
      intendedAction: 'pay',
      externalSystem: 'xero',
      behaviorWithoutVerification: 'reject',
      apiKey: 'key',
      baseUrl: 'http://localhost',
    })

    expect(result.allowed).toBe(false)
    if (!result.allowed) {
      expect(result.status).toBe(403)
      expect(result.body.reason_code).toBeDefined()
    }
    vi.unstubAllGlobals()
  })
})
