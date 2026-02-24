/**
 * TAPL — Deterministic Proposal Engine
 * 
 * Generates ranked plan proposals. Never bypasses protocol gates.
 * Always includes at least one safe fallback proposal.
 */

import type { ProposedPlan, ProposalContext, ProposalRationaleCode, ProposalRejectionRiskCode } from './types'
import type { ExecutionPlane, ExecutionPlanStep } from '@/lib/execution/plan/plan-engine'
import type { SupabaseClient } from '@supabase/supabase-js'
import { pickSkill } from '@/lib/skills/picker'
import { instantiatePlanFromSkill } from '@/lib/skills/instantiate'
import { isSafeModeEnabled, isActionAllowedInSafeMode } from '@/lib/execution/safe-mode'

const MAX_STEPS = 30
const BUDGET_WARNING_THRESHOLD = 0.8 // 80%

/**
 * Generate ranked plan proposals for context.
 * Deterministic: same inputs produce same outputs.
 */
export async function proposePlans(
  ctx: ProposalContext,
  supabase: SupabaseClient
): Promise<ProposedPlan[]> {
  const proposals: ProposedPlan[] = []

  // Safe fallback proposal (always included)
  const safeFallback = createSafeFallbackPlan(ctx)
  proposals.push(safeFallback)

  // If no operational state, only return safe fallback
  if (!ctx.operationalState) {
    return proposals
  }

  // Check if we should avoid proposing (degraded/unsafe/halted/safe mode)
  if (ctx.guardianMode === 'unsafe' || ctx.guardianMode === 'halted') {
    return proposals // Only safe fallback
  }
  
  // Safe mode: only non-destructive proposals
  const safeModeActive = isSafeModeEnabled()
  
  // Check SLO budget (would be checked in validator, but avoid proposing if breached)
  try {
    const { isExecutionWithinSLO } = await import('@/lib/execution/slo')
    const sloOk = await isExecutionWithinSLO(ctx.orgId).catch(() => true)
    if (!sloOk) {
      return proposals // Only safe fallback if SLO breached
    }
  } catch {
    // SLO check failed, continue
  }

  // Try skill-based proposal (skip if safe mode and skill has destructive actions)
  if (ctx.operationalState && ctx.behaviorMode >= 'assisted') {
    const skillProposal = await trySkillProposal(ctx, supabase)
    if (skillProposal) {
      // Filter out destructive actions if safe mode
      if (safeModeActive) {
        const filteredSteps = skillProposal.steps.filter((step) => isActionAllowedInSafeMode(step.actionKey))
        if (filteredSteps.length > 0) {
          proposals.push({
            ...skillProposal,
            steps: filteredSteps,
            rejectionRiskCodes: [...skillProposal.rejectionRiskCodes, 'safe_mode_active'],
          })
        }
      } else {
        proposals.push(skillProposal)
      }
    }
  }

  // Try connector-based proposal (if stable + connected)
  if (ctx.availablePlanes.includes('connectors') && ctx.scopeAllowedPlanes.includes('connectors')) {
    const connectorProposal = tryConnectorProposal(ctx)
    if (connectorProposal) {
      // Connector proposals are typically non-destructive (repair_drift), so safe mode check not needed
      proposals.push(connectorProposal)
    }
  }

  // Try repair_drift proposal (if diffResult suggests repair)
  if (ctx.diffResult?.repairAllowed && ctx.diffResult.recommendedRepairPlane) {
    const repairProposal = tryRepairProposal(ctx)
    if (repairProposal) {
      proposals.push(repairProposal)
    }
  }

  // Sort by confidence (highest first)
  proposals.sort((a, b) => b.confidence - a.confidence)

  return proposals
}

/**
 * Create safe fallback plan (non-destructive, max 3 steps).
 */
function createSafeFallbackPlan(ctx: ProposalContext): ProposedPlan {
  const steps: ExecutionPlanStep[] = [
    {
      actionKey: 'comment',
      payload: {
        subjectType: ctx.subjectType,
        subjectFingerprint: ctx.subjectFingerprint,
        message: 'System is processing this outcome.',
      },
      nonDestructiveOnly: true,
    },
  ]

  // Prefer connectors if available, else sidecar, else runtime
  let plane: ExecutionPlane = 'none'
  if (ctx.availablePlanes.includes('connectors') && ctx.scopeAllowedPlanes.includes('connectors')) {
    plane = 'connectors'
  } else if (ctx.availablePlanes.includes('sidecar') && ctx.scopeAllowedPlanes.includes('sidecar')) {
    plane = 'sidecar'
  } else if (ctx.availablePlanes.includes('runtime_node') && ctx.runtimeNodeAvailable) {
    plane = 'runtime_node'
  }

  return {
    plane,
    steps,
    confidence: 0.5, // Safe fallback is always available but low confidence
    rationaleCodes: ['safe_fallback'],
    rejectionRiskCodes: [],
  }
}

/**
 * Try to propose plan from Operator Skill Library.
 */
async function trySkillProposal(
  ctx: ProposalContext,
  supabase: SupabaseClient
): Promise<ProposedPlan | null> {
  if (!ctx.operationalState) return null

  const triggerState = ctx.operationalState.state
  const desiredState = ctx.intent?.desiredState || ctx.operationalState.state

  const skillResult = await pickSkill(supabase, {
    orgId: ctx.orgId,
    subjectType: ctx.subjectType,
    triggerState,
    desiredState,
    behaviorMode: ctx.behaviorMode,
    scopes: ctx.scopeBindings,
    availablePlanes: ctx.availablePlanes,
  }).catch(() => null)

  if (!skillResult) return null

  // Instantiate plan from skill
  const instantiated = instantiatePlanFromSkill({
    skill: skillResult.skill,
    subjectFingerprint: ctx.subjectFingerprint,
    connectionId: ctx.connectionId,
    deviceId: undefined, // Would need deviceId from context if available
    nonDestructiveOnly: ctx.guardianMode === 'degraded',
  })
  if (!instantiated || instantiated.steps.length === 0 || instantiated.manualLoginRequired) return null

  // Check rejection risks
  const rejectionRisks: ProposalRejectionRiskCode[] = []
  if (ctx.guardianMode === 'degraded') {
    rejectionRisks.push('guardian_degraded')
  }
  if (ctx.budgetsSummary && ctx.budgetsSummary.percentUsed >= BUDGET_WARNING_THRESHOLD) {
    rejectionRisks.push('budget_near_limit')
  }

  return {
    plane: instantiated.plane as ExecutionPlane,
    steps: instantiated.steps.map((s) => ({
      actionKey: s.actionKey,
      payload: s.payload,
      nonDestructiveOnly: ctx.guardianMode === 'degraded',
    })),
    confidence: skillResult.skill.confidence,
    rationaleCodes: ['matches_skill'],
    rejectionRiskCodes: rejectionRisks,
    skillId: skillResult.skill.id,
    skillName: skillResult.skill.name,
  }
}

/**
 * Try connector-based proposal.
 */
function tryConnectorProposal(ctx: ProposalContext): ProposedPlan | null {
  if (!ctx.operationalState) return null

  // Check provider health
  const healthyProvider = ctx.providerHealth?.find((p) => !p.circuitBreakerOpen && !p.needsReauth)
  if (!healthyProvider && ctx.providerHealth && ctx.providerHealth.length > 0) {
    return null // No healthy providers
  }

  // Prefer non-destructive actions
  const steps: ExecutionPlanStep[] = [
    {
      actionKey: 'repair_drift',
      payload: {
        subjectType: ctx.subjectType,
        subjectFingerprint: ctx.subjectFingerprint,
        targetState: ctx.operationalState.state,
      },
      nonDestructiveOnly: ctx.guardianMode === 'degraded',
    },
  ]

  const rejectionRisks: ProposalRejectionRiskCode[] = []
  if (healthyProvider?.circuitBreakerOpen) {
    rejectionRisks.push('provider_unhealthy')
  }
  if (healthyProvider?.needsReauth) {
    rejectionRisks.push('provider_unhealthy')
  }

  return {
    plane: 'connectors',
    steps,
    confidence: 0.7,
    rationaleCodes: ['connector_stable', 'non_destructive_preferred'],
    rejectionRiskCodes: rejectionRisks,
  }
}

/**
 * Try repair_drift proposal.
 */
function tryRepairProposal(ctx: ProposalContext): ProposedPlan | null {
  if (!ctx.diffResult?.repairAllowed || !ctx.diffResult.recommendedRepairPlane) {
    return null
  }

  const plane = ctx.diffResult.recommendedRepairPlane as ExecutionPlane
  if (!ctx.availablePlanes.includes(plane) || !ctx.scopeAllowedPlanes.includes(plane)) {
    return null
  }

  const steps: ExecutionPlanStep[] = [
    {
      actionKey: 'repair_drift',
      payload: {
        subjectType: ctx.subjectType,
        subjectFingerprint: ctx.subjectFingerprint,
        targetState: ctx.operationalState?.state || '',
      },
      nonDestructiveOnly: ctx.guardianMode === 'degraded',
    },
  ]

  return {
    plane,
    steps,
    confidence: 0.8,
    rationaleCodes: ['repair_drift'],
    rejectionRiskCodes: [],
  }
}
