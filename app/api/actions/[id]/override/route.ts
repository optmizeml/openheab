export const dynamic = 'force-dynamic'
import { createClient } from '@/lib/supabase/server'
import { createLogger } from '@/lib/observability/logger'
import { trackMetric } from '@/lib/observability/metrics'
import { ConfidenceCalculator } from '@/lib/policy/confidence'
import { respond, respondError, respondConflict, buildSyntheticState } from '@/lib/protocol/respond'
import { upsertAuthoritativeState } from '@/lib/authority/authority-service'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const logger = createLogger(request)
  
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      await logger.error('Action override: unauthorized', { actionId: params.id })
      return respondError('Unauthorized', 401)
    }

    // Get user's organization
    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    const organizationId = orgMember?.organization_id
    if (!organizationId) {
      return respondError('Organization not found', 400)
    }

    const body = await request.json()
    const { reason, correctionData } = body

    // Get action
    const { data: action } = await supabase
      .from('agent_actions')
      .select('*')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single()

    if (!action) {
      await logger.warn('Action override: action not found', { actionId: params.id, userId: user.id })
      return respondConflict({
        subject: { type: 'agent_action', fingerprint: params.id },
        message: 'Action not found',
      })
    }

    // Mark action as overridden
    await supabase
      .from('agent_actions')
      .update({
        overridden: true,
        override_reason: reason || 'User marked as incorrect',
        status: 'rejected',
        correlation_id: logger.getCorrelationId(),
      })
      .eq('id', params.id)

    // Store feedback for learning (lowers confidence for similar actions)
    const confidenceCalc = new ConfidenceCalculator(user.id)
    await confidenceCalc.recordFeedback(action.id, false, {
      action_type: action.action_type,
      agent_name: action.agent_name,
    })

    // Create feedback correction with pattern for learning
    await supabase.from('feedback_corrections').insert({
      user_id: user.id,
      resource_type: action.resource_type || 'agent_action',
      resource_id: action.id,
      correction_type: 'override',
      original_action: {
        action_type: action.action_type,
        explanation: action.explanation,
        output_data: action.output_data,
        confidence_score: action.confidence_score,
      },
      correction_data: correctionData || {},
      reason: reason || 'User marked as incorrect',
      pattern_match: {
        action_type: action.action_type,
        agent_name: action.agent_name,
      },
      confidence_impact: -0.1, // Negative impact on confidence
      applied: false,
    })

    await trackMetric('action_overridden', 'success', {
      userId: user.id,
      metadata: { actionType: action.action_type, agentName: action.agent_name },
    })

    await logger.info('Action overridden', {
      actionId: params.id,
      actionType: action.action_type,
      agentName: action.agent_name,
      reason,
    })

    // Create authoritative state for the override
    const subjectType = 'agent_action'
    const subjectFingerprint = params.id
    const stateValue = 'overridden'

    const authoritativeStateId = await upsertAuthoritativeState(
      organizationId,
      subjectType as any,
      subjectFingerprint,
      stateValue,
      {
        independenceClasses: ['user_override'],
        classCount: 1,
        verificationMethods: ['user_explicit_override'],
        confidence: 0.95, // High confidence - user explicitly overrode
      }
    )

    // Build and return OperationalState
    const operationalState = await buildOperationalState({
      organizationId,
      subjectType,
      subjectFingerprint,
    })

    if (!operationalState) {
      return respond(
        buildSyntheticState({
          subject: { type: subjectType, fingerprint: subjectFingerprint },
          state: stateValue,
          effective_at: new Date().toISOString(),
          proof: { authoritative_state_id: authoritativeStateId },
        })
      )
    }

    return respond(operationalState)
  } catch (error: any) {
    await logger.error('Action override error', { actionId: params.id, error: error.message })
    await trackMetric('action_overridden', 'failure', { errorMessage: error.message })
    return respondError(error.message, 500)
  }
}
