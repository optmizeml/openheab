/**
 * ECONOMIC CONTROL ENGINE - OrgStateSnapshot
 * 
 * PHASE 1: Daily snapshots of organizational state
 */

import { createClient } from '@/lib/supabase/server'

export interface OrgStateSnapshot {
  id: string
  organizationId: string
  timestamp: Date
  subscriptionSpend: number
  recurringCommitments: number
  vendorCount: number
  operationalLoad: number
  predictedLoad7d: number
  predictedSpend30d: number
  riskScore: number // 0-1
  efficiencyScore: number // 0-1
  metadata: Record<string, any>
  createdAt: Date
}

/**
 * Generate daily state snapshot
 */
export async function generateStateSnapshot(organizationId: string): Promise<OrgStateSnapshot> {
  const supabase = await createClient()

  // Calculate subscription spend (from action records or value ledger)
  const { data: spendData } = await supabase
    .from('value_ledger')
    .select('value_amount, goals!inner(organization_id)')
    .eq('goals.organization_id', organizationId)
    .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()) // Last 30 days

  const subscriptionSpend = spendData?.reduce((sum, entry) => sum + (entry.value_amount || 0), 0) || 0

  // Count recurring commitments (active responsibilities/guarantees)
  const { data: commitments } = await supabase
    .from('responsibilities')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('state', 'stable')

  const recurringCommitments = commitments?.length || 0

  // Count vendors
  const { data: vendors } = await supabase
    .from('org_vendor_connections')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'connected')

  const vendorCount = vendors?.length || 0

  // Count operational load (active operation items)
  const { data: operations } = await supabase
    .from('operation_items')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .in('status', ['new', 'triaging', 'assigned', 'executing', 'waiting'])

  const operationalLoad = operations?.length || 0

  // Predict load 7 days (from predicted events)
  const { data: predictedEvents } = await supabase
    .from('predicted_events')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .in('status', ['watching', 'intervening'])
    .lte('expected_occurrence_at', new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString())

  const predictedLoad7d = predictedEvents?.length || 0

  // Predict spend 30 days (from predicted events and historical patterns)
  const predictedSpend30d = calculatePredictedSpend(organizationId, subscriptionSpend)

  // Calculate risk score
  const riskScore = calculateRiskScore(organizationId, operationalLoad, predictedLoad7d)

  // Calculate efficiency score
  const efficiencyScore = calculateEfficiencyScore(organizationId, operationalLoad, recurringCommitments)

  // Create snapshot
  const { data, error } = await supabase
    .from('org_state_snapshots')
    .insert({
      organization_id: organizationId,
      subscription_spend: subscriptionSpend,
      recurring_commitments: recurringCommitments,
      vendor_count: vendorCount,
      operational_load: operationalLoad,
      predicted_load_7d: predictedLoad7d,
      predicted_spend_30d: predictedSpend30d,
      risk_score: riskScore,
      efficiency_score: efficiencyScore,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create state snapshot: ${error.message}`)
  }

  return mapToOrgStateSnapshot(data)
}

/**
 * Get latest state snapshot
 */
export async function getLatestStateSnapshot(organizationId: string): Promise<OrgStateSnapshot | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('org_state_snapshots')
    .select('*')
    .eq('organization_id', organizationId)
    .order('timestamp', { ascending: false })
    .limit(1)
    .single()

  if (error || !data) {
    return null
  }

  return mapToOrgStateSnapshot(data)
}

/**
 * Get state trend (compare current vs previous)
 */
export async function getStateTrend(
  organizationId: string,
  days: number = 30
): Promise<{
  spendTrend: number // Percentage change
  loadTrend: number
  riskTrend: number
  efficiencyTrend: number
}> {
  const supabase = await createClient()

  const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

  const { data: snapshots } = await supabase
    .from('org_state_snapshots')
    .select('*')
    .eq('organization_id', organizationId)
    .gte('timestamp', cutoffDate.toISOString())
    .order('timestamp', { ascending: true })

  if (!snapshots || snapshots.length < 2) {
    return {
      spendTrend: 0,
      loadTrend: 0,
      riskTrend: 0,
      efficiencyTrend: 0,
    }
  }

  const first = snapshots[0]
  const last = snapshots[snapshots.length - 1]

  const spendTrend = calculatePercentageChange(first.subscription_spend, last.subscription_spend)
  const loadTrend = calculatePercentageChange(first.operational_load, last.operational_load)
  const riskTrend = calculatePercentageChange(first.risk_score, last.risk_score)
  const efficiencyTrend = calculatePercentageChange(first.efficiency_score, last.efficiency_score)

  return {
    spendTrend,
    loadTrend,
    riskTrend,
    efficiencyTrend,
  }
}

// Helper functions

function calculatePredictedSpend(organizationId: string, currentSpend: number): number {
  // Simple prediction: assume current monthly spend continues
  // Would be enhanced with historical patterns and predicted events
  return currentSpend
}

function calculateRiskScore(
  organizationId: string,
  operationalLoad: number,
  predictedLoad7d: number
): number {
  // Risk increases with operational load and predicted load
  const loadRisk = Math.min((operationalLoad + predictedLoad7d) / 20, 1) // Normalize to 0-1
  return loadRisk
}

function calculateEfficiencyScore(
  organizationId: string,
  operationalLoad: number,
  recurringCommitments: number
): number {
  // Efficiency = commitments / (load + 1) - more commitments with less load = higher efficiency
  if (recurringCommitments === 0) return 0.5
  const efficiency = Math.min(recurringCommitments / (operationalLoad + 1), 1)
  return efficiency
}

function calculatePercentageChange(oldValue: number, newValue: number): number {
  if (oldValue === 0) return newValue > 0 ? 100 : 0
  return ((newValue - oldValue) / oldValue) * 100
}

function mapToOrgStateSnapshot(row: any): OrgStateSnapshot {
  return {
    id: row.id,
    organizationId: row.organization_id,
    timestamp: new Date(row.timestamp),
    subscriptionSpend: parseFloat(row.subscription_spend),
    recurringCommitments: row.recurring_commitments,
    vendorCount: row.vendor_count,
    operationalLoad: row.operational_load,
    predictedLoad7d: row.predicted_load_7d,
    predictedSpend30d: parseFloat(row.predicted_spend_30d),
    riskScore: parseFloat(row.risk_score),
    efficiencyScore: parseFloat(row.efficiency_score),
    metadata: row.metadata || {},
    createdAt: new Date(row.created_at),
  }
}
