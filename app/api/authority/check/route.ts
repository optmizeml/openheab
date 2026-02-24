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
import { checkProtocolGuardian } from '@/lib/guardian/middleware'
import { checkProtocolGovernance } from '@/lib/governance/enforcement'
import { resolveOrganizationForIntent } from '@/lib/authority/resolve-org'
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
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      intended_action: intendedAction,
      organization_id: organizationIdBody,
      external_system: externalSystem,
    } = body

    if (
      !subjectType ||
      !subjectFingerprint ||
      !intendedAction ||
      !VALID_SUBJECT_TYPES.includes(subjectType) ||
      !VALID_ACTIONS.includes(intendedAction)
    ) {
      return NextResponse.json(
        {
          error: 'Invalid input',
          required: {
            subject_type: VALID_SUBJECT_TYPES,
            subject_fingerprint: 'string',
            intended_action: VALID_ACTIONS,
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
      console.warn('[EEL] Check without organization_id', {
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        external_system: externalSystem,
      })
    }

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

    const workflowName = body.workflow_name ?? (externalSystem ? `${externalSystem}:${intendedAction}` : 'default')
    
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
      externalSystem: externalSystem ?? undefined,
      workflowName,
      hasCoverage,
    })

    // Build headers
    const headers: Record<string, string> = {
      'X-ExecutionOS-Canonical': operationalState.canonical ? 'true' : 'false',
      'X-ExecutionOS-Protocol-Status': 'normal',
    }

    // Add integration collapse header (ECL)
    try {
      const { collectConvergenceMetrics } = await import('@/lib/convergence/workflow-autopilot')
      const { computeConvergencePolicy } = await import('@/lib/convergence/convergence-engine')
      if (organizationId && externalSystem && workflowName) {
        const metrics = await collectConvergenceMetrics({
          organizationId,
          externalSystem,
          workflowName,
        })
        const policy = computeConvergencePolicy({
          organizationId,
          externalSystem,
          workflowName,
          metrics,
        })
        
        const integrationCollapse = policy.authorityStage === 'native' || 
                                   policy.executionMode === 'native_required' ||
                                   policy.systemModeTarget === 'passive'
        
        headers['X-ExecutionOS-Integration-Collapse'] = integrationCollapse ? 'true' : 'false'
      }
    } catch (e) {
      console.warn('[Check] Failed to compute integration collapse header', e)
    }
    
    return NextResponse.json(operationalState, { headers })
  } catch (e) {
    console.error('Authority check failed:', e)
    return NextResponse.json(
      { error: 'Authority check failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
