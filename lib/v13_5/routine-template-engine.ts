/**
 * V13.5 — Shareable routine templates. Deterministic codes. No PII in public payloads.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'

export type TemplateCategory = 'email' | 'billing' | 'support' | 'dev' | 'deploy' | 'general'
export type TemplateType = 'inbox_clean' | 'billing_alignment' | 'ticket_closure' | 'dev_check' | 'custom'

export interface TemplateDefinition {
  template_code: string
  template_type: TemplateType
  schedule: string
  timezone: string
  category: TemplateCategory
  approval_mode: 'confirm_once' | 'always_confirm'
  required_system_category: string
  title: string
  summary: string
  why: string
}

const TITLE_SUMMARY_WHY: Record<TemplateType, { title: string; summary: string; why: string }> = {
  inbox_clean: {
    title: 'Clean inbox',
    summary: 'Check and triage unread mail on a schedule.',
    why: "I'll keep your inbox under control.",
  },
  billing_alignment: {
    title: 'Check billing access',
    summary: 'Ensure paying customers have access after payment.',
    why: "I'll fix access mismatches automatically.",
  },
  ticket_closure: {
    title: 'Close stale tickets',
    summary: 'Close or escalate tickets open too long.',
    why: "I'll keep support queues tidy.",
  },
  dev_check: {
    title: 'Check failing tests',
    summary: 'Re-check CI and deployment status on schedule.',
    why: "I'll surface failures early.",
  },
  custom: {
    title: 'Routine',
    summary: 'Recurring check you set up.',
    why: "I'll run this on schedule.",
  },
}

const ROUTINE_TYPE_TO_CATEGORY: Record<TemplateType, TemplateCategory> = {
  inbox_clean: 'email',
  billing_alignment: 'billing',
  ticket_closure: 'support',
  dev_check: 'dev',
  custom: 'general',
}

const ROUTINE_TYPE_TO_SYSTEM: Record<TemplateType, string> = {
  inbox_clean: 'email',
  billing_alignment: 'billing',
  ticket_closure: 'support',
  dev_check: 'dev',
  custom: 'general',
}

/** Deterministic template code: sha256(type|schedule|category|required_system) then 10 hex chars. */
export function templateCodeFromDefinition(def: TemplateDefinition): string {
  const payload = `${def.template_type}|${def.schedule}|${def.category}|${def.required_system_category}`
  const hash = createHash('sha256').update(payload).digest('hex')
  return hash.slice(0, 10)
}

export interface RoutineRow {
  id: string
  routine_type: string
  schedule: string
  timezone: string
  approval_mode: string
}

/** Build template definition from a routine row. Never includes subject_fingerprint or subject_hash. */
export function compileTemplateFromRoutine(routineRow: RoutineRow): TemplateDefinition {
  const type = routineRow.routine_type as TemplateType
  const category = ROUTINE_TYPE_TO_CATEGORY[type] ?? 'general'
  const required_system_category = ROUTINE_TYPE_TO_SYSTEM[type] ?? 'general'
  const copy = TITLE_SUMMARY_WHY[type] ?? TITLE_SUMMARY_WHY.custom
  const approval_mode =
    routineRow.approval_mode === 'always_confirm' ? 'always_confirm' : 'confirm_once'
  const def: Omit<TemplateDefinition, 'template_code'> = {
    template_type: type,
    schedule: routineRow.schedule,
    timezone: routineRow.timezone ?? 'UTC',
    category,
    approval_mode,
    required_system_category,
    title: copy.title.slice(0, 40),
    summary: copy.summary.slice(0, 80),
    why: copy.why.slice(0, 120),
  }
  return { ...def, template_code: templateCodeFromDefinition(def as TemplateDefinition) }
}

/** Upsert template by code. share_count/install_count not changed on upsert. V13.6: creator_code, anti-spam. */
export async function ensureTemplateExists(
  supabase: SupabaseClient,
  def: TemplateDefinition,
  createdByOrgHash?: string | null,
  creatorCode?: string | null
): Promise<string> {
  const service = createServiceClient()
  const code = def.template_code
  const { data: existing } = await service
    .from('routine_templates')
    .select('template_code')
    .eq('template_code', code)
    .maybeSingle()

  if (existing) return (existing as { template_code: string }).template_code

  let is_listed = true
  if (createdByOrgHash) {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const { count } = await service
      .from('routine_templates')
      .select('id', { count: 'exact', head: true })
      .eq('created_by_org_hash', createdByOrgHash)
      .gte('created_at', oneDayAgo)
    if ((count ?? 0) > 50) {
      is_listed = false
    }
  }

  await service.from('routine_templates').insert({
    template_code: code,
    template_type: def.template_type,
    schedule: def.schedule,
    timezone: def.timezone,
    category: def.category,
    approval_mode: def.approval_mode,
    required_system_category: def.required_system_category,
    title: def.title,
    summary: def.summary,
    why: def.why,
    created_by_org_hash: createdByOrgHash ?? null,
    creator_code: creatorCode ?? null,
    is_listed,
    share_count: 0,
    install_count: 0,
    quality_score: 0,
  })
  return code
}

export interface PublicTemplatePayload {
  template_code: string
  template_type: TemplateType
  schedule: string
  timezone: string
  category: TemplateCategory
  approval_mode: string
  required_system_category: string
  title: string
  summary: string
  why: string
  share_count: number
  install_count: number
}

/** Get template by code. Returns only safe public fields. Never returns created_by_org_hash. */
export async function getTemplateByCode(
  supabase: SupabaseClient,
  code: string
): Promise<PublicTemplatePayload | null> {
  if (!/^[a-zA-Z0-9]{6,16}$/.test(code)) return null
  const service = createServiceClient()
  const { data } = await service
    .from('routine_templates')
    .select('template_code, template_type, schedule, timezone, category, approval_mode, required_system_category, title, summary, why, share_count, install_count')
    .eq('template_code', code)
    .maybeSingle()
  if (!data) return null
  return data as PublicTemplatePayload
}

export type TemplateEventType = 'viewed' | 'copied' | 'installed' | 'install_failed'

/** Append-only event. org_id_hash for installed/install_failed. ref_code for attribution (V13.6). */
export async function recordTemplateEvent(
  supabase: SupabaseClient,
  code: string,
  eventType: TemplateEventType,
  orgIdHash?: string | null,
  refCode?: string | null
): Promise<void> {
  const service = createServiceClient()
  const includeOrgHash = eventType === 'installed' || eventType === 'install_failed'
  try {
    await service.from('routine_template_events').insert({
      template_code: code,
      event_type: eventType,
      org_id_hash: includeOrgHash ? (orgIdHash ?? null) : null,
      ref_code: refCode ?? null,
    })
  } catch {
    // Best-effort; ignore
  }
}

/** Increment share_count or install_count. */
export async function incrementTemplateCount(
  _supabase: SupabaseClient,
  code: string,
  field: 'share_count' | 'install_count'
): Promise<void> {
  const service = createServiceClient()
  const { data: row } = await service.from('routine_templates').select(field).eq('template_code', code).single()
  const current = (row as Record<string, number>)?.[field] ?? 0
  await service.from('routine_templates').update({ [field]: current + 1 }).eq('template_code', code)
}
