/**
 * DETERMINISTIC PLANNER
 * 
 * Uses rules/heuristics (NOT LLM calls) to choose safe steps based on state + diff + intent.
 * This ensures the product works even if AI bubble pops.
 */

import type { Planner, PlannerInput, PlannerOutput, PlannerStep } from '../planner'
import type { DiffResult } from '@/lib/reality/diff-engine'

export class DeterministicPlanner implements Planner {
  name = 'deterministic'
  version = '1.0.0'

  async plan(input: PlannerInput): Promise<PlannerOutput> {
    const steps: PlannerStep[] = []
    let confidence = 0.7 // Moderate confidence for deterministic planner
    let explanation = 'Deterministic plan based on state analysis'

    // Rule 1: If drift detected, propose repair
    if (input.desiredEffect?.actionKey === 'repair_drift' || input.observedState) {
      const driftSteps = this.planRepairDrift(input)
      steps.push(...driftSteps)
      confidence = 0.8
      explanation = 'Repair drift detected — proposing repair steps'
    }

    // Rule 2: If intent exists for subject, propose completion steps
    if (input.desiredEffect && input.desiredEffect.actionKey !== 'repair_drift') {
      const intentSteps = this.planIntentCompletion(input)
      steps.push(...intentSteps)
      if (steps.length > 0) {
        confidence = 0.75
        explanation = `Proposing steps to achieve: ${input.desiredEffect.actionKey}`
      }
    }

    // Rule 3: If no specific intent, propose safe observation steps
    if (steps.length === 0) {
      const observationSteps = this.planObservation(input)
      steps.push(...observationSteps)
      confidence = 0.6
      explanation = 'No specific intent — proposing safe observation steps'
    }

    // Filter steps based on nonDestructiveOnly
    const filteredSteps = input.nonDestructiveOnly
      ? steps.filter((s) => this.isNonDestructive(s.actionKey))
      : steps

    // Limit to max 30 steps
    const finalSteps = filteredSteps.slice(0, 30)

    return {
      proposedSteps: finalSteps,
      confidence,
      explanation,
      plannerName: this.name,
      plannerVersion: this.version,
    }
  }

  private planRepairDrift(input: PlannerInput): PlannerStep[] {
    const steps: PlannerStep[] = []

    // Determine repair plane preference
    const preferredPlane = input.scopeAllowedPlanes.includes('connectors')
      ? 'connectors'
      : input.scopeAllowedPlanes.includes('sidecar')
      ? 'sidecar'
      : input.scopeAllowedPlanes[0] || 'none'

    if (preferredPlane === 'none') {
      return steps
    }

    // Propose repair step
    steps.push({
      actionKey: 'repair_drift',
      payload: {
        subjectType: input.subject.type,
        subjectFingerprint: input.subject.fingerprint,
        targetState: input.operationalState.state,
        preferredPlane,
      },
      nonDestructiveOnly: input.nonDestructiveOnly,
    })

    return steps
  }

  private planIntentCompletion(input: PlannerInput): PlannerStep[] {
    const steps: PlannerStep[] = []

    if (!input.desiredEffect) {
      return steps
    }

    // Map common action keys to safe steps
    const actionKey = input.desiredEffect.actionKey

    // Safe action mappings
    if (actionKey.startsWith('update_') || actionKey.startsWith('set_')) {
      steps.push({
        actionKey,
        payload: input.desiredEffect.payload || {},
        nonDestructiveOnly: input.nonDestructiveOnly || false,
      })
    } else if (actionKey === 'notify' || actionKey === 'alert') {
      steps.push({
        actionKey: 'notify',
        payload: {
          subjectType: input.subject.type,
          subjectFingerprint: input.subject.fingerprint,
          ...(input.desiredEffect.payload || {}),
        },
        nonDestructiveOnly: true,
      })
    } else if (this.isNonDestructive(actionKey)) {
      steps.push({
        actionKey,
        payload: input.desiredEffect.payload || {},
        nonDestructiveOnly: true,
      })
    }

    return steps
  }

  private planObservation(input: PlannerInput): PlannerStep[] {
    const steps: PlannerStep[] = []

    // Propose safe observation steps
    steps.push({
      actionKey: 'observe_state',
      payload: {
        subjectType: input.subject.type,
        subjectFingerprint: input.subject.fingerprint,
      },
      nonDestructiveOnly: true,
    })

    return steps
  }

  private isNonDestructive(actionKey: string): boolean {
    const nonDestructivePatterns = [
      'read',
      'get',
      'list',
      'observe',
      'notify',
      'alert',
      'check',
      'verify',
      'validate',
    ]

    return nonDestructivePatterns.some((pattern) => actionKey.includes(pattern))
  }
}
