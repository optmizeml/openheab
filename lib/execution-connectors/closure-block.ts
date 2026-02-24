/**
 * ZERO-TOUCH CONNECTORS — Closure Block Standard
 *
 * Deterministic, privacy-safe proof note for external systems (Jira/Zendesk/Slack).
 * No PII, no timestamps inside block, no marketing language.
 */

import { createHash } from 'crypto'

export type ClosureFinality = 'soft' | 'firm' | 'irreversible'
export type ClosureReliance = 'advisory' | 'safe_to_rely' | 'must_rely'
export type AuthorityStage = 'advisory' | 'blocking' | 'native'

export interface ClosureBlockInput {
  executionEventId: string
  state: string
  finality: ClosureFinality
  canonical: boolean
  assumed: boolean
  reliance: ClosureReliance
  authorityStage: AuthorityStage
  receiptHash?: string | null
  settlementId?: string | null
  verifyUrl: string
}

export interface ClosureBlock {
  text: string
  compact: string
  hash: string
}

const MAX_CLOSURE_LENGTH = 1200

const BANNED_WORDS = [
  'platform',
  'product',
  'integrate',
  'integration',
  'dashboard',
  'feature',
  'ai',
  'machine learning',
  'sign up',
  'signup',
  'book',
  'call',
  'sales',
  'upgrade',
  'trial',
  'demo',
  'pricing',
  'customer',
]

const PII_PATTERNS = [
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // email
  /[£$€]\s*\d+([.,]\d+)?/, // currency
  /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // credit card
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN
  /\b\d{6,}\b/, // long numbers (allow execution_event_id format YYYYMMDD-... elsewhere)
]

const EXECUTION_EVENT_ID_OK = /^\d{8}-[a-zA-Z0-9-]+$/ // e.g. 20250101-abc-123

/**
 * Derive "what you should do" indicator from finality, state, reliance.
 */
export function deriveActionIndicator(
  finality: ClosureFinality,
  state: string,
  reliance: ClosureReliance
): string {
  const stateLower = (state || '').toLowerCase()
  if (stateLower.includes('conflict') || stateLower.includes('dispute') || stateLower.includes('contradiction')) {
    return 'Pause processing.'
  }
  if (reliance === 'must_rely') {
    return 'Do not re-verify.'
  }
  if (finality === 'irreversible') {
    return 'No action required.'
  }
  if (finality === 'firm') {
    return 'You may proceed normally.'
  }
  if (finality === 'soft') {
    return 'Wait for confirmation.'
  }
  return 'Wait for confirmation.'
}

/**
 * Build one-sentence operational statement from state/finality (deterministic, no PII).
 */
function buildOperationalStatement(input: ClosureBlockInput): string {
  const stateLower = (input.state || '').toLowerCase()
  if (stateLower.includes('conflict') || stateLower.includes('dispute')) {
    return 'The parties disagree. Do not proceed until resolved.'
  }
  const finality = input.finality
  if (finality === 'irreversible') {
    return 'This outcome is final and cannot be reversed.'
  }
  if (finality === 'firm') {
    return 'This outcome is confirmed and cannot be changed.'
  }
  return 'This outcome is pending confirmation.'
}

/**
 * Build reference block lines (fixed format, deterministic).
 */
function buildReferenceBlock(input: ClosureBlockInput): string[] {
  const lines = ['REFERENCE']
  lines.push(`Event: ${input.executionEventId}`)
  lines.push(`State: ${input.state}`)
  lines.push(`Finality: ${input.finality}`)
  lines.push(`Canonical: ${input.canonical}`)
  lines.push(`Verify: ${input.verifyUrl}`)
  lines.push(`Hash: ${input.receiptHash ?? ''}`)
  if (input.settlementId) {
    lines.push(`Settlement: ${input.settlementId}`)
  }
  return lines
}

/**
 * Build full text (statement + action + responsibility line if must_rely + reference block).
 */
export function buildClosureBlock(input: ClosureBlockInput): ClosureBlock {
  const statement = buildOperationalStatement(input)
  const actionIndicator = deriveActionIndicator(input.finality, input.state, input.reliance)
  const refLines = buildReferenceBlock(input)

  const bodyLines: string[] = [statement, `What you should do: ${actionIndicator}`]
  if (input.reliance === 'must_rely') {
    bodyLines.push('Independent re-verification creates liability for your system.')
  }
  bodyLines.push('')
  bodyLines.push(refLines.join('\n'))

  const text = bodyLines.join('\n')
  const compactLines = [statement, refLines.join('\n')]
  const compact = compactLines.join('\n')

  const toHash = text.trim().replace(/\r\n/g, '\n')
  const hash = createHash('sha256').update(toHash, 'utf8').digest('hex')

  const validation = validateClosureBlockNoPII(text)
  if (!validation.ok) {
    throw new Error(`Closure block validation failed: ${validation.reason}`)
  }

  return { text, compact, hash }
}

/**
 * Validate closure block contains no PII and no banned words; max length enforced.
 */
export function validateClosureBlockNoPII(text: string): { ok: boolean; reason?: string } {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, reason: 'empty' }
  }
  if (text.length > MAX_CLOSURE_LENGTH) {
    return { ok: false, reason: 'max_length_exceeded' }
  }

  const normalized = text.trim().replace(/\s+/g, ' ')
  const lower = normalized.toLowerCase()

  for (const word of BANNED_WORDS) {
    const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    if (re.test(normalized)) {
      return { ok: false, reason: 'banned_word' }
    }
  }

  const lines = text.split(/\r?\n/)
  for (const line of lines) {
    const withoutLabel = line.replace(/^(Event|State|Finality|Canonical|Verify|Hash|Settlement):\s*/i, '')
    for (const pattern of PII_PATTERNS) {
      const match = withoutLabel.match(pattern)
      if (match) {
        const val = match[0]
        if (EXECUTION_EVENT_ID_OK.test(val)) continue
        if (/^\d+$/.test(val) && val.length <= 8) continue
        return { ok: false, reason: 'pii_detected' }
      }
    }
  }

  if (/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/.test(normalized)) {
    return { ok: false, reason: 'pii_detected' }
  }
  if (/[£$€]\s*\d+([.,]\d+)?/.test(normalized)) {
    return { ok: false, reason: 'pii_detected' }
  }
  if (/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/.test(normalized)) {
    return { ok: false, reason: 'pii_detected' }
  }
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(normalized)) {
    return { ok: false, reason: 'pii_detected' }
  }
  const longNum = normalized.match(/\b\d{6,}\b/g)
  if (longNum) {
    for (const n of longNum) {
      if (EXECUTION_EVENT_ID_OK.test(n)) continue
      if (n.length >= 8 && new RegExp(`${n}-[a-zA-Z0-9-]+`).test(normalized)) continue
      return { ok: false, reason: 'pii_detected' }
    }
  }

  return { ok: true }
}
