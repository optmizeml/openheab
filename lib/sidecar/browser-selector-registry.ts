/**
 * V6 — Browser Selector Registry
 * Only predefined selector templates per system
 * Reject free-form CSS selectors
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface SelectorTemplate {
  id: string
  target_system: string
  selector_template: string
  description?: string
}

/**
 * Get allowed selectors for target system
 */
export async function getAllowedSelectors(
  supabase: SupabaseClient,
  targetSystem: string
): Promise<string[]> {
  const { data } = await supabase
    .from('browser_selector_registry')
    .select('selector_template')
    .eq('target_system', targetSystem.toLowerCase())
  
  if (!data) return []
  return data.map((row) => (row as { selector_template: string }).selector_template)
}

/**
 * Validate selector is in registry (reject free-form CSS)
 */
export async function isValidSelector(
  supabase: SupabaseClient,
  targetSystem: string,
  selector: string
): Promise<boolean> {
  const allowed = await getAllowedSelectors(supabase, targetSystem)
  return allowed.includes(selector)
}
