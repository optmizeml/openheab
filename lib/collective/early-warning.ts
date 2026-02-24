/**
 * COLLECTIVE INTELLIGENCE ENGINE - Early Warning Engine
 * 
 * PHASE 3: Generate early warnings based on global patterns
 */

import { createClient } from '@/lib/supabase/server'
import { getMatchingPatterns } from './pattern-aggregation'
import type { GlobalPattern } from './pattern-aggregation'

export interface EarlyWarning {
  id: string
  organizationId: string
  patternId: string
  likelihood: number // 0-1
  expectedTime: Date
  recommendedPreparation: string
  status: 'active' | 'prepared' | 'occurred' | 'prevented' | 'false_positive'
  createdAt: Date
  resolvedAt?: Date
}

/**
 * Generate early warnings for organization
 */
export async function generateEarlyWarnings(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get organization's current state (anonymized)
  const orgState = await getOrganizationStateForMatching(organizationId)

  // Find matching patterns
  const matchingPatterns = await getMatchingPatterns(orgState)

  for (const pattern of matchingPatterns) {
    // Check if warning already exists
    const { data: existing } = await supabase
      .from('early_warnings')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('pattern_id', pattern.patternId)
      .eq('status', 'active')
      .single()

    if (existing) {
      continue // Warning already exists
    }

    // Calculate expected time
    const expectedTime = new Date()
    if (pattern.averageLeadTimeDays) {
      expectedTime.setDate(expectedTime.getDate() + pattern.averageLeadTimeDays)
    } else {
      expectedTime.setDate(expectedTime.getDate() + 30) // Default: 30 days
    }

    // Generate recommended preparation
    const recommendedPreparation = generateRecommendedPreparation(pattern)

    // Create early warning
    await supabase
      .from('early_warnings')
      .insert({
        organization_id: organizationId,
        pattern_id: pattern.patternId,
        likelihood: pattern.probability,
        expected_time: expectedTime.toISOString(),
        recommended_preparation: recommendedPreparation,
        status: 'active',
      })
  }
}

/**
 * Get organization state for pattern matching (anonymized)
 */
async function getOrganizationStateForMatching(organizationId: string): Promise<Record<string, any>> {
  const supabase = await createClient()

  // Get vendor fingerprints (no actual domains)
  const { data: vendors } = await supabase
    .from('org_vendor_connections')
    .select('domain')
    .eq('organization_id', organizationId)
    .eq('status', 'connected')

  const { createVendorFingerprint } = await import('./global-signal')
  const vendorFingerprints = (vendors || []).map(v => createVendorFingerprint(v.domain))

  // Get recent operation items (categories only)
  const { data: operations } = await supabase
    .from('operation_items')
    .select('category')
    .eq('organization_id', organizationId)
    .gte('created_at', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
    .limit(20)

  const categories = [...new Set((operations || []).map(o => o.category))]

  // Build trigger conditions
  return {
    vendor_fingerprints: vendorFingerprints,
    recent_categories: categories,
    has_refund_history: categories.includes('refund'),
    has_billing_history: categories.includes('billing'),
  }
}

/**
 * Generate recommended preparation based on pattern
 */
function generateRecommendedPreparation(pattern: GlobalPattern): string {
  // Get preemptive strategies for this pattern
  // For now, generate generic recommendations based on predicted outcome
  
  if (pattern.predictedOutcome.includes('renewal')) {
    return 'Prepare for renewal by confirming subscription status and payment method'
  }
  if (pattern.predictedOutcome.includes('invoice')) {
    return 'Request invoice early to prevent missing payment deadline'
  }
  if (pattern.predictedOutcome.includes('price')) {
    return 'Review subscription plan before price increase takes effect'
  }
  if (pattern.predictedOutcome.includes('payment')) {
    return 'Verify payment method and billing contact information'
  }

  return `Prepare for: ${pattern.predictedOutcome}`
}

/**
 * Get active early warnings for organization
 */
export async function getActiveEarlyWarnings(organizationId: string): Promise<EarlyWarning[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('early_warnings')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('expected_time', { ascending: true })

  if (error) {
    throw new Error(`Failed to get early warnings: ${error.message}`)
  }

  return (data || []).map(mapToEarlyWarning)
}

/**
 * Execute preemptive strategies for an active warning (e.g. create tasks, notify).
 * Minimal implementation: no-op; can be extended with actual strategy execution.
 */
export async function executePreemptiveStrategies(
  _organizationId: string,
  _warning: EarlyWarning
): Promise<void> {
  // Placeholder: future implementation may create preparation tasks or send notifications
}

// Helper functions

function mapToEarlyWarning(row: any): EarlyWarning {
  return {
    id: row.id,
    organizationId: row.organization_id,
    patternId: row.pattern_id,
    likelihood: parseFloat(row.likelihood),
    expectedTime: new Date(row.expected_time),
    recommendedPreparation: row.recommended_preparation,
    status: row.status,
    createdAt: new Date(row.created_at),
    resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
  }
}
