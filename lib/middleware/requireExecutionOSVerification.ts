/**
 * COUNTERPARTY ADOPTION LAYER — Require verification middleware
 * Gate mode: require X-ExecutionOS-Authorization token and verify; block if invalid.
 * Non-gate: workflow-requirements + authority pre-check; sets EOV-* headers.
 */

import type { NextRequest } from 'next/server'
import { verifyAuthorizationToken } from '@/lib/authority/authorization-token'
import { createGateViolation } from '@/lib/enforcement/violations'
import { recordComplianceCheck } from '@/lib/propagation/compliance-scanner'

export type BehaviorWithoutVerification = 'manual_review' | 'reject' | 'delay'

export interface RequireExecutionOSVerificationOptions {
  workflow: string
  subjectType: string
  subjectFingerprintFromReq: (req: NextRequest) => string | Promise<string>
  intendedAction: string
  externalSystem: string
  behaviorWithoutVerification: BehaviorWithoutVerification
  orgIdFromReq?: (req: NextRequest) => string | null | Promise<string | null>
  apiKey: string
  baseUrl: string
  /** When true, require valid ExecutionOS authorization token (gate mode); block if missing or invalid. */
  gateMode?: boolean
}

const EOV_HEADERS = {
  recommended: 'X-ExecutionOS-Recommended',
  required: 'X-ExecutionOS-Required',
  risk: 'X-ExecutionOS-Risk',
} as const

export interface VerificationResult {
  decision: 'allow' | 'deny' | 'review'
  riskLevel: string
  confidence: number
  reasonCode: string
  reason?: string
  intentId?: string
}

const AUTH_HEADER = 'X-ExecutionOS-Authorization'

/**
 * Run verification check (for use in route handler or middleware wrapper).
 * When gateMode is true: require token header, verify token; block if missing or invalid.
 */
export async function requireExecutionOSVerification(
  req: NextRequest,
  options: RequireExecutionOSVerificationOptions
): Promise<
  | { allowed: true; result: VerificationResult }
  | { allowed: false; status: 202 | 403; body: Record<string, unknown>; headers: Record<string, string> }
> {
  if (options.gateMode) {
    const token = req.headers.get(AUTH_HEADER) ?? req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
    if (!token) {
      const subjectFingerprint = await options.subjectFingerprintFromReq(req)
      const orgId = options.orgIdFromReq ? await options.orgIdFromReq(req) : undefined
      let violationId: string | undefined
      try {
        violationId = await createGateViolation({
          organizationId: orgId ?? undefined,
          externalSystem: options.externalSystem,
          workflowName: options.workflow,
          subjectType: options.subjectType,
          subjectFingerprint,
          intendedAction: options.intendedAction,
          reason: 'missing_token',
        })
      } catch (e) {
        console.warn('[Gate] createGateViolation failed:', e)
      }
      if (orgId) {
        try {
          await recordComplianceCheck({
            organizationId: orgId,
            system: options.externalSystem,
            workflowName: options.workflow,
            hadValidToken: false,
            violationId,
          })
        } catch (e) {
          console.warn('[NPE] recordComplianceCheck failed:', e)
        }
      }
      return {
        allowed: false,
        status: 403,
        body: {
          error: 'ExecutionOS authorization token required',
          reason_code: 'GATE_TOKEN_REQUIRED',
          message: 'Send X-ExecutionOS-Authorization with a token from POST /api/authority/authorize',
        },
        headers: {
          [EOV_HEADERS.recommended]: 'reject',
          [EOV_HEADERS.required]: 'token',
          [EOV_HEADERS.risk]: 'critical',
        },
      }
    }
    const verifyResult = await verifyAuthorizationToken(token)
    if (!verifyResult.valid) {
      const subjectFingerprint = await options.subjectFingerprintFromReq(req)
      const orgId = options.orgIdFromReq ? await options.orgIdFromReq(req) : undefined
      let violationId: string | undefined
      try {
        violationId = await createGateViolation({
          organizationId: orgId ?? undefined,
          externalSystem: options.externalSystem,
          workflowName: options.workflow,
          subjectType: options.subjectType,
          subjectFingerprint,
          intendedAction: options.intendedAction,
          reason: 'invalid_token',
        })
      } catch (e) {
        console.warn('[Gate] createGateViolation failed:', e)
      }
      if (orgId) {
        try {
          await recordComplianceCheck({
            organizationId: orgId,
            system: options.externalSystem,
            workflowName: options.workflow,
            hadValidToken: false,
            violationId,
          })
        } catch (e) {
          console.warn('[NPE] recordComplianceCheck failed:', e)
        }
      }
      return {
        allowed: false,
        status: 403,
        body: {
          error: 'ExecutionOS authorization invalid',
          reason_code: 'GATE_TOKEN_INVALID',
          reason: verifyResult.reason,
          decision: verifyResult.decision,
        },
        headers: {
          [EOV_HEADERS.recommended]: 'reject',
          [EOV_HEADERS.required]: 'token',
          [EOV_HEADERS.risk]: 'critical',
        },
      }
    }
    return {
      allowed: true,
      result: {
        decision: 'allow',
        riskLevel: 'low',
        confidence: 1,
        reasonCode: 'GATE_VALID',
      },
    }
  }

  const subjectFingerprint = await options.subjectFingerprintFromReq(req)
  const orgId = options.orgIdFromReq ? await options.orgIdFromReq(req) : null

  let workflowRequirements: { minimum_confidence?: number; behavior_without_verification?: string } = {}
  try {
    const wfRes = await fetch(
      `${options.baseUrl}/api/reliance/workflow-requirements/${encodeURIComponent(options.workflow)}`,
      { headers: { Authorization: `Bearer ${options.apiKey}` } }
    )
    if (wfRes.ok) workflowRequirements = await wfRes.json()
  } catch {
    // proceed with pre-check only
  }

  const preCheckRes = await fetch(`${options.baseUrl}/api/authority/pre-check`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      external_system: options.externalSystem,
      intended_action: options.intendedAction,
      subject_type: options.subjectType,
      subject_fingerprint: subjectFingerprint,
      organization_id: orgId,
    }),
  })

  if (!preCheckRes.ok) {
    const behavior = options.behaviorWithoutVerification
    return {
      allowed: false,
      status: behavior === 'reject' ? 403 : 202,
      body: {
        error: 'ExecutionOS verification unavailable',
        reason_code: 'EOV-UNAVAILABLE',
        manual_review_path: behavior === 'manual_review' || behavior === 'delay',
      },
      headers: {
        [EOV_HEADERS.recommended]: 'manual_review',
        [EOV_HEADERS.required]: 'verification',
        [EOV_HEADERS.risk]: 'high',
      },
    }
  }

  const result = (await preCheckRes.json()) as VerificationResult & { intent_id?: string }
  result.intentId = result.intentId ?? (result as any).intent_id

  if (result.decision === 'allow') {
    return {
      allowed: true,
      result,
    }
  }

  if (result.decision === 'deny') {
    return {
      allowed: false,
      status: 403,
      body: {
        error: 'ExecutionOS verification denied',
        reason_code: result.reasonCode ?? 'EOV-DENY',
        reason: result.reason,
      },
      headers: {
        [EOV_HEADERS.recommended]: 'reject',
        [EOV_HEADERS.required]: 'verification',
        [EOV_HEADERS.risk]: result.riskLevel ?? 'high',
      },
    }
  }

  return {
    allowed: false,
    status: 202,
    body: {
      message: 'Manual review required',
      reason_code: result.reasonCode ?? 'EOV-REVIEW',
      reason: result.reason,
      manual_review_path: true,
    },
    headers: {
      [EOV_HEADERS.recommended]: 'manual_review',
      [EOV_HEADERS.required]: 'verification',
      [EOV_HEADERS.risk]: result.riskLevel ?? 'medium',
    },
  }
}
