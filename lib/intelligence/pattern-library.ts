/**
 * PHASE 4: Cross-Domain Generalization
 * 
 * Learn patterns that apply to new websites
 * Store in PatternLibrary
 */

import { createClient } from '@/lib/supabase/server'

export type PatternType =
  | 'billing_page'
  | 'cancel_flow'
  | 'invoice_download'
  | 'support_request'
  | 'subscription_management'

export interface Pattern {
  id: string
  patternType: PatternType
  keywords: string[]
  selectors: string[]
  navigationHints: Array<{
    from: string
    to: string
    method: string
  }>
  successCount: number
  attemptCount: number
  confidenceScore: number
  lastVerifiedAt: string
}

/**
 * Initialize default patterns
 */
const DEFAULT_PATTERNS: Record<PatternType, { keywords: string[]; selectors: string[] }> = {
  'billing_page': {
    keywords: ['plan', 'subscription', 'payment method', 'billing', 'invoice'],
    selectors: ['[data-billing]', '[data-subscription]', '.billing', '.payment'],
  },
  'cancel_flow': {
    keywords: ['confirm', 'are you sure', 'keep benefits', 'cancel', 'unsubscribe'],
    selectors: ['[data-cancel]', '.cancel-button', '[aria-label*="cancel"]'],
  },
  'invoice_download': {
    keywords: ['download', 'invoice', 'receipt', 'statement', 'pdf'],
    selectors: ['[data-download]', '.download-button', '[aria-label*="download"]'],
  },
  'support_request': {
    keywords: ['support', 'help', 'contact', 'ticket', 'issue'],
    selectors: ['[data-support]', '.support', '[aria-label*="support"]'],
  },
  'subscription_management': {
    keywords: ['subscription', 'manage', 'settings', 'account', 'plan'],
    selectors: ['[data-subscription]', '.subscription-settings', '[aria-label*="subscription"]'],
  },
}

/**
 * Get or create pattern
 */
export async function getPattern(patternType: PatternType): Promise<Pattern | null> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('pattern_library')
    .select('*')
    .eq('pattern_type', patternType)
    .single()
  
  if (!data) {
    // Create default pattern
    const defaultPattern = DEFAULT_PATTERNS[patternType]
    const { data: created } = await supabase
      .from('pattern_library')
      .insert({
        pattern_type: patternType,
        keywords: defaultPattern.keywords,
        selectors: defaultPattern.selectors,
        navigation_hints: [],
        success_count: 0,
        attempt_count: 0,
        confidence_score: 0.5,
      })
      .select()
      .single()
    
    if (!created) {
      return null
    }
    
    return {
      id: created.id,
      patternType: created.pattern_type as PatternType,
      keywords: created.keywords || [],
      selectors: created.selectors || [],
      navigationHints: created.navigation_hints || [],
      successCount: created.success_count || 0,
      attemptCount: created.attempt_count || 0,
      confidenceScore: parseFloat(created.confidence_score || '0.5'),
      lastVerifiedAt: created.last_verified_at,
    }
  }
  
  return {
    id: data.id,
    patternType: data.pattern_type as PatternType,
    keywords: data.keywords || [],
    selectors: data.selectors || [],
    navigationHints: data.navigation_hints || [],
    successCount: data.success_count || 0,
    attemptCount: data.attempt_count || 0,
    confidenceScore: parseFloat(data.confidence_score || '0.5'),
    lastVerifiedAt: data.last_verified_at,
  }
}

/**
 * Apply pattern to new domain
 */
export async function applyPatternToDomain(
  patternType: PatternType,
  domain: string,
  success: boolean
): Promise<void> {
  const supabase = await createClient()
  
  const pattern = await getPattern(patternType)
  if (!pattern) {
    return
  }
  
  const newAttemptCount = pattern.attemptCount + 1
  const newSuccessCount = pattern.successCount + (success ? 1 : 0)
  const newConfidenceScore = newAttemptCount > 0 ? newSuccessCount / newAttemptCount : 0.5
  
  await supabase
    .from('pattern_library')
    .update({
      success_count: newSuccessCount,
      attempt_count: newAttemptCount,
      confidence_score: newConfidenceScore,
      last_verified_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', pattern.id)
}

/**
 * Get patterns for goal type
 */
export async function getPatternsForGoal(goalType: string): Promise<Pattern[]> {
  // Map goal types to pattern types
  const goalToPattern: Record<string, PatternType[]> = {
    'subscription_cancel': ['cancel_flow', 'subscription_management'],
    'invoice_collect': ['invoice_download', 'billing_page'],
    'support_request': ['support_request'],
    'billing_issue': ['billing_page', 'subscription_management'],
  }
  
  const patternTypes = goalToPattern[goalType] || ['billing_page']
  
  const patterns = await Promise.all(
    patternTypes.map(type => getPattern(type))
  )
  
  return patterns.filter((p): p is Pattern => p !== null)
}
