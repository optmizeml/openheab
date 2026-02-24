/**
 * V13.7 — Pack engine. Deterministic codes. No PII. Allowlist-only titles.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { getTemplateByCode } from '@/lib/v13_5/routine-template-engine'
import { validateCreatorCode } from '@/lib/v13_6/creator-codes'

const PACK_CODE_REGEX = /^[A-Z0-9]{6,16}$/
const PACK_CODE_LENGTH = 10

export function validatePackCode(code: string): boolean {
  return typeof code === 'string' && PACK_CODE_REGEX.test(code.trim())
}

export interface PackDefinitionInput {
  title: string
  summary: string
  category: string
  required_system_categories: string[]
  template_codes: string[]
  approval_mode: 'confirm_once' | 'always_confirm'
}

/** Deterministic pack_code: sha256(joined def) then first 10 hex chars uppercase. */
export function packCodeFromDefinition(def: PackDefinitionInput): string {
  const parts = [
    def.title,
    def.category,
    def.template_codes.slice().sort().join('|'),
    def.required_system_categories.slice().sort().join('|'),
  ]
  const hash = createHash('sha256').update(parts.join('|')).digest('hex')
  return hash.slice(0, PACK_CODE_LENGTH).toUpperCase()
}

const PACK_ALLOWLIST: Array<{
  template_types: string[]
  category: string
  title: string
  summary: string
}> = [
  { template_types: ['billing_alignment'], category: 'billing', title: 'Billing Starter Pack', summary: 'Check billing access and fix mismatches.' },
  { template_types: ['inbox_clean'], category: 'email', title: 'Inbox Starter Pack', summary: 'Clean and triage inbox on a schedule.' },
  { template_types: ['ticket_closure'], category: 'support', title: 'Support Starter Pack', summary: 'Close or escalate stale tickets.' },
  { template_types: ['dev_check'], category: 'dev', title: 'Dev Hygiene Pack', summary: 'Re-check failing tests and deployment status.' },
  {
    template_types: ['billing_alignment', 'inbox_clean', 'ticket_closure'],
    category: 'general',
    title: 'Solo Ops Pack',
    summary: 'Billing, inbox, and support routines in one pack.',
  },
]

export interface CompilePackResult {
  supported: boolean
  pack?: {
    pack_code: string
    title: string
    summary: string
    category: string
    required_system_categories: string[]
    template_codes: string[]
    approval_mode: 'confirm_once' | 'always_confirm'
  }
}

/** Compile pack from template codes. Only allowlisted compositions. No free-form. */
export async function compilePackFromTemplates(
  supabase: SupabaseClient,
  params: { category: string; template_codes: string[] }
): Promise<CompilePackResult> {
  const { category, template_codes } = params
  if (!template_codes?.length || template_codes.length > 6) return { supported: false }
  const uniq = [...new Set(template_codes)]
  if (uniq.length !== template_codes.length) return { supported: false }

  const service = createServiceClient()
  const types: string[] = []
  const requiredSet = new Set<string>()
  for (const code of template_codes) {
    const t = await getTemplateByCode(service, code)
    if (!t) return { supported: false }
    types.push(t.template_type)
    requiredSet.add(t.required_system_category)
  }
  const required_system_categories = [...requiredSet]
  const key = types.slice().sort().join(',')

  const entry = PACK_ALLOWLIST.find(
    (e) => e.category === category && e.template_types.slice().sort().join(',') === key
  )
  if (!entry) return { supported: false }

  const approval_mode: 'confirm_once' | 'always_confirm' = 'confirm_once'
  const def: PackDefinitionInput = {
    title: entry.title.slice(0, 40),
    summary: entry.summary.slice(0, 80),
    category: entry.category,
    required_system_categories,
    template_codes,
    approval_mode,
  }
  const pack_code = packCodeFromDefinition(def)
  return {
    supported: true,
    pack: {
      pack_code,
      title: def.title,
      summary: def.summary,
      category: def.category,
      required_system_categories: def.required_system_categories,
      template_codes: def.template_codes,
      approval_mode: def.approval_mode,
    },
  }
}

export interface PackDefinition {
  pack_code: string
  title: string
  summary: string
  category: string
  required_system_categories: string[]
  template_codes: string[]
  approval_mode: string
  is_listed: boolean
  install_count: number
  share_count: number
  creator_code: string | null
  created_at?: string
}

/** Upsert pack. On INSERT only set creator_code. Never overwrite existing creator_code. */
export async function ensurePackExists(
  _supabase: SupabaseClient,
  def: PackDefinitionInput,
  creatorCode?: string | null
): Promise<string> {
  const service = createServiceClient()
  const pack_code = packCodeFromDefinition(def)
  const { data: existing } = await service
    .from('pack_definitions')
    .select('pack_code')
    .eq('pack_code', pack_code)
    .maybeSingle()

  if (existing) return (existing as { pack_code: string }).pack_code

  await service.from('pack_definitions').insert({
    pack_code,
    title: def.title,
    summary: def.summary,
    category: def.category,
    required_system_categories: def.required_system_categories,
    template_codes: def.template_codes,
    approval_mode: def.approval_mode,
    is_listed: true,
    install_count: 0,
    share_count: 0,
    creator_code: creatorCode ?? null,
  })
  return pack_code
}

export interface PublicPackPayload {
  pack_code: string
  title: string
  summary: string
  category: string
  required_system_categories: string[]
  template_codes: string[]
  install_count: number
  share_count: number
  creator_code: string | null
  /** V13.8 */
  installs_7d?: number
  shares_7d?: number
}

export async function getPackByCode(
  _supabase: SupabaseClient,
  packCode: string
): Promise<PublicPackPayload | null> {
  if (!validatePackCode(packCode)) return null
  const service = createServiceClient()
  const { data } = await service
    .from('pack_definitions')
    .select('pack_code, title, summary, category, required_system_categories, template_codes, install_count, share_count, creator_code, installs_7d, shares_7d')
    .eq('pack_code', packCode)
    .maybeSingle()
  if (!data) return null
  return data as PublicPackPayload
}

const SORT_ALLOWLIST = ['popular', 'newest'] as const
const CATEGORY_ALLOWLIST = ['billing', 'email', 'support', 'dev', 'general'] as const

export async function listPacks(
  _supabase: SupabaseClient,
  opts: { category?: string; sort?: string; page?: number }
): Promise<{ packs: PublicPackPayload[]; has_more: boolean }> {
  const service = createServiceClient()
  const category = opts.category && CATEGORY_ALLOWLIST.includes(opts.category as typeof CATEGORY_ALLOWLIST[number]) ? opts.category : null
  const sort = opts.sort && SORT_ALLOWLIST.includes(opts.sort as typeof SORT_ALLOWLIST[number]) ? opts.sort : 'popular'
  const page = Math.max(1, Math.min(10, opts.page ?? 1))
  const pageSize = 20

  let query = service
    .from('pack_definitions')
    .select('pack_code, title, summary, category, required_system_categories, template_codes, install_count, share_count, creator_code, installs_7d, shares_7d')
    .eq('is_listed', true)

  if (category) query = query.eq('category', category)
  if (sort === 'popular') query = query.order('install_count', { ascending: false }).order('share_count', { ascending: false })
  else query = query.order('created_at', { ascending: false })

  const offset = (page - 1) * pageSize
  const { data: list } = await query.range(offset, offset + pageSize - 1)
  const packs = (list ?? []) as PublicPackPayload[]
  return { packs, has_more: packs.length === pageSize }
}

export type PackEventType = 'viewed' | 'copied' | 'installed' | 'install_failed'

export async function recordPackEvent(
  _supabase: SupabaseClient,
  params: { pack_code: string; event_type: PackEventType; org_id_hash?: string | null; ref_code?: string | null }
): Promise<void> {
  const { pack_code, event_type, org_id_hash, ref_code } = params
  const allowlist: PackEventType[] = ['viewed', 'copied', 'installed', 'install_failed']
  if (!allowlist.includes(event_type)) return
  const service = createServiceClient()
  const includeOrgHash = event_type === 'installed' || event_type === 'install_failed'
  const safeRef = ref_code && validateCreatorCode(ref_code) ? ref_code : null
  try {
    await service.from('pack_events').insert({
      pack_code,
      event_type,
      org_id_hash: includeOrgHash ? (org_id_hash ?? null) : null,
      ref_code: safeRef,
    })
  } catch {
    // Best-effort; ignore
  }
}

export async function incrementPackCount(
  _supabase: SupabaseClient,
  pack_code: string,
  field: 'install_count' | 'share_count'
): Promise<void> {
  const service = createServiceClient()
  const { data: row } = await service.from('pack_definitions').select(field).eq('pack_code', pack_code).single()
  const current = (row as Record<string, number>)?.[field] ?? 0
  const next = Math.max(0, current + 1)
  await service.from('pack_definitions').update({ [field]: next }).eq('pack_code', pack_code)
}
