/**
 * PREVENTIVE OPERATIONS BRAIN - Feedback Loop
 * 
 * PHASE 7: Track outcomes and adjust confidence model
 */

import { createClient } from '@/lib/supabase/server'
import type { PredictedEvent } from './predicted-event'

export type PreventiveOutcomeType = 'prevented' | 'false_positive' | 'unavoidable' | 'became_real'

/**
 * Record outcome for a predicted event
 */
export async function recordPreventiveOutcome(
  predictedEventId: string,
  outcomeType: PreventiveOutcomeType,
  details?: Record<string, any>
): Promise<void> {
  const supabase = await createClient()

  // Get predicted event
  const { data: event } = await supabase
    .from('predicted_events')
    .select('confidence, category, status')
    .eq('id', predictedEventId)
    .single()

  if (!event) {
    return
  }

  // Calculate confidence adjustment
  const confidenceAdjustment = calculateConfidenceAdjustment(outcomeType, event.confidence)

  // Record outcome
  await supabase
    .from('preventive_outcomes')
    .insert({
      predicted_event_id: predictedEventId,
      outcome_type: outcomeType,
      outcome_details: details || {},
      confidence_adjustment: confidenceAdjustment,
    })

  // Update predicted event status
  let newStatus: string = event.status
  if (outcomeType === 'prevented') {
    newStatus = 'prevented'
  } else if (outcomeType === 'false_positive') {
    newStatus = 'false_positive'
  } else if (outcomeType === 'became_real') {
    newStatus = 'became_real'
  }

  await supabase
    .from('predicted_events')
    .update({ status: newStatus })
    .eq('id', predictedEventId)

  // Adjust confidence for future predictions of this category
  await adjustCategoryConfidence(event.category, confidenceAdjustment)
}

/**
 * Calculate confidence adjustment based on outcome
 */
function calculateConfidenceAdjustment(
  outcomeType: PreventiveOutcomeType,
  currentConfidence: number
): number {
  switch (outcomeType) {
    case 'prevented':
      // Increase confidence slightly for successful prevention
      return 0.05
    case 'false_positive':
      // Decrease confidence for false positives
      return -0.1
    case 'unavoidable':
      // Slight decrease - prediction was correct but couldn't prevent
      return -0.02
    case 'became_real':
      // Significant decrease - prediction was wrong
      return -0.15
    default:
      return 0
  }
}

/**
 * Adjust confidence for future predictions of this category
 */
async function adjustCategoryConfidence(
  category: string,
  adjustment: number
): Promise<void> {
  const supabase = await createClient()

  // Get recent signals for this category
  const { data: signals } = await supabase
    .from('predictive_signals')
    .select('id, risk_score')
    .eq('category', category)
    .order('detected_at', { ascending: false })
    .limit(10)

  if (!signals || signals.length === 0) {
    return
  }

  // Adjust risk scores for future signals
  // This affects future predictions
  for (const signal of signals) {
    const newRiskScore = Math.max(0, Math.min(1, signal.risk_score + adjustment))
    await supabase
      .from('predictive_signals')
      .update({ risk_score: newRiskScore })
      .eq('id', signal.id)
  }
}

/**
 * Check if predicted event became real (operation item created)
 */
export async function checkPredictedEventBecameReal(
  predictedEventId: string,
  operationItemId: string
): Promise<void> {
  const supabase = await createClient()

  // Update predicted event
  await supabase
    .from('predicted_events')
    .update({
      status: 'became_real',
      became_operation_item_id: operationItemId,
    })
    .eq('id', predictedEventId)

  // Record outcome
  await recordPreventiveOutcome(predictedEventId, 'became_real', {
    operationItemId,
    note: 'Predicted event became real - operation item created',
  })
}

/**
 * Verify if predicted event was prevented
 */
export async function verifyPrevention(
  predictedEventId: string,
  expectedOccurrenceAt: Date
): Promise<void> {
  const supabase = await createClient()

  // Check if operation item was created for this event
  const { data: item } = await supabase
    .from('operation_items')
    .select('id')
    .eq('related_guarantee_id', predictedEventId) // Would need to link via guarantee
    .gte('created_at', expectedOccurrenceAt.toISOString())
    .limit(1)
    .single()

  // If no item created after expected occurrence, likely prevented
  const daysAfterExpected = (Date.now() - expectedOccurrenceAt.getTime()) / (1000 * 60 * 60 * 24)
  
  if (!item && daysAfterExpected >= 3) {
    // Event likely prevented - verify
    await recordPreventiveOutcome(predictedEventId, 'prevented', {
      verifiedAt: new Date().toISOString(),
      daysAfterExpected,
    })
  } else if (item) {
    // Event became real
    await checkPredictedEventBecameReal(predictedEventId, item.id)
  }
}

/**
 * Process feedback loop for all predicted events
 */
export async function processFeedbackLoop(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get events that have passed their expected occurrence date
  const { data: events } = await supabase
    .from('predicted_events')
    .select('*')
    .eq('organization_id', organizationId)
    .in('status', ['watching', 'intervening'])
    .lte('expected_occurrence_at', new Date().toISOString())

  for (const event of events || []) {
    const mapped = mapToPredictedEvent(event)
    await verifyPrevention(mapped.id, mapped.expectedOccurrenceAt)
  }
}

// Helper function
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
