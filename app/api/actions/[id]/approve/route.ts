export const dynamic = 'force-dynamic'
import { createClient } from '@/lib/supabase/server'
import { createLogger } from '@/lib/observability/logger'
import { trackMetric } from '@/lib/observability/metrics'
import { ConfidenceCalculator } from '@/lib/policy/confidence'
import { respond, respondError, respondConflict, buildSyntheticState } from '@/lib/protocol/respond'
import { upsertAuthoritativeState } from '@/lib/authority/authority-service'
import { createExecutionEvent } from '@/lib/anchor/event-identity'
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
      await logger.warn('Action approve: unauthorized', { actionId: params.id })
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

    // Get action
    const { data: action } = await supabase
      .from('agent_actions')
      .select('*')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single()

    if (!action) {
      await logger.warn('Action approve: action not found', { actionId: params.id })
      return respondConflict({
        subject: { type: 'agent_action', fingerprint: params.id },
        message: 'Action not found',
      })
    }

    if (action.status !== 'needs_user') {
      return respondConflict({
        subject: { type: 'agent_action', fingerprint: params.id },
        message: 'Action does not require approval',
      })
    }

    // Execute based on action type
    let executed = false

    if (action.action_type === 'email_reply' && action.resource_id) {
      // Get message and send reply
      const { data: message } = await supabase
        .from('messages')
        .select('*')
        .eq('id', action.resource_id)
        .single()

      if (message?.draft_reply) {
        const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/gmail/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messageId: message.id,
            reply: message.draft_reply,
          }),
        })

        executed = response.ok
      }
    } else if (action.action_type === 'calendar_respond' && action.resource_id) {
      // Approve calendar decision
      const { data: event } = await supabase
        .from('calendar_events')
        .select('*')
        .eq('id', action.resource_id)
        .single()

      if (event?.agent_decision) {
        const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/calendar/respond`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: event.id,
            decision: event.agent_decision,
          }),
        })

        executed = response.ok
      }
    }

    // Update action status
    await supabase
      .from('agent_actions')
      .update({
        status: executed ? 'completed' : 'failed',
        correlation_id: logger.getCorrelationId(),
      })
      .eq('id', params.id)

    // Record positive feedback for learning (increases confidence)
    if (executed) {
      const confidenceCalc = new ConfidenceCalculator(user.id)
      await confidenceCalc.recordFeedback(params.id, true, {
        action_type: action.action_type,
        agent_name: action.agent_name,
      })
    }

    await trackMetric('action_approved', 'success', {
      userId: user.id,
      metadata: { actionType: action.action_type, actionId: params.id },
    })

    await logger.info('Action approved and executed', {
      actionId: params.id,
      actionType: action.action_type,
      executed,
    })

    // Create authoritative state for the action
    const subjectType = 'agent_action'
    const subjectFingerprint = params.id
    const stateValue = executed ? 'approved_executed' : 'approved_failed'

    const authoritativeStateId = await upsertAuthoritativeState(
      organizationId,
      subjectType as any,
      subjectFingerprint,
      stateValue,
      {
        independenceClasses: ['user_approval'],
        classCount: 1,
        verificationMethods: ['user_explicit_approval'],
        confidence: executed ? 0.9 : 0.7,
      }
    )

    // Create execution event for canonical state
    let executionEventId: string | undefined
    if (executed) {
      try {
        executionEventId = await createExecutionEvent({
          organizationId,
          subjectType,
          subjectFingerprint,
          eventType: 'action_approved_executed',
          finalityLevel: 'firm',
          confidence: 0.9,
          evidenceClassification: 'operational',
          authoritativeStateId,
          hasCoverage: false,
        })
      } catch (e) {
        console.warn('[Action Approve] Failed to create execution event', e)
      }
    }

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
          proof: {
            execution_event_id: executionEventId,
            authoritative_state_id: authoritativeStateId,
          },
        })
      )
    }

    return respond(operationalState)
  } catch (error: any) {
    await logger.error('Action approve error', { actionId: params.id, error: error.message })
    await trackMetric('action_approved', 'failure', { errorMessage: error.message })
    return respondError(error.message, 500)
  }
}
