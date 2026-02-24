/**
 * V12.2 — System Memory Engine
 * Remembers successful system usage to reduce friction
 * Auto-selects preferred system when confidence is high
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import type { SystemCategory } from '@/lib/v12_1/system-detection'

export interface SystemUsageMemory {
  org_id: string
  category: SystemCategory
  system_id: string
  usage_count: number
  last_used_at: string
  confidence_score: number
}

export interface PreferredSystemResult {
  systemId: string | null
  confidenceScore: number
  reason: 'highest_confidence' | 'most_recent' | 'highest_usage' | 'none'
}

const CONFIDENCE_THRESHOLD = 0.65 // V12.3: Minimum confidence for auto-select (raised from 0.6)
const CONFIDENCE_DECAY_DAYS = 30 // Confidence decays after 30 days

// V12.3: Scoring weights
const USAGE_WEIGHT = 0.4
const RECENCY_WEIGHT = 0.3
const SESSION_WEIGHT = 0.2
const DOMAIN_WEIGHT = 0.1

/**
 * Record system usage after successful execution
 */
export async function recordSystemUsage(
  supabase: SupabaseClient,
  orgId: string,
  category: SystemCategory,
  systemId: string,
  success: boolean
): Promise<void> {
  if (!category) return

  const service = createServiceClient()
  const now = new Date().toISOString()

  // Get existing memory
  const { data: existing } = await service
    .from('system_usage_memory')
    .select('usage_count, last_used_at, confidence_score')
    .eq('org_id', orgId)
    .eq('category', category)
    .eq('system_id', systemId)
    .maybeSingle()

  const currentCount = (existing as { usage_count?: number } | null)?.usage_count ?? 0
  const currentConfidence = (existing as { confidence_score?: number } | null)?.confidence_score ?? 0.5

  // Calculate new confidence score
  // Success increases confidence, failure decreases it
  const confidenceDelta = success ? 0.1 : -0.15
  const newConfidence = Math.max(0.0, Math.min(1.0, currentConfidence + confidenceDelta))

  // Upsert memory
  try {
    await service
      .from('system_usage_memory')
      .upsert(
        {
          org_id: orgId,
          category,
          system_id: systemId,
          usage_count: currentCount + 1,
          last_used_at: now,
          confidence_score: newConfidence,
          updated_at: now,
        },
        {
          onConflict: 'org_id,category,system_id',
        }
      )
  } catch {
    // Silently fail if table doesn't exist yet
  }
}

/**
 * Get preferred system for category (V12.3: Enhanced scoring)
 */
export async function getPreferredSystem(
  supabase: SupabaseClient,
  orgId: string,
  category: SystemCategory,
  options?: {
    tabContextBoost?: number
    tabContextSystemId?: string | null
    sameSession?: boolean
  }
): Promise<PreferredSystemResult> {
  if (!category) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
    }
  }

  const service = createServiceClient()

  // Get all systems for this category
  const { data: memories } = await service
    .from('system_usage_memory')
    .select('system_id, usage_count, last_used_at, confidence_score')
    .eq('org_id', orgId)
    .eq('category', category)
    .order('confidence_score', { ascending: false })
    .order('last_used_at', { ascending: false })
    .order('usage_count', { ascending: false })
    .limit(10)

  if (!memories || memories.length === 0) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
    }
  }

  // V12.3: Enhanced scoring with multiple factors
  const now = Date.now()
  const decayedMemories = memories.map((m) => {
    const lastUsed = new Date((m as { last_used_at: string }).last_used_at).getTime()
    const daysSince = (now - lastUsed) / (1000 * 60 * 60 * 24)
    const decayFactor = Math.max(0, 1 - daysSince / CONFIDENCE_DECAY_DAYS)
    const baseConfidence = ((m as { confidence_score: number }).confidence_score ?? 0) * decayFactor
    const usageCount = (m as { usage_count: number }).usage_count ?? 0
    const systemId = (m as { system_id: string }).system_id

    // Calculate recency score (0-1, higher for more recent)
    const recencyScore = Math.max(0, 1 - daysSince / 7) // 7-day window

    // Calculate usage score (normalized)
    const usageScore = Math.min(1, usageCount / 10) // Cap at 10 uses

    // V12.3: Enhanced scoring
    let enhancedScore =
      baseConfidence * 0.5 + // Base confidence (50%)
      usageScore * USAGE_WEIGHT + // Usage count (40%)
      recencyScore * RECENCY_WEIGHT // Recency (30%)

    // V12.3: Session boost
    if (options?.sameSession) {
      enhancedScore += SESSION_WEIGHT
    }

    // V12.3: Tab context boost
    if (options?.tabContextSystemId === systemId && options?.tabContextBoost) {
      enhancedScore += options.tabContextBoost * DOMAIN_WEIGHT
    }

    return {
      systemId,
      confidenceScore: Math.min(1.0, enhancedScore), // Cap at 1.0
      usageCount,
      lastUsedAt: lastUsed,
    }
  })

  // Sort by effective confidence
  decayedMemories.sort((a, b) => {
    if (Math.abs(a.confidenceScore - b.confidenceScore) > 0.05) {
      return b.confidenceScore - a.confidenceScore
    }
    // Tie-breaker: most recent
    if (a.lastUsedAt !== b.lastUsedAt) {
      return b.lastUsedAt - a.lastUsedAt
    }
    // Final tie-breaker: highest usage
    return b.usageCount - a.usageCount
  })

  const preferred = decayedMemories[0]

  // V12.3: Memory corruption safety — NaN, >1, <0, undefined → fallback to system_selection_required
  const score = preferred.confidenceScore
  if (
    score === undefined ||
    score === null ||
    Number.isNaN(score) ||
    score > 1 ||
    score < 0
  ) {
    return {
      systemId: null,
      confidenceScore: 0,
      reason: 'none',
    }
  }

  return {
    systemId: preferred.systemId,
    confidenceScore: score,
    reason:
      preferred.confidenceScore >= CONFIDENCE_THRESHOLD
        ? 'highest_confidence'
        : preferred.lastUsedAt === Math.max(...decayedMemories.map((m) => m.lastUsedAt))
          ? 'most_recent'
          : 'highest_usage',
  }
}

/**
 * Get confidence threshold for auto-select
 */
export function getConfidenceThreshold(): number {
  return CONFIDENCE_THRESHOLD
}
