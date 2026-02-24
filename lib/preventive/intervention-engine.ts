/**
 * PREVENTIVE OPERATIONS BRAIN - Intervention Engine
 * 
 * PHASE 3: Take preventive actions to stop predicted events
 */

import { createClient } from '@/lib/supabase/server'
import { updatePredictedEventStatus } from './predicted-event'
import { checkPreventiveAuthority } from './authority-rules'
import type { PredictedEvent } from './predicted-event'

export type PreventiveActionType = 
  | 'pre_cancel_renewal'
  | 'request_invoice_early'
  | 're_authorize_payment'
  | 'confirm_account_status'
  | 'ask_vendor_clarification'
  | 'pre_escalate_support'
  | 'update_payment_method'
  | 'verify_subscription_status'

export interface PreventiveAction {
  id: string
  organizationId: string
  predictedEventId?: string
  actionType: PreventiveActionType
  actionDescription: string
  executedAt?: Date
  executionRunId?: string
  outcome?: 'prevented' | 'failed' | 'partial' | 'pending'
}

/**
 * Determine if intervention should be taken
 */
export async function shouldIntervene(event: PredictedEvent): Promise<boolean> {
  // Check preventive authority
  const authority = await checkPreventiveAuthority(event.organizationId, event.category)
  
  if (authority === 'never_intervene') {
    return false
  }

  // Check confidence and prevention possibility
  if (event.confidence < 0.6 || !event.preventionPossible) {
    return false
  }

  // Check if event is approaching (within 7 days)
  const daysUntil = (event.expectedOccurrenceAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  if (daysUntil > 7) {
    return false // Too early
  }

  return true
}

/**
 * Determine appropriate preventive action
 */
export function determinePreventiveAction(event: PredictedEvent): PreventiveActionType | null {
  switch (event.category) {
    case 'renewal':
      return 'pre_cancel_renewal'
    case 'invoice':
      return 'request_invoice_early'
    case 'billing':
      return 're_authorize_payment'
    case 'access':
      return 'confirm_account_status'
    case 'vendor':
      return 'ask_vendor_clarification'
    default:
      return null
  }
}

/**
 * Execute preventive action
 */
export async function executePreventiveAction(
  event: PredictedEvent,
  actionType: PreventiveActionType
): Promise<{ success: boolean; runId?: string }> {
  const supabase = await createClient()

  // Check authority again before executing
  const authority = await checkPreventiveAuthority(event.organizationId, event.category)
  
  if (authority === 'never_intervene' || authority === 'ask_first') {
    // Would need user approval - mark as waiting
    await updatePredictedEventStatus(event.id, 'watching')
    return { success: false }
  }

  // Create preventive action record
  const { data: action } = await supabase
    .from('preventive_actions')
    .insert({
      organization_id: event.organizationId,
      predicted_event_id: event.id,
      action_type: actionType,
      action_description: generateActionDescription(event, actionType),
      outcome: 'pending',
    })
    .select()
    .single()

  if (!action) {
    return { success: false }
  }

  // Update event status
  await updatePredictedEventStatus(event.id, 'intervening', {
    interventionActionId: action.id,
  })

  // Execute action via initiative engine or direct execution
  try {
    const runId = await executeActionInternally(event, actionType)

    if (runId) {
      await supabase
        .from('preventive_actions')
        .update({
          execution_run_id: runId,
          executed_at: new Date().toISOString(),
          outcome: 'pending', // Will be updated when run completes
        })
        .eq('id', action.id)

      // Check outcome when run completes (via hook)
      setTimeout(async () => {
        await checkPreventiveActionOutcome(action.id, runId)
      }, 5000) // Check after 5 seconds

      // Add to initiative feed
      const { addPreventionToFeed } = await import('./narrative')
      await addPreventionToFeed(event.organizationId, event, actionType)

      // Record prevented event on guarantee
      if (event.sourceSignals.some(s => s.startsWith('guarantee:'))) {
        const guaranteeId = event.sourceSignals.find(s => s.startsWith('guarantee:'))!.split(':')[1]
        const { recordPreventedEvent } = await import('./guarantee-upgrade')
        await recordPreventedEvent(guaranteeId)
      }

      return { success: true, runId }
    }
  } catch (error) {
    console.error('Failed to execute preventive action:', error)
    await supabase
      .from('preventive_actions')
      .update({ outcome: 'failed' })
      .eq('id', action.id)
  }

  return { success: false }
}

/**
 * Execute action internally (via initiative engine or direct)
 */
async function executeActionInternally(
  event: PredictedEvent,
  actionType: PreventiveActionType
): Promise<string | null> {
  const supabase = await createClient()

  // Get org owner/admin user IDs
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', event.organizationId)
    .in('role', ['owner', 'admin'])
    .limit(1)
    .single()

  if (!members) {
    return null
  }

  const userId = members.user_id

  // Convert action type to goal intent
  const intent = generateIntentFromAction(event, actionType)
  const domain = event.sourceSignals.find(s => s.includes('domain:'))?.split(':')[1]

  try {
    // Execute via initiative engine (silent execution)
    const { executeGoal } = await import('@/lib/executeos/engine')
    const result = await executeGoal(userId, 'CUSTOM_EXECUTION', {
      intent,
      domain,
    })

    if (result.success && result.runId) {
      return result.runId
    }
  } catch (error) {
    console.error('Failed to execute preventive action:', error)
  }

  return null
}

function generateIntentFromAction(event: PredictedEvent, actionType: PreventiveActionType): string {
  switch (actionType) {
    case 'pre_cancel_renewal':
      return `Cancel subscription renewal to prevent: ${event.expectedImpact}`
    case 'request_invoice_early':
      return `Download invoice early to prevent: ${event.expectedImpact}`
    case 're_authorize_payment':
      return `Re-authorize payment method to prevent: ${event.expectedImpact}`
    case 'confirm_account_status':
      return `Verify account status to prevent: ${event.expectedImpact}`
    default:
      return `Prevent: ${event.expectedImpact}`
  }
}

function inferGoalTypeFromAction(actionType: PreventiveActionType): string {
  const map: Record<PreventiveActionType, string> = {
    pre_cancel_renewal: 'cancel_subscription',
    request_invoice_early: 'download_invoice',
    re_authorize_payment: 'update_payment_method',
    confirm_account_status: 'verify_account',
    ask_vendor_clarification: 'custom',
    pre_escalate_support: 'custom',
    update_payment_method: 'update_payment_method',
    verify_subscription_status: 'review_subscription',
  }
  return map[actionType] || 'custom'
}

/**
 * Check if preventive action succeeded
 */
export async function checkPreventiveActionOutcome(
  actionId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()

  // Check run status
  const { data: run } = await supabase
    .from('execution_runs')
    .select('status')
    .eq('id', runId)
    .single()

  if (!run) {
    return
  }

  let outcome: 'prevented' | 'failed' | 'partial' = 'failed'
  if (run.status === 'completed') {
    outcome = 'prevented'
  }

  // Update action
  await supabase
    .from('preventive_actions')
    .update({ outcome })
    .eq('id', actionId)

  // Update predicted event if prevented
  const { data: action } = await supabase
    .from('preventive_actions')
    .select('predicted_event_id')
    .eq('id', actionId)
    .single()

  if (action && outcome === 'prevented') {
    await updatePredictedEventStatus(action.predicted_event_id, 'prevented', {
      preventedAt: new Date(),
    })
  }
}

/**
 * Process all predicted events and intervene when appropriate
 */
export async function processPredictedEvents(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get events that need intervention
  const { data: events } = await supabase
    .from('predicted_events')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('status', 'watching')
    .lte('expected_occurrence_at', new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()) // Within 7 days
    .order('expected_occurrence_at', { ascending: true })

  for (const event of events || []) {
    const mapped = mapToPredictedEvent(event)

    const shouldInterveneResult = await shouldIntervene(mapped)
    if (!shouldInterveneResult) {
      continue
    }

    const actionType = determinePreventiveAction(mapped)
    if (!actionType) {
      continue
    }

    await executePreventiveAction(mapped, actionType)
  }
}

// Helper functions

function generateActionDescription(event: PredictedEvent, actionType: PreventiveActionType): string {
  switch (actionType) {
    case 'pre_cancel_renewal':
      return `Pre-cancel renewal to prevent: ${event.expectedImpact}`
    case 'request_invoice_early':
      return `Request invoice early to prevent: ${event.expectedImpact}`
    case 're_authorize_payment':
      return `Re-authorize payment to prevent: ${event.expectedImpact}`
    default:
      return `Prevent: ${event.expectedImpact}`
  }
}

function mapToPredictedEvent(row: any): PredictedEvent {
  return {
    id: row.id,
    organizationId: row.organization_id,
    category: row.category,
    predictedAt: new Date(row.predicted_at),
    expectedOccurrenceAt: new Date(row.expected_occurrence_at),
    expectedImpact: row.expected_impact,
    confidence: parseFloat(row.confidence),
    preventionPossible: row.prevention_possible,
    sourceSignals: row.source_signals || [],
    status: row.status,
    interventionActionId: row.intervention_action_id,
    becameOperationItemId: row.became_operation_item_id,
    preventedAt: row.prevented_at ? new Date(row.prevented_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
