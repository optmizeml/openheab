/**
 * PHASE 6: Safety Constraints
 * 
 * System CANNOT:
 * - Change legal wording
 * - Change pricing
 * - Change permissions
 * - Auto-cancel actions
 * 
 * Only messaging + order
 */

import { createClient } from '@/lib/supabase/server'

const PROTECTED_ELEMENTS = [
  'terms_of_service',
  'privacy_policy',
  'pricing_amount',
  'permission_request',
  'legal_disclaimer',
]

/**
 * Check if element can be optimized
 */
export function canOptimizeElement(elementKey: string): boolean {
  return !PROTECTED_ELEMENTS.includes(elementKey)
}

/**
 * Validate variant doesn't contain protected content
 */
export function validateVariant(variant: string): { valid: boolean; reason?: string } {
  // Check for pricing mentions
  if (/\$\d+|\d+\s*(dollar|usd)/i.test(variant)) {
    return { valid: false, reason: 'Cannot change pricing' }
  }
  
  // Check for legal terms
  const legalTerms = ['terms', 'legal', 'liability', 'warranty', 'guarantee']
  if (legalTerms.some(term => variant.toLowerCase().includes(term))) {
    return { valid: false, reason: 'Cannot change legal wording' }
  }
  
  return { valid: true }
}

/**
 * Check if system is frozen
 */
export async function isSystemFrozen(): Promise<boolean> {
  const supabase = await createClient()
  
  const { data: control } = await supabase
    .from('optimizer_control')
    .select('system_frozen')
    .eq('id', 'main')
    .single()
  
  return control?.system_frozen || false
}

/**
 * Freeze system (founder only)
 */
export async function freezeSystem(userId: string, reason: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('optimizer_control')
    .update({
      system_frozen: true,
      frozen_reason: reason,
      frozen_at: new Date().toISOString(),
      frozen_by: userId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 'main')
}

/**
 * Unfreeze system (founder only)
 */
export async function unfreezeSystem(userId: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('optimizer_control')
    .update({
      system_frozen: false,
      frozen_reason: null,
      frozen_at: null,
      frozen_by: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 'main')
}
