/**
 * NETWORK PROPAGATION ENGINE — Workflow Risk & Requirement State
 * Computed from verified_workflows, fallback_cost_metrics, trust tier, violations.
 */

import { createClient } from '@/lib/supabase/server'
import { getWorkflowRequirements } from '@/lib/propagation/verified-workflow'
import { calculateFallbackCost } from '@/lib/propagation/fallback-cost'
import { getTrustTier } from '@/lib/ecosystem/trust-tiers'

export type WorkflowRiskLevel = 'low' | 'medium' | 'high' | 'critical'

export interface WorkflowRequirementState {
  recommended: boolean
  required: boolean
  gateMode: boolean
  risk: WorkflowRiskLevel
  reasonCodes: string[]
  computedAt: string
}

const FALLBACK_COST_THRESHOLD = 25
const DISPUTE_PROB_THRESHOLD = 0.1
const VIOLATIONS_REQUIRED_THRESHOLD = 3
const GATE_MODE_RISK_MIN: WorkflowRiskLevel = 'high'

const RISK_ORDER: WorkflowRiskLevel[] = ['low', 'medium', 'high', 'critical']
function bumpRisk(risk: WorkflowRiskLevel, by: number = 1): WorkflowRiskLevel {
  const i = RISK_ORDER.indexOf(risk)
  const next = Math.min(i + by, RISK_ORDER.length - 1)
  return RISK_ORDER[next]
}

/**
 * Compute workflow requirement state from verified config, cost metrics, org tier, violations.
 */
export async function computeWorkflowRequirementState(params: {
  system: string
  workflowName: string
  organizationId?: string
  moneyMovingOrAccessGranting?: boolean
}): Promise<WorkflowRequirementState> {
  const { system, workflowName, organizationId, moneyMovingOrAccessGranting } = params
  const reasonCodes: string[] = []
  const supabase = await createClient()

  const workflow = await getWorkflowRequirements(system, workflowName)
  const behavior = workflow?.behaviorWithoutVerification ?? 'manual_review'

  let risk: WorkflowRiskLevel =
    behavior === 'manual_review' ? 'medium' : behavior === 'delay' ? 'high' : 'critical'
  if (behavior === 'manual_review') reasonCodes.push('BEHAVIOR_MANUAL_REVIEW')
  if (behavior === 'delay') reasonCodes.push('BEHAVIOR_DELAY')
  if (behavior === 'reject') reasonCodes.push('BEHAVIOR_REJECT')

  const fallback = await calculateFallbackCost(system, workflowName)
  const costTotal = fallback.costPerRequestExtra
  const disputeProb = fallback.historicalDisputeProbability
  if (costTotal >= FALLBACK_COST_THRESHOLD) {
    risk = bumpRisk(risk, 1)
    reasonCodes.push('FALLBACK_COST_HIGH')
  }
  if (disputeProb >= DISPUTE_PROB_THRESHOLD) {
    risk = bumpRisk(risk, 1)
    reasonCodes.push('DISPUTE_PROB_HIGH')
  }
  if (moneyMovingOrAccessGranting) {
    risk = bumpRisk(risk, 1)
    reasonCodes.push('MONEY_OR_ACCESS')
  }

  let violationsLast30d = 0
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  let violationsQuery = supabase
    .from('operational_violations')
    .select('id')
    .eq('external_system', system)
    .eq('workflow_name', workflowName)
    .gte('created_at', since.toISOString())
  if (organizationId) {
    violationsQuery = violationsQuery.eq('organization_id', organizationId)
  }
  const { data: violationRows } = await violationsQuery
  violationsLast30d = violationRows?.length ?? 0
  if (violationsLast30d >= VIOLATIONS_REQUIRED_THRESHOLD) {
    reasonCodes.push('VIOLATIONS_30D')
  }

  let orgTrustTier: string | null = null
  if (organizationId) {
    try {
      const tier = await getTrustTier(organizationId)
      orgTrustTier = tier.trustTier
    } catch {
      // ignore
    }
  }

  const defaultRequired = workflow?.defaultRequired === true
  const defaultGateMode = workflow?.defaultGateMode === true
  if (defaultRequired) reasonCodes.push('DEFAULT_REQUIRED')
  if (defaultGateMode) reasonCodes.push('DEFAULT_GATE')

  let required = defaultRequired || violationsLast30d >= VIOLATIONS_REQUIRED_THRESHOLD
  if (RISK_ORDER.indexOf(risk) >= RISK_ORDER.indexOf(GATE_MODE_RISK_MIN)) {
    reasonCodes.push('RISK_GATE')
  }
  const gateMode = defaultGateMode || RISK_ORDER.indexOf(risk) >= RISK_ORDER.indexOf(GATE_MODE_RISK_MIN)
  if (gateMode) {
    required = true
    reasonCodes.push('GATE_REQUIRED')
  }
  if (orgTrustTier === 'flagged') {
    required = true
    reasonCodes.push('ORG_FLAGGED')
  }

  const recommended = true

  return {
    recommended,
    required,
    gateMode,
    risk,
    reasonCodes: [...new Set(reasonCodes)],
    computedAt: new Date().toISOString(),
  }
}
