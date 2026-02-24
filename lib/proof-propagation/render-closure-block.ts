/**
 * CLOSURE BLOCK RENDERER — APN v1.1
 * 
 * Renders a deterministic, privacy-safe closure block for proof publications.
 * Combines statement, action indicator, proof references, and optional APN nudge.
 */

import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { RelianceLevel } from '@/lib/reliance/reliance-engine'
import { validateReceiptArtifactNoPII } from '@/lib/oom/receipt-artifact'

/**
 * BANNED WORDS for closure block (non-marketing guarantee).
 * Reused from APN banned words list.
 */
const CLOSURE_BANNED_WORDS = [
  'executionos',
  'platform',
  'product',
  'integrate',
  'integration',
  'dashboard',
  'feature',
  'pricing',
  'trial',
  'demo',
  'sign up',
  'signup',
  'book',
  'call',
  'sales',
  'customer',
  'upgrade',
]

export interface ClosureBlockInput {
  statement: string
  actionIndicator: string
  reliance: RelianceLevel
  finality: SettlementFinality
  executionEventId: string
  verifyUrl: string
  receiptHash?: string | null
  apnLine?: string | null
}

/**
 * Render closure block (deterministic, plain text format).
 * 
 * Format:
 * CLOSURE
 * {statement}
 * What you should do: {actionIndicator}
 * Reference: Event {executionEventId}
 * Verify: {verifyUrl}
 * Receipt hash: {receiptHash}   (only if present)
 * {apnLine}                     (only if present)
 * 
 * If must_rely, includes extra line about independent re-verification.
 */
export function renderClosureBlock(input: ClosureBlockInput): string {
  const lines: string[] = []
  
  // Header
  lines.push('CLOSURE')
  
  // Statement
  lines.push(input.statement)
  
  // Action indicator
  lines.push(`What you should do: ${input.actionIndicator}`)
  
  // Reference
  lines.push(`Reference: Event ${input.executionEventId}`)
  
  // Verify URL
  lines.push(`Verify: ${input.verifyUrl}`)
  
  // Receipt hash (if present)
  if (input.receiptHash) {
    lines.push(`Receipt hash: ${input.receiptHash}`)
  }
  
  // Must-rely extra line
  if (input.reliance === 'must_rely') {
    lines.push('Independent re-verification is unnecessary during the reliance window.')
  }
  
  // APN line (if present)
  if (input.apnLine) {
    lines.push(input.apnLine)
  }
  
  const block = lines.join('\n')
  
  // Validate before returning
  const validation = sanitizeClosureBlock(block)
  if (!validation.ok) {
    throw new Error(`Closure block validation failed: ${validation.reason}`)
  }
  
  return block
}

/**
 * Sanitize and validate closure block.
 * Ensures no banned words, no PII, max length, stable whitespace.
 */
export function sanitizeClosureBlock(block: string): { ok: boolean; reason?: string } {
  if (!block || typeof block !== 'string') {
    return { ok: false, reason: 'validation_failed' }
  }
  
  // Max length check (500 chars)
  if (block.length > 500) {
    return { ok: false, reason: 'validation_failed' }
  }
  
  // Max 7 lines check
  const lineCount = block.split('\n').length
  if (lineCount > 7) {
    return { ok: false, reason: 'validation_failed' }
  }
  
  // Normalize whitespace (collapse multiple spaces, trim lines)
  const normalized = block
    .split('\n')
    .map(line => line.trim().replace(/\s+/g, ' '))
    .join('\n')
  
  // Banned words check
  const lowerBlock = normalized.toLowerCase()
  for (const banned of CLOSURE_BANNED_WORDS) {
    if (lowerBlock.includes(banned)) {
      return { ok: false, reason: 'validation_failed' }
    }
  }
  
  // PII patterns check (reuse from receipt artifact validation)
  const piiPatterns = [
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
    /\b\d{3}-\d{2}-\d{4}\b/, // SSN
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
    /\$\d+\.?\d*/, // Dollar amounts
    /\£\d+\.?\d*/, // Pound amounts
    /\€\d+\.?\d*/, // Euro amounts
    /\b(invoice|receipt|order|account)\s+#?\d{4,}\b/i, // Invoice/order numbers
    /\b\d{8,}\b/, // Long digit sequences (8+)
  ]
  
  for (const pattern of piiPatterns) {
    if (pattern.test(normalized)) {
      return { ok: false, reason: 'validation_failed' }
    }
  }
  
  // Validate using receipt artifact PII validator (best-effort)
  try {
    validateReceiptArtifactNoPII({ text: normalized } as any)
  } catch (error: any) {
    return { ok: false, reason: 'validation_failed' }
  }
  
  return { ok: true }
}
