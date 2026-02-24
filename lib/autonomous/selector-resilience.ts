/**
 * AUTONOMOUS OPERATOR CORE — LAYER 2: SELECTOR SYSTEM (ANTI-FRAGILE)
 * Semantic targeting: visual_label, surrounding_text, relative_position, historical_match, role_prediction.
 * Use ranking confidence instead of exact match. UI redesigns must not break execution.
 */

import { createClient } from '@/lib/supabase/server'
import type { ElementTarget } from './types'

export interface RankedCandidate {
  target: ElementTarget
  score: number
  reason: string
}

/**
 * Rank candidates by semantic fit (no fixed selectors)
 */
export function rankElementCandidates(
  candidates: ElementTarget[],
  context: { intendedAction?: string; pageSummary?: string }
): RankedCandidate[] {
  const scored = candidates.map((target) => {
    let score = target.rankingConfidence ?? 0
    let reason = 'base_confidence'

    if (target.visualLabel && context.intendedAction) {
      const label = (target.visualLabel as string).toLowerCase()
      const action = context.intendedAction.toLowerCase()
      if (label.includes(action) || action.includes(label)) {
        score += 0.2
        reason = 'visual_label_match'
      }
    }
    if (target.surroundingText && context.pageSummary) {
      const text = (target.surroundingText as string).toLowerCase()
      const summary = context.pageSummary.toLowerCase()
      if (text && summary && (text.includes(summary.slice(0, 20)) || summary.includes(text.slice(0, 20)))) {
        score += 0.15
        reason = 'surrounding_text_context'
      }
    }
    if (target.historicalMatch) {
      score += 0.1
      reason = 'historical_match'
    }
    if (target.rolePrediction) {
      score += 0.05
      reason = 'role_prediction'
    }

    return { target, score: Math.min(1, score), reason }
  })

  scored.sort((a, b) => b.score - a.score)
  return scored
}

/**
 * Persist element target for future historical_match (domain-scoped)
 */
export async function recordElementTarget(
  domain: string,
  target: Omit<ElementTarget, 'rankingConfidence'> & { rankingConfidence?: number }
): Promise<string> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('element_targets')
    .insert({
      domain,
      visual_label: target.visualLabel ?? null,
      surrounding_text: target.surroundingText ?? null,
      relative_position: target.relativePosition ?? null,
      historical_match: target.historicalMatch ?? null,
      role_prediction: target.rolePrediction ?? null,
      ranking_confidence: target.rankingConfidence ?? 0.5,
    })
    .select('id')
    .single()
  return data?.id ?? ''
}

/**
 * Load known element targets for domain (for historical_match)
 */
export async function getElementTargetsForDomain(domain: string): Promise<ElementTarget[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('element_targets')
    .select('*')
    .eq('domain', domain)
    .order('ranking_confidence', { ascending: false })
    .limit(50)
  return (data ?? []).map((row: any) => ({
    visualLabel: row.visual_label,
    surroundingText: row.surrounding_text,
    relativePosition: row.relative_position,
    historicalMatch: row.historical_match,
    rolePrediction: row.role_prediction,
    rankingConfidence: parseFloat(row.ranking_confidence),
  }))
}
