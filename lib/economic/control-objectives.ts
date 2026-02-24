/**
 * ECONOMIC CONTROL ENGINE - Control Objectives
 * 
 * PHASE 3: Define system objectives for optimization
 */

import { createClient } from '@/lib/supabase/server'

export type ObjectiveType = 'minimize' | 'maximize'
export type MetricName = 
  | 'unexpected_spend'
  | 'unresolved_operations'
  | 'manual_workload'
  | 'guarantee_stability'
  | 'prevention_rate'
  | 'predictability'

export interface ControlObjective {
  id: string
  organizationId: string
  objectiveType: ObjectiveType
  metricName: MetricName
  targetValue?: number
  currentValue: number
  priority: number // 1-10
  enabled: boolean
  createdAt: Date
  updatedAt: Date
}

/**
 * Initialize default control objectives for organization
 */
export async function initializeControlObjectives(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Check if objectives already exist
  const { data: existing } = await supabase
    .from('control_objectives')
    .select('id')
    .eq('organization_id', organizationId)
    .limit(1)
    .single()

  if (existing) {
    return // Already initialized
  }

  // Create default objectives
  const defaultObjectives = [
    {
      organization_id: organizationId,
      objective_type: 'minimize',
      metric_name: 'unexpected_spend',
      priority: 10,
      enabled: true,
    },
    {
      organization_id: organizationId,
      objective_type: 'minimize',
      metric_name: 'unresolved_operations',
      priority: 9,
      enabled: true,
    },
    {
      organization_id: organizationId,
      objective_type: 'minimize',
      metric_name: 'manual_workload',
      priority: 8,
      enabled: true,
    },
    {
      organization_id: organizationId,
      objective_type: 'maximize',
      metric_name: 'guarantee_stability',
      priority: 7,
      enabled: true,
    },
    {
      organization_id: organizationId,
      objective_type: 'maximize',
      metric_name: 'prevention_rate',
      priority: 6,
      enabled: true,
    },
    {
      organization_id: organizationId,
      objective_type: 'maximize',
      metric_name: 'predictability',
      priority: 5,
      enabled: true,
    },
  ]

  await supabase
    .from('control_objectives')
    .insert(defaultObjectives)
}

/**
 * Get control objectives for organization
 */
export async function getControlObjectives(organizationId: string): Promise<ControlObjective[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('control_objectives')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('enabled', true)
    .order('priority', { ascending: false })

  if (error) {
    throw new Error(`Failed to get control objectives: ${error.message}`)
  }

  return (data || []).map(mapToControlObjective)
}

/**
 * Calculate current metric values
 */
export async function calculateCurrentMetrics(organizationId: string): Promise<Record<MetricName, number>> {
  const supabase = await createClient()

  // Get latest state snapshot
  const { getLatestStateSnapshot } = await import('./state-snapshot')
  const state = await getLatestStateSnapshot(organizationId)

  if (!state) {
    return {
      unexpected_spend: 0,
      unresolved_operations: 0,
      manual_workload: 0,
      guarantee_stability: 0,
      prevention_rate: 0,
      predictability: 0,
    }
  }

  // Calculate unexpected spend (from value ledger - predicted spend)
  const { data: unexpectedSpend } = await supabase
    .from('value_ledger')
    .select('value_amount, goals!inner(organization_id)')
    .eq('goals.organization_id', organizationId)
    .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())

  const totalSpend = unexpectedSpend?.reduce((sum, e) => sum + (e.value_amount || 0), 0) || 0
  const unexpectedSpendValue = Math.max(0, totalSpend - state.predictedSpend30d)

  // Unresolved operations
  const unresolvedOperations = state.operationalLoad

  // Manual workload
  const { data: manualWork } = await supabase
    .from('operation_items')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('handled_by', 'human')
    .in('status', ['new', 'triaging', 'assigned', 'executing', 'waiting'])

  const manualWorkload = manualWork?.length || 0

  // Guarantee stability (percentage of active guarantees)
  const { data: guarantees } = await supabase
    .from('guarantees')
    .select('status')
    .eq('organization_id', organizationId)

  const activeGuarantees = guarantees?.filter(g => g.status === 'active').length || 0
  const totalGuarantees = guarantees?.length || 1
  const guaranteeStability = activeGuarantees / totalGuarantees

  // Prevention rate (prevented events / total predicted events)
  const { data: predictedEvents } = await supabase
    .from('predicted_events')
    .select('status')
    .eq('organization_id', organizationId)
    .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())

  const prevented = predictedEvents?.filter(e => e.status === 'prevented').length || 0
  const total = predictedEvents?.length || 1
  const preventionRate = prevented / total

  // Predictability (1 - risk_score)
  const predictability = 1 - state.riskScore

  return {
    unexpected_spend: unexpectedSpendValue,
    unresolved_operations: unresolvedOperations,
    manual_workload: manualWorkload,
    guarantee_stability: guaranteeStability,
    prevention_rate: preventionRate,
    predictability,
  }
}

/**
 * Update current values for all objectives
 */
export async function updateObjectiveCurrentValues(organizationId: string): Promise<void> {
  const supabase = await createClient()

  const metrics = await calculateCurrentMetrics(organizationId)
  const objectives = await getControlObjectives(organizationId)

  for (const objective of objectives) {
    await supabase
      .from('control_objectives')
      .update({
        current_value: metrics[objective.metricName],
      })
      .eq('id', objective.id)
  }
}

// Helper functions

function mapToControlObjective(row: any): ControlObjective {
  return {
    id: row.id,
    organizationId: row.organization_id,
    objectiveType: row.objective_type,
    metricName: row.metric_name,
    targetValue: row.target_value ? parseFloat(row.target_value) : undefined,
    currentValue: parseFloat(row.current_value),
    priority: row.priority,
    enabled: row.enabled,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
