/**
 * PHASE 2: Adaptive Copy Variants
 * 
 * Each UI string uses key lookup instead of hardcoded text
 */

import { createClient } from '@/lib/supabase/server'

export type ElementKey =
  | 'hero_headline'
  | 'hero_subheadline'
  | 'risk_banner'
  | 'connect_button'
  | 'guard_suggestion_title'
  | 'proof_headline'
  | 'continue_button'
  | 'payment_cta'

export interface CopyVariant {
  id: string
  elementKey: ElementKey
  variant: string
  performanceScore: number
  active: boolean
  usersExposed: number
  conversions: number
}

/**
 * Get copy for an element (returns best performing variant)
 */
export async function getCopy(elementKey: ElementKey, userId?: string): Promise<string> {
  const supabase = await createClient()
  
  // Check if system is frozen
  const { data: control } = await supabase
    .from('optimizer_control')
    .select('system_frozen')
    .eq('id', 'main')
    .single()
  
  if (control?.system_frozen) {
    return getDefaultCopy(elementKey)
  }
  
  // Get active variants for this element
  const { data: variants } = await supabase
    .from('copy_variants')
    .select('*')
    .eq('element_key', elementKey)
    .eq('active', true)
    .order('performance_score', { ascending: false })
  
  if (!variants || variants.length === 0) {
    return getDefaultCopy(elementKey)
  }
  
  // If user has experiment variant, use that
  if (userId) {
    const { data: user } = await supabase
      .from('users')
      .select('experiment_variant')
      .eq('id', userId)
      .single()
    
    // For now, use A/B split based on user ID hash
    const hash = hashUserId(userId)
    const variantIndex = hash % variants.length
    const selectedVariant = variants[variantIndex]
    
    // Track exposure
    await supabase
      .from('copy_variants')
      .update({
        users_exposed: (selectedVariant.users_exposed || 0) + 1,
      })
      .eq('id', selectedVariant.id)
    
    return selectedVariant.variant
  }
  
  // Return best performing variant
  return variants[0].variant
}

/**
 * Get default copy (fallback)
 */
function getDefaultCopy(elementKey: ElementKey): string {
  const defaults: Record<ElementKey, string> = {
    'hero_headline': 'Stop paying for things you forgot about.',
    'hero_subheadline': 'ExecutionOS watches your accounts and prevents unwanted charges automatically.',
    'risk_banner': 'We found {count} thing{plural} worth checking',
    'connect_button': 'Connect an account',
    'guard_suggestion_title': 'Suggested protections:',
    'proof_headline': 'We prevented a charge before renewal',
    'continue_button': 'Start protection',
    'payment_cta': 'Keep protection active',
  }
  
  return defaults[elementKey] || ''
}

/**
 * Hash user ID for consistent variant assignment
 */
function hashUserId(userId: string): number {
  let hash = 0
  for (let i = 0; i < userId.length; i++) {
    const char = userId.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash)
}

/**
 * PHASE 3: Generate variant automatically from insight
 */
export async function generateVariantFromInsight(
  insight: { insightType: string; location: string }
): Promise<CopyVariant | null> {
  const supabase = await createClient()
  
  // Variant generation rules
  const variantMap: Record<string, { elementKey: ElementKey; variants: string[] }> = {
    'dropoff_connect': {
      elementKey: 'connect_button',
      variants: [
        'Connect an account',
        'Start protecting your accounts',
        'Get started — it\'s free',
        'Connect securely',
      ],
    },
    'confusion_connect': {
      elementKey: 'hero_subheadline',
      variants: [
        'ExecutionOS watches your accounts and prevents unwanted charges automatically.',
        'We watch your accounts so you don\'t have to. No setup required.',
        'Connect once, we handle the rest. Your accounts stay protected.',
      ],
    },
    'slow_value_guard_activation': {
      elementKey: 'guard_suggestion_title',
      variants: [
        'Suggested protections:',
        'Quick setup — activate in one click:',
        'Start here — these protect you fastest:',
      ],
    },
    'hesitation_payment': {
      elementKey: 'payment_cta',
      variants: [
        'Keep protection active',
        'Continue protecting your accounts',
        'Don\'t lose your protection',
      ],
    },
  }
  
  const key = `${insight.insightType}_${insight.location}`
  const config = variantMap[key]
  
  if (!config) {
    return null
  }
  
  // Get existing variants to avoid duplicates
  const { data: existing } = await supabase
    .from('copy_variants')
    .select('variant')
    .eq('element_key', config.elementKey)
  
  const existingVariants = new Set((existing || []).map(v => v.variant))
  
  // Find a new variant
  const newVariant = config.variants.find(v => !existingVariants.has(v))
  
  if (!newVariant) {
    return null
  }
  
  // Create variant (inactive initially, will be activated for 20% of users)
  const { data: variant, error } = await supabase
    .from('copy_variants')
    .insert({
      element_key: config.elementKey,
      variant: newVariant,
      active: false, // Will be activated by experiment system
      performance_score: 0,
    })
    .select()
    .single()
  
  if (error || !variant) {
    return null
  }
  
  return {
    id: variant.id,
    elementKey: variant.element_key as ElementKey,
    variant: variant.variant,
    performanceScore: parseFloat(variant.performance_score || '0'),
    active: variant.active,
    usersExposed: variant.users_exposed || 0,
    conversions: variant.conversions || 0,
  }
}

/**
 * PHASE 4: Update variant performance
 */
export async function updateVariantPerformance(
  variantId: string,
  converted: boolean
): Promise<void> {
  const supabase = await createClient()
  
  const { data: variant } = await supabase
    .from('copy_variants')
    .select('*')
    .eq('id', variantId)
    .single()
  
  if (!variant) {
    return
  }
  
  const newConversions = variant.conversions + (converted ? 1 : 0)
  const newUsersExposed = variant.users_exposed + 1
  const conversionRate = newUsersExposed > 0 ? (newConversions / newUsersExposed) * 100 : 0
  
  await supabase
    .from('copy_variants')
    .update({
      conversions: newConversions,
      performance_score: conversionRate,
    })
    .eq('id', variantId)
}
