/**
 * COLLECTIVE INTELLIGENCE ENGINE - Confidence Learning
 * 
 * PHASE 5: Track outcomes and update pattern reliability
 */

import { createClient } from '@/lib/supabase/server'
import type { EarlyWarning } from './early-warning'

export type PatternOutcomeType = 'prevented' | 'occurred' | 'false_positive'

/**
 * Record outcome for early warning
 */
export async function recordPatternOutcome(
  warningId: string,
  outcomeType: PatternOutcomeType
): Promise<void> {
  const supabase = await createClient()

  // Get warning
  const { data: warning } = await supabase
    .from('early_warnings')
    .select('pattern_id, organization_id')
    .eq('id', warningId)
    .single()

  if (!warning) {
    return
  }

  // Record outcome
  await supabase
    .from('pattern_outcomes')
    .insert({
      pattern_id: warning.pattern_id,
      outcome_type: outcomeType,
      organization_id: null, // Privacy: don't store org ID
    })

  // Update warning status
  await supabase
    .from('early_warnings')
    .update({
      status: outcomeType === 'prevented' ? 'prevented' :
              outcomeType === 'occurred' ? 'occurred' :
              'false_positive',
      resolved_at: new Date().toISOString(),
    })
    .eq('id', warningId)

  // Update pattern reliability
  await updatePatternReliability(warning.pattern_id)
}

/**
 * Update pattern reliability based on outcomes
 */
async function updatePatternReliability(patternId: string): Promise<void> {
  const supabase = await createClient()

  // Get all outcomes for this pattern
  const { data: outcomes } = await supabase
    .from('pattern_outcomes')
    .select('outcome_type')
    .eq('pattern_id', patternId)

  if (!outcomes || outcomes.length === 0) {
    return
  }

  const total = outcomes.length
  const prevented = outcomes.filter(o => o.outcome_type === 'prevented').length
  const occurred = outcomes.filter(o => o.outcome_type === 'occurred').length
  const falsePositive = outcomes.filter(o => o.outcome_type === 'false_positive').length

  // Calculate reliability
  // Higher reliability = more prevented + occurred, fewer false positives
  const accuracy = (prevented + occurred) / total
  const falsePositiveRate = falsePositive / total
  const reliabilityScore = accuracy * (1 - falsePositiveRate * 0.5) // Penalize false positives

  // Update pattern
  await supabase
    .from('global_patterns')
    .update({
      reliability_score: Math.max(0, Math.min(1, reliabilityScore)),
      occurrence_count: total,
    })
    .eq('pattern_id', patternId)
}

/**
 * Verify early warnings after expected time
 */
export async function verifyEarlyWarnings(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get warnings that have passed expected time
  const { data: warnings } = await supabase
    .from('early_warnings')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .lte('expected_time', new Date().toISOString())

  for (const warning of warnings || []) {
    // Check if operation item was created (event occurred)
    const { data: items } = await supabase
      .from('operation_items')
      .select('id')
      .eq('organization_id', organizationId)
      .gte('created_at', new Date(warning.expected_time).toISOString())
      .limit(1)
      .single()

    if (items) {
      // Event occurred
      await recordPatternOutcome(warning.id, 'occurred')
    } else {
      // Check if warning was prepared (prevented)
      if (warning.status === 'prepared') {
        await recordPatternOutcome(warning.id, 'prevented')
      } else {
        // Check if enough time has passed (false positive)
        const daysSinceExpected = (Date.now() - new Date(warning.expected_time).getTime()) / (1000 * 60 * 60 * 24)
        if (daysSinceExpected > 7) {
          await recordPatternOutcome(warning.id, 'false_positive')
        }
      }
    }
  }
}

/**
 * Process confidence learning for all organizations
 */
export async function processConfidenceLearning(): Promise<void> {
  const supabase = await createClient()

  // Get all organizations
  const { data: organizations } = await supabase
    .from('organizations')
    .select('id')
    .limit(100)

  for (const org of organizations || []) {
    await verifyEarlyWarnings(org.id)
  }
}
