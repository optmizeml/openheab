/**
 * PHASE 3: Auto Experiments
 * 
 * When insight created, generate new variant and activate for 20% of users
 */

import { createClient } from '@/lib/supabase/server'
import { generateVariantFromInsight } from './copy-variants'
import { getUnresolvedInsights } from './insights'

/**
 * Activate experiment for new variant (20% of users)
 */
export async function activateExperimentForVariant(
  variantId: string,
  elementKey: string
): Promise<void> {
  const supabase = await createClient()
  
  // Check if system is frozen
  const { data: control } = await supabase
    .from('optimizer_control')
    .select('system_frozen')
    .eq('id', 'main')
    .single()
  
  if (control?.system_frozen) {
    return // System frozen, don't activate experiments
  }
  
  // Activate variant (will be used for 20% of users based on hash)
  await supabase
    .from('copy_variants')
    .update({ active: true })
    .eq('id', variantId)
}

/**
 * Process new insights and create experiments
 */
export async function processNewInsights(): Promise<void> {
  const insights = await getUnresolvedInsights()
  
  for (const insight of insights) {
    // Generate variant from insight
    const variant = await generateVariantFromInsight(insight)
    
    if (variant) {
      // Activate experiment for 20% of users
      await activateExperimentForVariant(variant.id, variant.elementKey)
    }
  }
}

/**
 * PHASE 4: Check for winners (every 500 users)
 */
export async function checkForWinners(): Promise<void> {
  const supabase = await createClient()
  
  // Get all active variants with at least 500 exposures
  const { data: variants } = await supabase
    .from('copy_variants')
    .select('*')
    .eq('active', true)
    .gte('users_exposed', 500)
  
  if (!variants || variants.length === 0) {
    return
  }
  
  // Group by element_key
  const byElement: Record<string, typeof variants> = {}
  for (const variant of variants) {
    const key = variant.element_key
    if (!byElement[key]) {
      byElement[key] = []
    }
    byElement[key].push(variant)
  }
  
  // For each element, find best performing variant
  for (const [elementKey, elementVariants] of Object.entries(byElement)) {
    if (elementVariants.length < 2) {
      continue // Need at least 2 variants to compare
    }
    
    // Sort by performance score
    elementVariants.sort((a, b) => 
      parseFloat(b.performance_score || '0') - parseFloat(a.performance_score || '0')
    )
    
    const best = elementVariants[0]
    const secondBest = elementVariants[1]
    
    const bestScore = parseFloat(best.performance_score || '0')
    const secondScore = parseFloat(secondBest.performance_score || '0')
    
    // If improvement > 8%, promote to default
    const improvement = bestScore - secondScore
    if (improvement > 8) {
      // Archive all other variants
      const otherIds = elementVariants.slice(1).map(v => v.id)
      await supabase
        .from('copy_variants')
        .update({
          active: false,
          archived_at: new Date().toISOString(),
        })
        .in('id', otherIds)
      
      // Log optimization
      await supabase
        .from('optimization_logs')
        .insert({
          change_type: 'copy_variant',
          element_key: elementKey,
          old_value: secondBest.variant,
          new_value: best.variant,
          improvement_percent: improvement,
          users_affected: best.users_exposed || 0,
          metadata: {
            bestVariantId: best.id,
            previousVariantId: secondBest.id,
          },
        })
    }
  }
}
