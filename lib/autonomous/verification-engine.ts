/**
 * AUTONOMOUS OPERATOR CORE — LAYER 3: VERIFICATION ENGINE (TRUTH SYSTEM)
 * Confirmed requires ≥2 verification sources from ≥2 INDEPENDENCE CLASSES.
 * Never mark success from UI alone.
 */

import { createClient } from '@/lib/supabase/server'
import type { VerificationSourceType, VerificationOutcome } from './types'
import {
  getIndependenceClassForSourceType,
  hasRequiredIndependenceClasses,
  getFallbackSecondClass,
  type IndependenceClass,
} from './verification-independence'

const MIN_AGREED_SOURCES = 2
const MIN_INDEPENDENCE_CLASSES = 2

export interface VerificationSourceInput {
  sourceType: VerificationSourceType
  value: Record<string, unknown>
  agrees: boolean
  /** If omitted, derived from sourceType (document_proof → artifact) */
  independenceClass?: IndependenceClass
}

export interface CreateVerificationReportInput {
  runId: string
  responsibilityId?: string
  persistentCaseId?: string
  sources: VerificationSourceInput[]
  requiredCount?: number
  requiredIndependenceClasses?: number
}

/**
 * Create verification report. Confirmed only if passing sources >= requiredCount AND distinct(independenceClass) >= 2.
 */
export async function createVerificationReport(
  input: CreateVerificationReportInput
): Promise<{ reportId: string; outcome: VerificationOutcome; sourcesAgreed: number; distinctClasses: number }> {
  const supabase = await createClient()
  const requiredCount = input.requiredCount ?? MIN_AGREED_SOURCES
  const requiredClasses = input.requiredIndependenceClasses ?? MIN_INDEPENDENCE_CLASSES

  const passing = input.sources.filter((s) => s.agrees)
  const agreed = passing.length
  const passingWithClass = passing.map((s) => ({
    sourceType: s.sourceType,
    value: s.value,
    independenceClass: s.independenceClass ?? getIndependenceClassForSourceType(s.sourceType, s.value),
  }))
  const distinctClasses = new Set(passingWithClass.map((p) => p.independenceClass)).size
  const hasEnoughClasses = hasRequiredIndependenceClasses(
    passingWithClass.map((p) => ({ sourceType: p.sourceType, value: p.value })),
    requiredClasses
  )

  let outcome: VerificationOutcome = 'uncertain'
  if (agreed >= requiredCount && hasEnoughClasses) {
    const disagree = input.sources.filter((s) => !s.agrees).length
    outcome = disagree > 0 ? 'disputed' : 'confirmed'
  }

  const { data: report } = await supabase
    .from('verification_reports')
    .insert({
      run_id: input.runId,
      responsibility_id: input.responsibilityId ?? null,
      persistent_case_id: input.persistentCaseId ?? null,
      outcome,
      sources_agreed: agreed,
    })
    .select('id')
    .single()

  if (!report) throw new Error('Failed to create verification report')

  for (const src of input.sources) {
    const indClass = src.independenceClass ?? getIndependenceClassForSourceType(src.sourceType, src.value)
    await supabase.from('verification_sources').insert({
      verification_report_id: report.id,
      source_type: src.sourceType,
      value: src.value,
      agrees: src.agrees,
      independence_class: indClass,
    })
  }

  return { reportId: report.id, outcome, sourcesAgreed: agreed, distinctClasses }
}

/**
 * Rule: confirmed only when ≥2 sources agree AND ≥2 distinct independence classes
 */
export function isOutcomeConfirmed(
  outcome: VerificationOutcome,
  sourcesAgreed: number,
  distinctClasses?: number
): boolean {
  const classesOk = distinctClasses === undefined || distinctClasses >= MIN_INDEPENDENCE_CLASSES
  return outcome === 'confirmed' && sourcesAgreed >= MIN_AGREED_SOURCES && classesOk
}

export function isOutcomeUncertain(outcome: VerificationOutcome, sourcesAgreed: number): boolean {
  return outcome === 'uncertain' || outcome === 'disputed' || sourcesAgreed < MIN_AGREED_SOURCES
}

/** If only ui_state exists, return second class to schedule (time_delayed_recheck). */
export { getFallbackSecondClass }
