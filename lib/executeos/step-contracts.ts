/**
 * Step contracts: explicit inputs/outputs and preconditions per step.
 * Emitted before execution; if preconditions missing, we pause with MISSING_PRECONDITION (no drift).
 */

import type { PlanStepCanonical } from './types/canonical'

export type StepContractType = 'NATIVE' | 'BROWSER' | 'OPEN_WORLD' | 'ASSISTED' | 'DELEGATED'

export interface StepContract {
  id: string
  title: string
  type: StepContractType
  preconditions: string[]
  requiredProof: Array<{ type: string; description: string }>
  successCriteria: string
  failureRecovery: string
  /** When set, run must pause with reasonCode MISSING_PRECONDITION until satisfied */
  missingPreconditions?: string[]
}

export type ResolutionMethod = 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'

export interface ResolutionLike {
  method: ResolutionMethod
  capability?: string
  instructions?: string
}

function stepTypeFromResolution(resolution: ResolutionLike, step: PlanStepCanonical): StepContractType {
  if (resolution.method === 'browser') return 'BROWSER'
  if (resolution.method === 'native') return 'NATIVE'
  if (resolution.method === 'assisted') return 'ASSISTED'
  if (resolution.method === 'delegated') return 'DELEGATED'
  if (resolution.method === 'cognitive') return 'ASSISTED'
  const cap = (step.action?.type ?? '').toLowerCase()
  if (cap.includes('browser') || cap.includes('open_world')) return 'OPEN_WORLD'
  return 'NATIVE'
}

function preconditionsForType(type: StepContractType): string[] {
  switch (type) {
    case 'BROWSER':
    case 'OPEN_WORLD':
      return ['paired_browser', 'has_introspection']
    case 'NATIVE':
      return []
    case 'ASSISTED':
    case 'DELEGATED':
      return []
    default:
      return []
  }
}

function requiredProofForType(type: StepContractType, step: PlanStepCanonical): Array<{ type: string; description: string }> {
  switch (type) {
    case 'BROWSER':
    case 'OPEN_WORLD':
      return [
        { type: 'url', description: 'Final URL after action' },
        { type: 'screenshot', description: 'Screenshot or DOM snapshot' },
      ]
    case 'NATIVE':
      return [{ type: 'eventId', description: 'Execution event or receipt' }]
    default:
      return []
  }
}

/**
 * Build a step contract from a plan step and its capability resolution.
 */
export function buildStepContract(
  step: PlanStepCanonical,
  resolution: ResolutionLike,
  _executionMode: 'assist' | 'execute'
): StepContract {
  const type = stepTypeFromResolution(resolution, step)
  const preconditions = preconditionsForType(type)
  const requiredProof = requiredProofForType(type, step)
  const title = step.title || step.description || 'Untitled step'
  const successCriteria = type === 'BROWSER' || type === 'OPEN_WORLD'
    ? 'Page action completed with URL and screenshot or DOM proof.'
    : type === 'NATIVE'
      ? 'Action completed with receipt or event id.'
      : 'User completed the step or delegated task.'
  const failureRecovery = type === 'BROWSER' || type === 'OPEN_WORLD'
    ? 'Pair your browser in Settings → Connectors → Browser. Open the page in your paired browser, then click Continue.'
    : 'Check the step requirements and try again, or click Continue after completing manually.'

  return {
    id: step.id,
    title,
    type,
    preconditions,
    requiredProof,
    successCriteria,
    failureRecovery,
  }
}

/**
 * Check which preconditions are missing (e.g. for browser: paired_browser, has_introspection).
 * Returns list of missing precondition codes so caller can pause and emit user_input_requested.
 */
export function checkPreconditions(
  contract: StepContract,
  context: { pairedBrowser?: boolean; hasIntrospection?: boolean }
): string[] {
  const missing: string[] = []
  if (contract.preconditions.includes('paired_browser') && !context.pairedBrowser) {
    missing.push('paired_browser')
  }
  if (contract.preconditions.includes('has_introspection') && !context.hasIntrospection) {
    missing.push('has_introspection')
  }
  return missing
}
