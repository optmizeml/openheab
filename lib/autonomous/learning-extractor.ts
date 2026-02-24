/**
 * OPERATOR LEARNING BRAIN — Learning Extractor
 * Extracts learnings from verified runs only (confirmed + ≥2 independence classes).
 * No secrets; redacted + policy-safe artifacts only.
 */

import { createClient } from '@/lib/supabase/server'
import type { ElementTarget } from './types'
import { getIndependenceClassForSourceType, type IndependenceClass } from './verification-independence'

export interface LearningBundle {
  entryUrls: Array<{ url: string; confidence: number; usageCount?: number }>
  navigationPatterns: Array<{ clickedTexts: string[]; confidence: number; hopSequence: string[] }>
  elementTargets: Array<{ actionKey: string; targets: ElementTarget[] }>
  verificationProfile: { requiredIndependenceClasses: IndependenceClass[] }
  fallbackLadder: Array<{ step: string; succeeded: boolean }>
  blockersSeen: string[] // signals only: captcha, login, 2fa
}

const MIN_SAMPLE_SIZE = 1
const DUAL_CLASS_REQUIRED = 2

/**
 * Extract learning from a run. Only returns when outcome is confirmed and ≥2 independence classes.
 */
export async function extractLearningFromRun(runId: string): Promise<LearningBundle | null> {
  const supabase = await createClient()

  const { data: run } = await supabase
    .from('execution_runs')
    .select('id, goal_id, status')
    .eq('id', runId)
    .single()
  if (!run || run.status !== 'completed') return null

  const { data: goal } = await supabase
    .from('goals')
    .select('id, type, input_json')
    .eq('id', run.goal_id)
    .single()
  if (!goal) return null

  const goalType = (goal as any).type ?? 'custom'
  const inputJson = (goal as any).input_json ?? {}
  const primaryDomain = (inputJson as any).domain ?? (inputJson as any).primaryDomain ?? ''
  const authFamilyKey = primaryDomain ? normalizeDomainToAuthFamily(primaryDomain) : ''

  const { data: report } = await supabase
    .from('verification_reports')
    .select('id, outcome, sources_agreed')
    .eq('run_id', runId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()
  if (!report || (report as any).outcome !== 'confirmed') return null

  const { data: sources } = await supabase
    .from('verification_sources')
    .select('source_type, agrees, independence_class')
    .eq('verification_report_id', report.id)
  const passing = (sources ?? []).filter((s: any) => s.agrees)
  const distinctClasses = new Set(
    (passing as any[]).map((s: any) => s.independence_class || getIndependenceClassForSourceType(s.source_type))
  ).size
  if (distinctClasses < DUAL_CLASS_REQUIRED) return null

  const { data: plan } = await supabase
    .from('action_plans')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  const fallbackTree = (plan as any)?.fallback_tree ?? []
  const strategies = (plan as any)?.strategies ?? []
  const progressSignals = (plan as any)?.progress_signals ?? []

  const entryUrls = extractEntryUrls(progressSignals, primaryDomain)
  const navigationPatterns = extractNavigationPatterns(progressSignals, fallbackTree)
  const elementTargets = await extractElementTargets(supabase, primaryDomain, strategies)
  const verificationProfile = {
    requiredIndependenceClasses: [
      ...new Set(
        (passing as any[]).map((s: any) =>
          s.independence_class || getIndependenceClassForSourceType(s.source_type)
        )
      ),
    ] as IndependenceClass[],
  }
  const fallbackLadder = fallbackTree.map((e: any) => ({
    step: e.strategyType ?? e.step ?? 'unknown',
    succeeded: e.outcome === 'progress',
  }))
  const blockersSeen = extractBlockersSeen(fallbackTree, progressSignals)

  return {
    entryUrls,
    navigationPatterns,
    elementTargets,
    verificationProfile,
    fallbackLadder,
    blockersSeen,
  }
}

function normalizeDomainToAuthFamily(domain: string): string {
  const lower = (domain || '').toLowerCase().replace(/^www\./, '')
  const known: Record<string, string> = {
    'accounts.google.com': 'google',
    'login.microsoftonline.com': 'microsoft',
    'okta.com': 'okta',
    'auth0.com': 'auth0',
  }
  for (const [d, family] of Object.entries(known)) {
    if (lower === d || lower.endsWith('.' + d)) return family
  }
  return lower.split('.')[0] ?? lower
}

function extractEntryUrls(progressSignals: any[], primaryDomain: string): LearningBundle['entryUrls'] {
  const urlSignals = (progressSignals ?? []).filter((s: any) => s.type === 'url_match' && s.value?.url)
  if (urlSignals.length === 0 && primaryDomain) {
    return [{ url: `https://${primaryDomain}`, confidence: 0.5, usageCount: 1 }]
  }
  return urlSignals.slice(0, 10).map((s: any) => ({
    url: redactUrl(String(s.value?.url ?? '')),
    confidence: Number(s.value?.confidence ?? 0.7),
    usageCount: 1,
  }))
}

function redactUrl(url: string): string {
  try {
    const u = new URL(url)
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/[^/]+\/[^/]+$/g, '/***')}`
  } catch {
    return url.replace(/[?&][^=]+=[^&]+/g, '') || url
  }
}

function extractNavigationPatterns(progressSignals: any[], fallbackTree: any[]): LearningBundle['navigationPatterns'] {
  const sectionSignals = (progressSignals ?? []).filter((s: any) => s.type === 'section_detected' || s.type === 'confirmation_token')
  const clickedTexts: string[] = []
  for (const s of sectionSignals) {
    const t = (s.value as any)?.label ?? (s.value as any)?.text
    if (t && typeof t === 'string' && !t.match(/^(password|token|code|secret)/i)) clickedTexts.push(t)
  }
  const hopSequence = (progressSignals ?? []).map((s: any) => s.type)
  if (clickedTexts.length > 0 || hopSequence.length > 0) {
    return [{ clickedTexts, confidence: 0.7, hopSequence }]
  }
  return []
}

async function extractElementTargets(
  supabase: Awaited<ReturnType<typeof createClient>>,
  domain: string,
  strategies: any[]
): Promise<LearningBundle['elementTargets']> {
  if (!domain) return []
  const { data: targets } = await supabase
    .from('element_targets')
    .select('visual_label, surrounding_text, relative_position, role_prediction, ranking_confidence')
    .eq('domain', domain)
    .order('ranking_confidence', { ascending: false })
    .limit(50)
  const list = (targets ?? []).map((r: any) => ({
    visualLabel: r.visual_label,
    surroundingText: r.surrounding_text,
    relativePosition: r.relative_position,
    rolePrediction: r.role_prediction,
    rankingConfidence: Number(r.ranking_confidence ?? 0),
  }))
  if (list.length === 0) return []
  return [{ actionKey: 'primary', targets: list.slice(0, 25) }]
}

function extractBlockersSeen(fallbackTree: any[], progressSignals: any[]): string[] {
  const blockers: string[] = []
  for (const e of fallbackTree ?? []) {
    const details = (e as any).details ?? {}
    if (details.captcha || (e as any).errorCode === 'captcha') blockers.push('captcha')
    if (details.login_wall || details.auth_required) blockers.push('login')
    if (details.mfa || details.two_factor) blockers.push('2fa')
  }
  return [...new Set(blockers)]
}
