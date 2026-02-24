/**
 * TRANSACTION GATE MODE — Verification endpoint for external systems
 * POST { token } → { valid, decision, reason?, expiresAt }
 * Fast and cacheable. NPE: include requirement headers (gate mode true when token required).
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyAuthorizationToken } from '@/lib/authority/authorization-token'
import { buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const token = body?.token ?? request.headers.get('x-executionos-authorization') ?? ''

    const headers = buildRequirementHeadersMinimal({
      recommended: true,
      required: true,
      gateMode: true,
      risk: 'high',
      reasonCodes: ['VERIFY_EXECUTION'],
    })

    if (!token) {
      return NextResponse.json(
        { valid: false, reason: 'missing_token' },
        { status: 400, headers }
      )
    }

    const result = await verifyAuthorizationToken(token)

    return NextResponse.json(
      {
        valid: result.valid,
        decision: result.decision,
        reason: result.reason,
        expiresAt: result.expiresAt,
      },
      { headers }
    )
  } catch (e) {
    return NextResponse.json(
      { valid: false, reason: (e as Error).message },
      { status: 200, headers: buildRequirementHeadersMinimal({ gateMode: true, risk: 'high' }) }
    )
  }
}
