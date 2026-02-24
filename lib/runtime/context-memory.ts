/**
 * Per-org context memory for Jarvis: last intents, outcomes, blocked reason.
 * Used to resolve ambiguous prompts ("Fix that" -> last blocked/outcome).
 */

export interface IntentContext {
  intentId?: string
  summary: string
  subjectType?: string
  at: string
}

export interface OutcomeContext {
  executionEventId?: string
  status: 'completed' | 'blocked' | 'failed'
  summary: string
  at: string
}

export interface BlockedContext {
  reason: string
  approvalId?: string
  at: string
}

const CAP_INTENTS = 10
const CAP_OUTCOMES = 5
const CAP_BLOCKED = 1

const store = new Map<string, {
  intents: IntentContext[]
  outcomes: OutcomeContext[]
  lastBlocked: BlockedContext | null
}>()

function getOrg(organizationId: string) {
  let o = store.get(organizationId)
  if (!o) {
    o = { intents: [], outcomes: [], lastBlocked: null }
    store.set(organizationId, o)
  }
  return o
}

export function pushIntent(organizationId: string, ctx: IntentContext): void {
  const o = getOrg(organizationId)
  o.intents.unshift(ctx)
  if (o.intents.length > CAP_INTENTS) o.intents.pop()
}

export function pushOutcome(organizationId: string, ctx: OutcomeContext): void {
  const o = getOrg(organizationId)
  o.outcomes.unshift(ctx)
  if (o.outcomes.length > CAP_OUTCOMES) o.outcomes.pop()
}

export function setLastBlocked(organizationId: string, ctx: BlockedContext): void {
  const o = getOrg(organizationId)
  o.lastBlocked = ctx
}

export function getContext(organizationId: string): {
  lastIntents: IntentContext[]
  lastOutcomes: OutcomeContext[]
  lastBlocked: BlockedContext | null
} {
  const o = getOrg(organizationId)
  return {
    lastIntents: [...o.intents],
    lastOutcomes: [...o.outcomes],
    lastBlocked: o.lastBlocked,
  }
}
