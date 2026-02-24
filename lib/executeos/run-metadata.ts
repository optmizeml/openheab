/**
 * Type-safe run metadata: selectedAction, intentReceipt, intentText.
 * Persisted on execution_runs.metadata so engine, resume, trace, and UI share one source of truth.
 */

import type { SelectedAction } from './action-selector'

export type RunMetadata = {
  selectedAction?: SelectedAction
  intentReceipt?: {
    parsedGoal?: string
    domain?: string
    mode?: string
    confidence?: unknown
    needsClarification?: boolean
  }
  intentText?: string
  [k: string]: unknown
}

const VALID_ACTION_KINDS = [
  'research',
  'recommend_options',
  'create_content',
  'automate_browser',
  'workflow',
  'execute_known_capability',
  'clarify',
] as const

function isSelectedAction(v: unknown): v is SelectedAction {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  const kind = o.kind
  if (typeof kind !== 'string' || !VALID_ACTION_KINDS.includes(kind as any)) return false
  if (kind === 'research') return o.depth === 'quick' || o.depth === 'deep'
  if (kind === 'automate_browser') return o.autonomy === 'full' || o.autonomy === 'assisted'
  if (kind === 'execute_known_capability') return typeof o.capabilityId === 'string'
  if (kind === 'clarify') return typeof o.question === 'string'
  return true
}

/**
 * Safely read selectedAction from run metadata (e.g. from DB JSON).
 * Returns null if missing or invalid.
 */
export function getRunSelectedAction(metadata: unknown): SelectedAction | null {
  if (!metadata || typeof metadata !== 'object') return null
  const m = metadata as Record<string, unknown>
  const action = m.selectedAction
  if (!action || !isSelectedAction(action)) return null
  return action
}

/**
 * Return new RunMetadata with selectedAction set. Does not mutate input.
 */
export function setRunSelectedAction(metadata: unknown, action: SelectedAction): RunMetadata {
  const base = (metadata && typeof metadata === 'object' && !Array.isArray(metadata))
    ? { ...(metadata as Record<string, unknown>) }
    : {}
  return { ...base, selectedAction: action } as RunMetadata
}

/**
 * Build full run metadata for a new run: selectedAction + intentReceipt + intentText.
 */
export function buildRunMetadata(options: {
  selectedAction?: SelectedAction
  intentReceipt?: RunMetadata['intentReceipt']
  intentText?: string
  existing?: unknown
}): RunMetadata {
  const existing = (options.existing && typeof options.existing === 'object' && !Array.isArray(options.existing))
    ? (options.existing as Record<string, unknown>)
    : {}
  return {
    ...existing,
    ...(options.selectedAction != null && { selectedAction: options.selectedAction }),
    ...(options.intentReceipt != null && { intentReceipt: options.intentReceipt }),
    ...(options.intentText != null && { intentText: options.intentText }),
  } as RunMetadata
}
