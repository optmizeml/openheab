/**
 * V13.4 — Deterministic routine command compiler.
 * Never throws. Never returns 400. Same input → same output.
 */

export type RoutineType = 'inbox_clean' | 'billing_alignment' | 'ticket_closure' | 'dev_check' | 'custom'

export type ScheduleNormalized =
  | 'DAILY@09:00'
  | 'DAILY@17:00'
  | 'WEEKLY@FRI@17:00'
  | 'WEEKLY@MON@09:00'
  | 'EVERY@60m'
  | 'EVERY@120m'
  | 'EVERY@360m'

export interface CompiledRoutine {
  routine_type: RoutineType
  schedule: ScheduleNormalized
  timezone_guess: string
  subject_type: string
  subject_fingerprint: string
  approval_mode: 'auto' | 'confirm_once' | 'always_confirm'
  requires_input: boolean
  clarification_questions: string[]
  confidence: number
}

const DEFAULT_TZ = 'UTC'

function normalizeSchedule(text: string): { schedule: ScheduleNormalized; hasSchedule: boolean } {
  const t = text.toLowerCase().trim()
  if (/every\s+morning|every\s+day\s+morning|daily\s+morning/.test(t)) return { schedule: 'DAILY@09:00', hasSchedule: true }
  if (/every\s+day\b|daily\b/.test(t)) return { schedule: 'DAILY@09:00', hasSchedule: true }
  if (/every\s+friday|friday\s+every|weekly\s+fri/.test(t)) return { schedule: 'WEEKLY@FRI@17:00', hasSchedule: true }
  if (/every\s+monday|monday\s+every/.test(t)) return { schedule: 'WEEKLY@MON@09:00', hasSchedule: true }
  if (/every\s+hour|every\s+1\s+hour|hourly/.test(t)) return { schedule: 'EVERY@60m', hasSchedule: true }
  if (/every\s+2\s+hours|every\s+two\s+hours/.test(t)) return { schedule: 'EVERY@120m', hasSchedule: true }
  if (/every\s+6\s+hours|every\s+six\s+hours/.test(t)) return { schedule: 'EVERY@360m', hasSchedule: true }
  return { schedule: 'DAILY@09:00', hasSchedule: false }
}

function detectRoutineType(text: string): { routine_type: RoutineType; confidence: number } {
  const t = text.toLowerCase().trim()
  if (/\b(inbox|email|unread|clean\s+inbox|clean\s+my\s+inbox)\b/.test(t)) return { routine_type: 'inbox_clean', confidence: 0.9 }
  if (/\b(billing|stripe|payment|invoice|access\s+mismatch|billing\s+access)\b/.test(t)) return { routine_type: 'billing_alignment', confidence: 0.9 }
  if (/\b(tickets?|support|close\s+tickets?|stale\s+tickets?)\b/.test(t)) return { routine_type: 'ticket_closure', confidence: 0.9 }
  if (/\b(failing\s+tests?|ci\b|build\s+broken|deploy\s+failed|dev\s+check)\b/.test(t)) return { routine_type: 'dev_check', confidence: 0.85 }
  return { routine_type: 'custom', confidence: 0.3 }
}

function subjectForType(routineType: RoutineType, orgId: string): { subject_type: string; subject_fingerprint: string } {
  const fp = `routine|${routineType}|${orgId}`
  switch (routineType) {
    case 'inbox_clean':
      return { subject_type: 'email_account', subject_fingerprint: fp }
    case 'billing_alignment':
      return { subject_type: 'billing_profile', subject_fingerprint: fp }
    case 'ticket_closure':
      return { subject_type: 'support_queue', subject_fingerprint: fp }
    case 'dev_check':
      return { subject_type: 'deployment', subject_fingerprint: fp }
    default:
      return { subject_type: 'custom', subject_fingerprint: fp }
  }
}

export interface CompileRoutineContext {
  organizationId?: string
  timezone?: string
}

/**
 * Compile natural language into a routine definition. Deterministic.
 * Never throws. If requires_input, clarification_questions has 1–2 items.
 */
export function compileRoutineCommand(
  text: string,
  context?: CompileRoutineContext
): CompiledRoutine {
  const trimmed = (text || '').trim()
  const orgId = context?.organizationId ?? 'default'
  const tz = context?.timezone ?? DEFAULT_TZ

  const { schedule, hasSchedule } = normalizeSchedule(trimmed)
  const { routine_type, confidence } = detectRoutineType(trimmed)
  const { subject_type, subject_fingerprint } = subjectForType(routine_type, orgId)

  const requires_input = !hasSchedule || (routine_type === 'custom' && confidence < 0.5)
  const clarification_questions: string[] = []
  if (!hasSchedule) clarification_questions.push('When should this run? (e.g. every morning, every Friday)')
  if (routine_type === 'custom' && confidence < 0.5) clarification_questions.push('What should I check or do?')
  const capped = clarification_questions.slice(0, 2)

  const approval_mode: CompiledRoutine['approval_mode'] =
    routine_type === 'dev_check' ? 'always_confirm' : 'confirm_once'

  return {
    routine_type,
    schedule,
    timezone_guess: tz,
    subject_type,
    subject_fingerprint,
    approval_mode,
    requires_input,
    clarification_questions: capped,
    confidence,
  }
}

/**
 * Compute next_run_at from schedule and last run (UTC).
 */
export function computeNextRunAt(
  schedule: ScheduleNormalized,
  fromDate: Date
): Date {
  const d = new Date(fromDate)
  switch (schedule) {
    case 'DAILY@09:00': {
      d.setUTCHours(9, 0, 0, 0)
      if (d.getTime() <= fromDate.getTime()) d.setUTCDate(d.getUTCDate() + 1)
      return d
    }
    case 'DAILY@17:00': {
      d.setUTCHours(17, 0, 0, 0)
      if (d.getTime() <= fromDate.getTime()) d.setUTCDate(d.getUTCDate() + 1)
      return d
    }
    case 'WEEKLY@FRI@17:00': {
      const day = 5
      d.setUTCHours(17, 0, 0, 0)
      let diff = day - d.getUTCDay()
      if (diff <= 0) diff += 7
      d.setUTCDate(d.getUTCDate() + diff)
      if (d.getTime() <= fromDate.getTime()) d.setUTCDate(d.getUTCDate() + 7)
      return d
    }
    case 'WEEKLY@MON@09:00': {
      const day = 1
      d.setUTCHours(9, 0, 0, 0)
      let diff = day - d.getUTCDay()
      if (diff <= 0) diff += 7
      d.setUTCDate(d.getUTCDate() + diff)
      if (d.getTime() <= fromDate.getTime()) d.setUTCDate(d.getUTCDate() + 7)
      return d
    }
    case 'EVERY@60m':
      d.setTime(d.getTime() + 60 * 60 * 1000)
      return d
    case 'EVERY@120m':
      d.setTime(d.getTime() + 120 * 60 * 1000)
      return d
    case 'EVERY@360m':
      d.setTime(d.getTime() + 360 * 60 * 1000)
      return d
    default:
      d.setTime(d.getTime() + 24 * 60 * 60 * 1000)
      return d
  }
}
