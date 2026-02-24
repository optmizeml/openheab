/**
 * PROTOCOL MIGRATION — State Projection Endpoint
 * 
 * This endpoint is a compatibility layer that projects OperationalState.
 * External systems should use /api/state/:subjectType/:subjectFingerprint instead.
 * 
 * ExecutionOS never tells software what to do.
 * ExecutionOS describes what is true.
 * 
 * Note: Authorization tokens are still issued for backward compatibility,
 * but the response is OperationalState, not a decision object.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkAuthority } from '@/lib/authority/authority-service'
import { checkProtocolGuardian } from '@/lib/guardian/middleware'
import { checkProtocolGovernance } from '@/lib/governance/enforcement'
import { resolveOrganizationForIntent } from '@/lib/authority/resolve-org'
import { issueAuthorizationToken } from '@/lib/authority/authorization-token'
import { mapAuthorityToState } from '@/lib/authority/state-mapper'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'
import type { SubjectType, IntendedAction } from '@/lib/authority/types'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

const VALID_SUBJECT_TYPES: SubjectType[] = [
  'invoice',
  'subscription',
  'refund',
  'contract',
  'account_status',
  'service_access',
]
const VALID_ACTIONS: IntendedAction[] = [
  'pay',
  'renew',
  'grant_access',
  'close_ticket',
  'cancel',
  'refund',
  'approve',
]

export async function POST(request: NextRequest) {
  try {
    // PROTOCOL GUARDIAN: Check system mode before processing
    const guardianCheck = await checkProtocolGuardian()
    if (guardianCheck) {
      return guardianCheck
    }
    
    // GOVERNANCE LOCK: Check protocol governance
    const governanceCheck = await checkProtocolGovernance()
    if (governanceCheck) {
      return governanceCheck
    }
    
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const {
      external_system: externalSystem,
      intended_action: intendedAction,
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      organization_id: organizationIdBody,
      workflow_name: workflowNameBody,
    } = body

    if (
      !externalSystem ||
      !intendedAction ||
      !subjectType ||
      !subjectFingerprint ||
      !VALID_SUBJECT_TYPES.includes(subjectType) ||
      !VALID_ACTIONS.includes(intendedAction)
    ) {
      return NextResponse.json(
        {
          error: 'Invalid input',
          required: {
            external_system: 'string',
            intended_action: VALID_ACTIONS,
            subject_type: VALID_SUBJECT_TYPES,
            subject_fingerprint: 'string',
          },
        },
        { status: 400 }
      )
    }

    const workflowName = workflowNameBody ?? `${externalSystem}:${intendedAction}`

    const { organizationId } = await resolveOrganizationForIntent(supabase, {
      bodyOrg: organizationIdBody,
      userId: user.id,
      subjectType,
      subjectFingerprint,
    })

    const result = await checkAuthority({
      organizationId,
      subjectType,
      subjectFingerprint,
      intendedAction,
    })

    // Track contradiction metric
    if (result.decision === 'deny' && result.reasonCode === 'CONTRADICTION') {
      await incrementProtocolMetric({
        metricName: 'contradiction_denies_7d',
        organizationId: organizationId ?? undefined,
        externalSystem,
      })
    }

    const workflowNameForReq = workflowNameBody ?? `${externalSystem}:${intendedAction}`
    
    // Check for settlement finality
    let settlementFinality: 'soft' | 'firm' | 'irreversible' = 'soft'
    let hasCoverage = false
    if (organizationId && result.decision === 'allow') {
      const { data: settlement } = await supabase
        .from('settlement_records')
        .select('finality_level')
        .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
        .eq('subject_type', subjectType)
        .eq('subject_fingerprint', subjectFingerprint)
        .eq('settlement_status', 'settled')
        .order('settled_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (settlement) {
        settlementFinality = (settlement as any).finality_level ?? 'soft'
      }

      // Check coverage
      const { data: coverage } = await supabase
        .from('liability_coverages')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('active', true)
        .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
        .limit(1)
        .maybeSingle()
      hasCoverage = !!coverage
    }

    // Map authority result to OperationalState
    const operationalState = await mapAuthorityToState({
      organizationId: organizationId ?? undefined,
      subjectType,
      subjectFingerprint,
      authorityResult: result,
      settlementFinality,
      externalSystem,
      workflowName: workflowNameForReq,
      hasCoverage,
    })

    // Issue authorization token for allow decisions (backward compatibility)
    let token: string | undefined
    let expiresAt: string | undefined
    if (result.decision === 'allow') {
      try {
        const issued = await issueAuthorizationToken({
          organizationId,
          subjectType,
          subjectFingerprint,
          workflowName,
          intendedAction,
          decisionResult: {
            decision: result.decision,
            confidence: result.confidence,
            reasonCode: result.reasonCode,
            riskLevel: result.riskLevel,
            operationalValidity: result.operationalValidity,
            consequence: result.consequence,
          },
        })
        token = issued.token
        expiresAt = issued.expiresAt.toISOString()
      } catch (e) {
        console.error('[Authorize] Issue token failed:', e)
        // Don't fail the response - token is backward compatibility only
      }
    }

    // Add token to state (backward compatibility field)
    const responseState = {
      ...operationalState,
      // Include token for backward compatibility (not part of OperationalState spec)
      ...(token && expiresAt ? { authorization_token: token, token_expires_at: expiresAt } : {}),
    }

    // Build headers
    const headers: Record<string, string> = {
      'X-ExecutionOS-Canonical': operationalState.canonical ? 'true' : 'false',
      'X-ExecutionOS-Protocol-Status': 'normal',
    }

    // Set HTTP status based on state (backward compatibility)
    let status = 200
    if (result.decision === 'deny') {
      status = 403 // Deny = blocked state
    } else if (result.decision === 'review') {
      status = 202 // Review = soft finality
    }

    return NextResponse.json(responseState, { status, headers })
  } catch (e) {
    console.error('Authorize failed:', e)
    return NextResponse.json(
      { error: 'Authorize failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
