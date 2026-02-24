/**
 * PHASE 2: Layout Change Detection
 * 
 * Detect when websites change behavior
 * Track layout versions and breakage rates
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export interface SiteLayoutVersion {
  id: string
  domain: string
  layoutHash: string
  firstSeen: string
  lastSeen: string
  changeType: 'minor' | 'major'
  breakageRate: number
  isUnstable: boolean
}

/**
 * Calculate layout hash from page structure
 */
export function calculateLayoutHash(html: string, selectors: string[]): string {
  // Extract key structural elements
  const keyElements = selectors.map(sel => {
    // Simplified: use selector presence as hash component
    return sel
  }).join('|')
  
  // Hash the structure
  return crypto.createHash('sha256')
    .update(html.substring(0, 1000) + keyElements) // First 1000 chars + selectors
    .digest('hex')
    .substring(0, 16)
}

/**
 * Record layout version
 */
export async function recordLayoutVersion(
  domain: string,
  layoutHash: string,
  changeType: 'minor' | 'major' = 'minor'
): Promise<void> {
  const supabase = await createClient()
  
  const { data: existing } = await supabase
    .from('site_layout_versions')
    .select('*')
    .eq('domain', domain)
    .eq('layout_hash', layoutHash)
    .single()
  
  const now = new Date().toISOString()
  
  if (existing) {
    // Update last seen
    await supabase
      .from('site_layout_versions')
      .update({
        last_seen: now,
        change_type: changeType, // Update if change type differs
      })
      .eq('id', existing.id)
  } else {
    // Create new layout version
    await supabase
      .from('site_layout_versions')
      .insert({
        domain,
        layout_hash: layoutHash,
        first_seen: now,
        last_seen: now,
        change_type: changeType,
        breakage_rate: 0,
        is_unstable: false,
      })
  }
}

/**
 * Record breakage for layout version
 */
export async function recordLayoutBreakage(
  domain: string,
  layoutHash: string
): Promise<void> {
  const supabase = await createClient()
  
  const { data: version } = await supabase
    .from('site_layout_versions')
    .select('*')
    .eq('domain', domain)
    .eq('layout_hash', layoutHash)
    .single()
  
  if (!version) {
    return
  }
  
  // Get total attempts for this layout
  const { count: totalAttempts } = await supabase
    .from('site_interaction_patterns')
    .select('*', { count: 'exact', head: true })
    .eq('domain', domain)
    .gte('updated_at', version.first_seen)
  
  // Get failures for this layout
  const { data: patterns } = await supabase
    .from('site_interaction_patterns')
    .select('failed_actions')
    .eq('domain', domain)
    .gte('updated_at', version.first_seen)
  
  const failures = (patterns || []).reduce((sum, p) => sum + (p.failed_actions?.length || 0), 0)
  const breakageRate = totalAttempts && totalAttempts > 0 ? (failures / totalAttempts) * 100 : 0
  
  // Mark as unstable if breakage > 30%
  const isUnstable = breakageRate > 30
  
  await supabase
    .from('site_layout_versions')
    .update({
      breakage_rate: breakageRate,
      is_unstable: isUnstable,
    })
    .eq('id', version.id)
}

/**
 * Check if domain is unstable
 */
export async function isDomainUnstable(domain: string): Promise<boolean> {
  const supabase = await createClient()
  
  const { data: version } = await supabase
    .from('site_layout_versions')
    .select('is_unstable')
    .eq('domain', domain)
    .order('last_seen', { ascending: false })
    .limit(1)
    .single()
  
  return version?.is_unstable || false
}
