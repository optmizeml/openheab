/**
 * PHASE 7: Global Skill Promotion
 * 
 * If behavior works across many domains, promote to UniversalSkill
 */

import { createClient } from '@/lib/supabase/server'

export type UniversalSkillType =
  | 'cancel_subscription'
  | 'download_invoice'
  | 'submit_support_request'
  | 'update_payment_method'
  | 'view_billing_history'

export interface UniversalSkill {
  id: string
  skillName: string
  skillType: UniversalSkillType
  patternIds: string[]
  successRate: number
  domainCount: number
  usageCount: number
  promotedAt: string
}

/**
 * Check if pattern should be promoted to universal skill
 */
export async function checkForSkillPromotion(
  patternId: string,
  patternType: string
): Promise<void> {
  const supabase = await createClient()
  
  // Get pattern
  const { data: pattern } = await supabase
    .from('pattern_library')
    .select('*')
    .eq('id', patternId)
    .single()
  
  if (!pattern) {
    return
  }
  
  // Check promotion criteria:
  // - Success rate > 70%
  // - Used across > 5 domains
  // - Attempt count > 20
  
  const successRate = parseFloat(pattern.confidence_score || '0.5')
  const attemptCount = pattern.attempt_count || 0
  
  // Count domains using this pattern
  const { data: interactions } = await supabase
    .from('site_interaction_patterns')
    .select('domain')
    .contains('successful_actions', [{ pattern_type: patternType }])
  
  const domainCount = new Set((interactions || []).map(i => i.domain)).size
  
  if (successRate > 0.7 && domainCount > 5 && attemptCount > 20) {
    // Promote to universal skill
    const skillType = mapPatternToSkillType(pattern.pattern_type)
    if (skillType) {
      await promoteToUniversalSkill(patternId, skillType, domainCount, successRate)
    }
  }
}

/**
 * Map pattern type to skill type
 */
function mapPatternToSkillType(patternType: string): UniversalSkillType | null {
  const mapping: Record<string, UniversalSkillType> = {
    'cancel_flow': 'cancel_subscription',
    'invoice_download': 'download_invoice',
    'support_request': 'submit_support_request',
    'billing_page': 'update_payment_method',
    'subscription_management': 'view_billing_history',
  }
  
  return mapping[patternType] || null
}

/**
 * Promote pattern to universal skill
 */
async function promoteToUniversalSkill(
  patternId: string,
  skillType: UniversalSkillType,
  domainCount: number,
  successRate: number
): Promise<void> {
  const supabase = await createClient()
  
  // Check if skill already exists
  const { data: existing } = await supabase
    .from('universal_skills')
    .select('*')
    .eq('skill_type', skillType)
    .single()
  
  if (existing) {
    // Update existing skill
    await supabase
      .from('universal_skills')
      .update({
        pattern_ids: [...(existing.pattern_ids || []), patternId],
        success_rate: Math.max(existing.success_rate, successRate * 100),
        domain_count: Math.max(existing.domain_count, domainCount),
        usage_count: (existing.usage_count || 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  } else {
    // Create new universal skill
    await supabase
      .from('universal_skills')
      .insert({
        skill_name: skillType.replace('_', ' '),
        skill_type: skillType,
        pattern_ids: [patternId],
        success_rate: successRate * 100,
        domain_count: domainCount,
        usage_count: 1,
        promoted_at: new Date().toISOString(),
      })
  }
}

/**
 * Get universal skill for goal type
 */
export async function getUniversalSkill(
  skillType: UniversalSkillType
): Promise<UniversalSkill | null> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('universal_skills')
    .select('*')
    .eq('skill_type', skillType)
    .single()
  
  if (!data) {
    return null
  }
  
  return {
    id: data.id,
    skillName: data.skill_name,
    skillType: data.skill_type as UniversalSkillType,
    patternIds: data.pattern_ids || [],
    successRate: parseFloat(data.success_rate || '0'),
    domainCount: data.domain_count || 0,
    usageCount: data.usage_count || 0,
    promotedAt: data.promoted_at,
  }
}
