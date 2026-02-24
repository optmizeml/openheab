/**
 * PREVENTIVE OPERATIONS BRAIN - PredictedEvent Model
 * 
 * PHASE 1: Core PredictedEvent entity
 */

import { createClient } from '@/lib/supabase/server'

export type PredictedEventCategory = 'billing' | 'renewal' | 'invoice' | 'access' | 'vendor' | 'compliance' | 'account'
export type PredictedEventStatus = 'watching' | 'intervening' | 'prevented' | 'became_real' | 'false_positive'

export interface PredictedEvent {
  id: string
  organizationId: string
  category: PredictedEventCategory
  predictedAt: Date
  expectedOccurrenceAt: Date
  expectedImpact: string
  confidence: number // 0-1
  preventionPossible: boolean
  sourceSignals: string[]
  status: PredictedEventStatus
  interventionActionId?: string
  becameOperationItemId?: string
  preventedAt?: Date
  createdAt: Date
  updatedAt: Date
}

/**
 * Create a predicted event
 */
export async function createPredictedEvent(
  organizationId: string,
  event: {
    category: PredictedEventCategory
    expectedOccurrenceAt: Date
    expectedImpact: string
    confidence: number
    preventionPossible: boolean
    sourceSignals: string[]
  }
): Promise<PredictedEvent> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('predicted_events')
    .insert({
      organization_id: organizationId,
      category: event.category,
      expected_occurrence_at: event.expectedOccurrenceAt.toISOString(),
      expected_impact: event.expectedImpact,
      confidence: event.confidence,
      prevention_possible: event.preventionPossible,
      source_signals: event.sourceSignals,
      status: 'watching',
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create predicted event: ${error.message}`)
  }

  const predictedEvent = mapToPredictedEvent(data)

  // COLLECTIVE INTELLIGENCE: Contribute anonymized signal
  try {
    const { contributeSignal } = await import('@/lib/collective/global-signal')
    
    // Extract domain from source signals
    const domainSignal = event.sourceSignals.find(s => s.includes('domain:'))
    const domain = domainSignal?.split(':')[1]
    
    if (domain) {
      await contributeSignal({
        signalType: 'vendor_pattern',
        category: event.category as any,
        domain,
        impactLevel: 'medium',
        confidence: event.confidence,
        metadata: {
          prevention_possible: event.preventionPossible,
        },
      })
    }
  } catch (error) {
    // Don't fail predicted event creation if signal contribution fails
    console.warn('Failed to contribute signal for predicted event:', error)
  }

  return predictedEvent
}

/**
 * Get predicted events for an organization
 */
export async function getPredictedEvents(
  organizationId: string,
  filters?: {
    status?: PredictedEventStatus
    category?: PredictedEventCategory
  }
): Promise<PredictedEvent[]> {
  const supabase = await createClient()

  let query = supabase
    .from('predicted_events')
    .select('*')
    .eq('organization_id', organizationId)
    .order('expected_occurrence_at', { ascending: true })

  if (filters?.status) {
    query = query.eq('status', filters.status)
  }
  if (filters?.category) {
    query = query.eq('category', filters.category)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to get predicted events: ${error.message}`)
  }

  return (data || []).map(mapToPredictedEvent)
}

/**
 * Update predicted event status
 */
export async function updatePredictedEventStatus(
  eventId: string,
  status: PredictedEventStatus,
  updates?: {
    interventionActionId?: string
    becameOperationItemId?: string
    preventedAt?: Date
  }
): Promise<void> {
  const supabase = await createClient()

  const updateData: any = { status }

  if (updates?.interventionActionId) {
    updateData.intervention_action_id = updates.interventionActionId
  }
  if (updates?.becameOperationItemId) {
    updateData.became_operation_item_id = updates.becameOperationItemId
  }
  if (updates?.preventedAt) {
    updateData.prevented_at = updates.preventedAt.toISOString()
  }

  const { error } = await supabase
    .from('predicted_events')
    .update(updateData)
    .eq('id', eventId)

  if (error) {
    throw new Error(`Failed to update predicted event: ${error.message}`)
  }
}

// Helper functions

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
