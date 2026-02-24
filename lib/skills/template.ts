/**
 * Operator Skill Library — deterministic template format.
 * Placeholders only; no PII, no secrets, no page content.
 */

import { createHash } from 'crypto'

export const ALLOWED_PLACEHOLDERS = [
  '{{subjectFingerprint}}',
  '{{executionEventId}}',
  '{{verifyUrl}}',
  '{{receiptHash}}',
  '{{closureBlockCompact}}',
  '{{connectionId}}',
  '{{deviceId}}',
] as const

export type AllowedPlaceholder = (typeof ALLOWED_PLACEHOLDERS)[number]

export interface ExecutionPlanStepTemplate {
  actionKey: string
  payload: Record<string, unknown>
  nonDestructiveOnly: boolean
}

export interface SkillTemplate {
  subject: {
    subject_type: string
    subject_fingerprint_placeholder: string
  }
  steps: ExecutionPlanStepTemplate[]
}

const PLACEHOLDER_REGEX = /\{\{[a-zA-Z]+\}\}/g

/**
 * Validate that a string contains only allowed placeholders (or no placeholders).
 */
export function validatePlaceholders(value: unknown): boolean {
  if (typeof value !== 'string') return true
  const matches = value.match(PLACEHOLDER_REGEX)
  if (!matches) return true
  return matches.every((m) => ALLOWED_PLACEHOLDERS.includes(m as AllowedPlaceholder))
}

/**
 * Recursively validate payload values for allowed placeholders only.
 */
export function validateTemplatePayload(obj: unknown): boolean {
  if (obj === null || obj === undefined) return true
  if (typeof obj === 'string') return validatePlaceholders(obj)
  if (Array.isArray(obj)) return obj.every(validateTemplatePayload)
  if (typeof obj === 'object') {
    return Object.values(obj).every(validateTemplatePayload)
  }
  return true
}

/**
 * Stable ordering for template: subject then steps by actionKey then payload JSON string.
 */
export function canonicalizeSkillTemplate(template: SkillTemplate): SkillTemplate {
  const subject = {
    subject_type: String(template.subject?.subject_type ?? ''),
    subject_fingerprint_placeholder: String(template.subject?.subject_fingerprint_placeholder ?? '{{subjectFingerprint}}'),
  }
  const steps = (template.steps ?? []).slice(0, 30).map((s) => ({
    actionKey: String(s.actionKey ?? ''),
    payload: typeof s.payload === 'object' && s.payload !== null ? { ...s.payload } : {},
    nonDestructiveOnly: Boolean(s.nonDestructiveOnly),
  }))
  steps.sort((a, b) => {
    const c = a.actionKey.localeCompare(b.actionKey)
    if (c !== 0) return c
    return JSON.stringify(a.payload).localeCompare(JSON.stringify(b.payload))
  })
  return { subject, steps }
}

/**
 * SHA256 hex of canonical template JSON (deterministic).
 */
export function templateHash(template: SkillTemplate): string {
  const canonical = canonicalizeSkillTemplate(template)
  const json = JSON.stringify(canonical)
  return createHash('sha256').update(json).digest('hex')
}
