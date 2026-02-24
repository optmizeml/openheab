/**
 * PROTOCOL MIGRATION — State Projection Endpoint
 * 
 * This endpoint is a compatibility layer that projects OperationalState.
 * External systems should use /api/state/:subjectType/:subjectFingerprint instead.
 * 
 * ExecutionOS never tells software what to do.
 * ExecutionOS describes what is true.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkAuthority } from '@/lib/authority/authority-service'
import { resolveOrganizationForIntent } from '@/lib/authority/resolve-org'
import { detectManualHandling } from '@/lib/vnel/manual-handling-detection'
import { buildDDLHeaders } from '@/lib/ddl/behavior-headers'
import { checkProtocolGuardian } from '@/lib/guardian/middleware'
import { checkProtocolGovernance } from '@/lib/governance/enforcement'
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

    const { organizationId, source } = await resolveOrganizationForIntent(supabase, {
      bodyOrg: organizationIdBody,
      userId: user.id,
      subjectType,
      subjectFingerprint,
    })
    if (source === 'none' && !organizationId) {
      console.warn('[EEL] Pre-check without organization_id', {
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        external_system: externalSystem,
      })
    }

    const workflowName = body.workflow_name ?? `${externalSystem}:${intendedAction}`
    const { isDelegated } = await detectManualHandling({
      organizationId: organizationId ?? null,
      externalSystem,
      workflowName,
      subjectType,
      subjectFingerprint,
      intendedAction,
    })
    if (isDelegated) {
      // Delegated workflows return blocked state
      const delegatedState = await mapAuthorityToState({
        organizationId: organizationId ?? undefined,
        subjectType,
        subjectFingerprint,
        authorityResult: {
          decision: 'deny',
          riskLevel: 'critical',
          confidence: 0,
          reasonCode: 'BYPASSED_EXECUTIONOS',
          reason: 'Workflow is delegated; use POST /api/delegate/execute',
        },
        settlementFinality: 'soft',
        externalSystem,
        workflowName,
      })
      return NextResponse.json(delegatedState, {
        headers: buildDDLHeaders({ present: true }),
      })
    }

    // STEP 5: Remove idempotency caching from read endpoints
    // State reads are inherently idempotent - no need for deduplication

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

    const workflowNameForHeaders = body.workflow_name ?? `${externalSystem}:${intendedAction}`

    // Check for native mode requirement (ECL)
    let finalAuthorityResult = result
    try {
      const { collectConvergenceMetrics } = await import('@/lib/convergence/workflow-autopilot')
      const { computeConvergencePolicy } = await import('@/lib/convergence/convergence-engine')
      if (organizationId && externalSystem && workflowNameForHeaders) {
        const metrics = await collectConvergenceMetrics({
          organizationId,
          externalSystem,
          workflowName: workflowNameForHeaders,
        })
        const policy = computeConvergencePolicy({
          organizationId,
          externalSystem,
          workflowName: workflowNameForHeaders,
          metrics,
        })
        
        if (policy.executionMode === 'native_required' && result.decision === 'allow') {
          // Override to blocking state (native required)
          finalAuthorityResult = {
            ...result,
            decision: 'deny',
            reasonCode: 'NATIVE_REQUIRED',
            reason: 'This workflow requires ExecutionOS native execution. Use delegation endpoint or become passive mirror system.',
          }
          
          // Record violation
          const { recordOperationalViolation } = await import('@/lib/invariants/violations')
          await recordOperationalViolation({
            organizationId,
            externalSystem,
            workflowName: workflowNameForHeaders,
            violationType: 'noncompliant_native_required',
            violationReason: 'Attempted local execution when native_required',
            escalationLevel: 'blocked',
          })
        }
      }
    } catch (e) {
      console.warn('[Pre-check] Failed to check native mode requirement', e)
    }

    // Map authority result to OperationalState
    const operationalState = await mapAuthorityToState({
      organizationId: organizationId ?? undefined,
      subjectType,
      subjectFingerprint,
      authorityResult: finalAuthorityResult,
      settlementFinality: 'soft', // Pre-check is always soft
      externalSystem,
      workflowName: workflowNameForHeaders,
      hasCoverage: false,
    })

    // Build headers
    const headers: Record<string, string> = {
      'X-ExecutionOS-Canonical': operationalState.canonical ? 'true' : 'false',
      'X-ExecutionOS-Protocol-Status': 'normal', // Will be overridden by guardian if needed
    }

    // Add integration collapse header (ECL)
    try {
      const { collectConvergenceMetrics } = await import('@/lib/convergence/workflow-autopilot')
      const { computeConvergencePolicy } = await import('@/lib/convergence/convergence-engine')
      if (organizationId && externalSystem && workflowNameForHeaders) {
        const metrics = await collectConvergenceMetrics({
          organizationId,
          externalSystem,
          workflowName: workflowNameForHeaders,
        })
        const policy = computeConvergencePolicy({
          organizationId,
          externalSystem,
          workflowName: workflowNameForHeaders,
          metrics,
        })
        
        const integrationCollapse = policy.authorityStage === 'native' || 
                                   policy.executionMode === 'native_required' ||
                                   policy.systemModeTarget === 'passive'
        
        headers['X-ExecutionOS-Integration-Collapse'] = integrationCollapse ? 'true' : 'false'
      }
    } catch (e) {
      console.warn('[Pre-check] Failed to compute integration collapse header', e)
    }

    return NextResponse.json(operationalState, { headers })
  } catch (e) {
    console.error('Pre-check failed:', e)
    return NextResponse.json(
      { error: 'Pre-check failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
