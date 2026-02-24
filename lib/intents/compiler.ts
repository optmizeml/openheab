/**
 * ExecutionOS v3 — Task-to-Intent Compiler. Deterministic parsing. No free hallucination.
 * Prefer machine references / clearing URLs. If vague → requires_input = true. Never reject with 400.
 */

import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export type IntentType = 'maintain' | 'complete' | 'monitor' | 'guard' | 'optimize'
export type RiskCategory = 'low' | 'medium' | 'high'

export interface SubjectCandidate {
  subject_type: string
  subject_fingerprint: string
  subject_hash: string
}

export interface CompiledIntent {
  subject_candidates: SubjectCandidate[]
  inferred_intent_type: IntentType
  desired_state_object: Record<string, unknown>
  risk_category: RiskCategory
  requires_input: boolean
  clarification_questions: string[]
  confidence_score: number
}

export interface CompileTaskContext {
  organizationId?: string
}

const REF_EXECUTIONOS = /executionos:\/\/ref\/([a-zA-Z0-9_-]+)/
const REF_CLEARING = /\/api\/public\/clearing\/([a-zA-Z0-9_-]+)/
const KEYWORDS_MAINTAIN = /\b(keep|maintain|align|sync|ensure|stay)\b/i
const KEYWORDS_COMPLETE = /\b(complete|finish|do|run|execute)\b/i
const KEYWORDS_MONITOR = /\b(monitor|watch|alert|notify)\b/i
const KEYWORDS_GUARD = /\b(guard|block|prevent|stop)\b/i
const KEYWORDS_OPTIMIZE = /\b(optimize|improve|reduce)\b/i
const KEYWORDS_HIGH_RISK = /\b(delete|remove|revoke|cancel|destruct)\b/i
const KEYWORDS_MEDIUM_RISK = /\b(update|change|modify|edit)\b/i

function parseSubjectFromText(text: string): SubjectCandidate | null {
  const trimmed = (text || '').trim()
  const refMatch = trimmed.match(REF_EXECUTIONOS)
  if (refMatch) {
    const fp = refMatch[1]!
    const subject_type = 'execution_reference'
    const subject_hash = computeSubjectHash(subject_type, fp)
    return { subject_type, subject_fingerprint: fp, subject_hash }
  }
  const clearingMatch = trimmed.match(REF_CLEARING)
  if (clearingMatch) {
    const fp = clearingMatch[1]!
    const subject_type = 'execution_reference'
    const subject_hash = computeSubjectHash(subject_type, fp)
    return { subject_type, subject_fingerprint: fp, subject_hash }
  }
  return null
}

function inferIntentType(text: string): IntentType {
  if (KEYWORDS_MAINTAIN.test(text)) return 'maintain'
  if (KEYWORDS_COMPLETE.test(text)) return 'complete'
  if (KEYWORDS_MONITOR.test(text)) return 'monitor'
  if (KEYWORDS_GUARD.test(text)) return 'guard'
  if (KEYWORDS_OPTIMIZE.test(text)) return 'optimize'
  const hasRef = REF_EXECUTIONOS.test(text) || REF_CLEARING.test(text)
  return hasRef ? 'maintain' : 'complete'
}

function inferRiskCategory(text: string): RiskCategory {
  if (KEYWORDS_HIGH_RISK.test(text)) return 'high'
  if (KEYWORDS_MEDIUM_RISK.test(text)) return 'medium'
  return 'low'
}

function buildClarificationQuestions(text: string, subject: SubjectCandidate | null): string[] {
  const out: string[] = []
  if (!subject) {
    out.push('Which system or reference should this apply to?')
  }
  if (text.length < 10 && !subject) {
    out.push('What outcome do you want?')
  }
  return out.slice(0, 2)
}

/**
 * Compile natural language task into structured intent. Deterministic. Never throws; returns low-confidence when vague.
 */
export function compileTaskToIntent(text: string, context?: CompileTaskContext): CompiledIntent {
  const trimmed = (text || '').trim()
  const subject = parseSubjectFromText(trimmed)
  const subject_candidates = subject ? [subject] : []
  const inferred_intent_type = inferIntentType(trimmed)
  const risk_category = inferRiskCategory(trimmed)
  const clarification_questions = buildClarificationQuestions(trimmed, subject)
  const requires_input = subject_candidates.length === 0 || clarification_questions.length > 0
  const confidence_score =
    subject_candidates.length > 0 && clarification_questions.length === 0
      ? Math.min(0.95, 0.5 + trimmed.length / 200)
      : subject_candidates.length > 0
        ? 0.6
        : 0.4
  const desired_state_object: Record<string, unknown> = {
    intent_type: inferred_intent_type,
    risk_category,
    text_hash: trimmed ? `len_${trimmed.length}` : null,
  }
  return {
    subject_candidates,
    inferred_intent_type,
    desired_state_object,
    risk_category,
    requires_input,
    clarification_questions,
    confidence_score: Math.max(0, Math.min(1, confidence_score)),
  }
}
