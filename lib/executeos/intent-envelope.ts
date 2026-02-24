/**
 * Intent Envelope — single contract for every user submission (Step 1).
 * Every user action maps to an explicit, logged Intent.
 */

export type IntentSource =
  | 'chat_input'
  | 'chip'
  | 'widget'
  | 'command'
  | 'resume_button'

export interface IntentUIContext {
  selectedTab?: string
  visibleThread?: string | null
  visibleGoal?: string | null
  lastEventId?: string | null
}

export interface IntentEnvelope {
  /** Original user text */
  userText: string
  /** Post-processing normalized text */
  normalizedText?: string
  source: IntentSource
  threadId?: string | null
  goalId?: string | null
  runId?: string | null
  uiContext?: IntentUIContext
  timestamp: string
  clientActionId: string
  confidenceDialSetting?: number
  autopilotMode?: string
  strictMode?: boolean
}

const SOURCES: IntentSource[] = ['chat_input', 'chip', 'widget', 'command', 'resume_button']

export function isIntentEnvelope(obj: unknown): obj is IntentEnvelope {
  if (!obj || typeof obj !== 'object') return false
  const o = obj as Record<string, unknown>
  return (
    typeof o.userText === 'string' &&
    SOURCES.includes(o.source as IntentSource) &&
    typeof o.timestamp === 'string' &&
    typeof o.clientActionId === 'string'
  )
}

export function createIntentEnvelope(
  partial: Partial<IntentEnvelope> & Pick<IntentEnvelope, 'userText' | 'source'>
): IntentEnvelope {
  const userText = partial.userText ?? ''
  const normalizedText = userText.trim()
  return {
    userText,
    normalizedText,
    source: partial.source,
    threadId: partial.threadId ?? null,
    goalId: partial.goalId ?? null,
    runId: partial.runId ?? null,
    uiContext: partial.uiContext ?? {},
    timestamp: partial.timestamp ?? new Date().toISOString(),
    clientActionId: partial.clientActionId ?? (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `client_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`),
    confidenceDialSetting: partial.confidenceDialSetting,
    autopilotMode: partial.autopilotMode,
    strictMode: partial.strictMode ?? false,
  }
}

/** Validation: source !== chat_input and userText empty → invalid */
export function validateEnvelopeForExecute(envelope: IntentEnvelope): { ok: true } | { ok: false; code: string; message: string } {
  if (envelope.source !== 'chat_input' && !(envelope.userText?.trim?.() || envelope.normalizedText?.trim?.())) {
    return { ok: false, code: 'EMPTY_INTENT', message: 'Non-chat submissions must include userText.' }
  }
  return { ok: true }
}
