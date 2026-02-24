/**
 * MDCE — Step Continuation Planner
 * Max 1 step per cycle; prefer non-destructive; reuse TAPL when possible.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { DelegatedCompletionSessionRow } from './types'
import type { OperationalState } from '@/lib/standard/state-primitive'
import type { PlanEngineOutput, ExecutionPlanStep } from '@/lib/execution/plan/plan-engine'
import { proposePlans } from '@/lib/agents/proposal/proposal-engine'
import { validateProposedPlan } from '@/lib/agents/proposal/proposal-validator'
import type { ProposalContext } from '@/lib/agents/proposal/types'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { getScopesForDevice, getScopesForConnection, getAllowedActionKeys } from '@/lib/execution/scopes'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'
import type { AttentionLevel } from '@/lib/attention/attention-level'

const NON_DESTRUCTIVE_ACTION_KEYS = ['comment', 'note', 'message', 'attach_reference', 'repair_drift']

export interface ContinuationDecision {
  shouldExecute: boolean
  plan?: PlanEngineOutput
  reasonCode?: string
}

/**
 * Build a continuation plan: at most 1 step, prefer non-destructive.
 * Destructive only when attentionLevel === 'delegate' AND finality firm AND confidence high.
 */
export async function planContinuationStep(
  supabase: SupabaseClient,
  session: DelegatedCompletionSessionRow,
  operationalState: OperationalState | null,
  attentionLevel: AttentionLevel,
  context: {
    guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted'
    scopeBindings: { scopeId: string; enabled: boolean; allowedPlanes: string[]; allowedActionKeys: string[] }[]
    scopeAllowedPlanes: ExecutionPlane[]
    availablePlanes: ExecutionPlane[]
    connectionId: string | null
    runtimeNodeAvailable: boolean
  }
): Promise<ContinuationDecision> {
  if (!operationalState) {
    return { shouldExecute: false, reasonCode: 'no_state' }
  }

  const behaviorMode: ProposalContext['behaviorMode'] = attentionLevel === 'delegate' ? 'delegated' : attentionLevel === 'rely' ? 'passive' : 'assisted'
  const proposalCtx: ProposalContext = {
    orgId: session.organization_id,
    subjectType: session.subject_type,
    subjectFingerprint: session.subject_fingerprint,
    behaviorMode,
    attentionLevel,
    operationalState,
    intent: null,
    diffResult: null,
    bindings: undefined,
    availablePlanes: context.availablePlanes,
    scopeAllowedPlanes: context.scopeAllowedPlanes,
    scopeBindings: context.scopeBindings,
    guardianMode: context.guardianMode,
    budgetsSummary: null,
    providerHealth: null,
    tabContextHash: null,
    expectedTabContextHash: null,
    connectionId: context.connectionId ?? undefined,
    runtimeNodeAvailable: context.runtimeNodeAvailable,
  }

  const proposals = await proposePlans(proposalCtx, supabase)
  const allowedActionKeys = getAllowedActionKeys(context.scopeBindings)

  // Prefer non-destructive; for rely, only non-destructive
  const allowDestructive = attentionLevel === 'delegate' && operationalState.finality === 'firm'
  let bestPlan: PlanEngineOutput | null = null

  for (const proposal of proposals) {
    const validation = await validateProposedPlan(proposal, proposalCtx, allowedActionKeys)
    if (!validation.ok) continue

    // Take at most 1 step
    const oneStep = proposal.steps.slice(0, 1)[0]
    if (!oneStep) continue

    if (!allowDestructive && !NON_DESTRUCTIVE_ACTION_KEYS.includes(oneStep.actionKey)) {
      continue
    }

    bestPlan = {
      plane: proposal.plane,
      steps: [oneStep],
      manualLoginRequired: false,
    }
    break
  }

  if (bestPlan) {
    return { shouldExecute: true, plan: bestPlan, reasonCode: 'continuation_planned' }
  }

  // Fallback: computeExecutionPlan and take 1 step
  try {
    const plan = await computeExecutionPlan({
      operational: operationalState,
      guardianMode: context.guardianMode,
      organizationId: session.organization_id,
      connectionId: context.connectionId,
      deviceId: null,
      runtimeNodeAvailable: context.runtimeNodeAvailable,
      scopeAllowedPlanes: context.scopeAllowedPlanes,
      intentExistsForSubject: true,
      behaviorMode,
    })
    if (plan.plane !== 'none' && plan.steps.length > 0) {
      const first = plan.steps[0]
      if (!allowDestructive && !NON_DESTRUCTIVE_ACTION_KEYS.includes(first.actionKey)) {
        return { shouldExecute: false, reasonCode: 'no_safe_step' }
      }
      return {
        shouldExecute: true,
        plan: { ...plan, steps: [first] },
        reasonCode: 'continuation_planned',
      }
    }
  } catch {
    // ignore
  }

  return { shouldExecute: false, reasonCode: 'no_plan' }
}
